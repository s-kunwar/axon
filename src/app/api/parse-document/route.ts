import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { GEMINI_FAST_MODEL, generateGeminiWithFallback, hasGeminiKey } from "@/lib/ai-config";
import { ParsedDocumentSchema } from "@/lib/schemas";
import { syncExtractedClinicalUpdates } from "@/lib/sync-event-state";
import { DEMO_MODE, DEMO_USER_ID } from "@/lib/demo-config";

export const maxDuration = 30;

const bodySchema = z.object({
  eventId: z.string().uuid(),
  episodeId: z.string().uuid().nullable().optional(),
  docType: z.enum(["prescription", "lab_report", "doctor_note", "pharmacy_bill"]),
  storagePath: z.string().min(1),
  imageBase64: z.string().min(1),
  mimeType: z.string().min(1),
  doctorName: z.string().trim().max(160).optional(),
  clinicLocation: z.string().trim().max(200).optional(),
});

export async function POST(request: Request) {
  if (!hasGeminiKey()) {
    return NextResponse.json({
      keyNotSet: true,
      error: "Key not set: GEMINI_API_KEY is not configured. Add it in .env to analyze prescriptions and reports.",
    }, { status: 400 });
  }

  // [PROD_AUTH] Demo requests execute as DEMO_USER_ID so judges never get 401.
  // const supabase = await createClient();
  // const { data: { user } } = await supabase.auth.getUser();
  // if (!user && !DEMO_MODE) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const supabase = await createClient();
  const effectiveUserId = DEMO_MODE ? DEMO_USER_ID : "";

  try {
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid document request" }, { status: 400 });
    }
    const { eventId, episodeId, docType, storagePath, imageBase64, mimeType, doctorName, clinicLocation } = parsed.data;
    if (mimeType !== "application/pdf" && !mimeType.startsWith("image/")) {
      return NextResponse.json({ error: "Upload a PDF or image document." }, { status: 400 });
    }
    if (!storagePath.startsWith(`${effectiveUserId}/${eventId}/`)) {
      return NextResponse.json({ error: "The document storage path is not valid for this health event." }, { status: 400 });
    }
    const { data: event, error: eventReadError } = await supabase
      .from("health_events")
      .select("id")
      .eq("id", eventId)
      .eq("user_id", effectiveUserId)
      .maybeSingle();
    if (eventReadError) throw eventReadError;
    if (!event) return NextResponse.json({ error: "Health event not found." }, { status: 404 });

    if (episodeId) {
      const { data: episode, error: episodeReadError } = await supabase
        .from("clinical_episodes")
        .select("id")
        .eq("id", episodeId)
        .eq("event_id", eventId)
        .eq("user_id", effectiveUserId)
        .maybeSingle();
      if (episodeReadError) throw episodeReadError;
      if (!episode) return NextResponse.json({ error: "Consultation not found for this health event." }, { status: 404 });
    }

    const prompt =
      `Extract this ${docType.replace("_", " ")} accurately for an Indian healthcare context. ` +
      "Do not guess illegible text; mark unclear text as [unclear]. Return partial JSON when fields are absent. " +
      "Use empty arrays for no medications or lab findings. Extract the doctor/lab name and clinic location from the document header when visible. " +
      "Also extract explicit next_review_in_days, next_review_date_iso, event_status_hint, and medication_status_updates. " +
      "Only mark a medicine completed, stopped, or replaced when the document clearly says so; use status action values taking_now, completed, stopped_side_effects, or replaced_by_doctor. " +
      "Return ParsedDocumentSchema-compatible JSON.";
    const response = await generateGeminiWithFallback({
      model: GEMINI_FAST_MODEL,
      contents: [{
        role: "user",
        parts: [
          { inlineData: { mimeType, data: imageBase64 } },
          { text: prompt },
        ],
      }],
      config: { responseMimeType: "application/json" },
    });

    const parsedDocument = ParsedDocumentSchema.parse({
      ...(JSON.parse(response.text?.trim() ?? "{}") as Record<string, unknown>),
      doc_type: docType,
      source_mime_type: mimeType,
    });
    const extractedDoctorName = parsedDocument.doctor_or_lab_name?.trim();
    const extractedClinicLocation = parsedDocument.clinic_location?.trim();

    let linkedEpisodeId = episodeId ?? null;
    if (!linkedEpisodeId) {
      const { data: episodes, error: episodesError } = await supabase
        .from("clinical_episodes")
        .select("id,visit_date")
        .eq("event_id", eventId)
        .eq("user_id", effectiveUserId)
        .order("visit_date", { ascending: false })
        .limit(20);
      if (episodesError) throw episodesError;
      if (episodes?.length) {
        const now = Date.now();
        const nearest = episodes
          .map((episode) => ({ id: episode.id, distance: Math.abs(new Date(episode.visit_date).getTime() - now) }))
          .sort((a, b) => a.distance - b.distance)[0];
        if (nearest.distance <= 120 * 60 * 1000) linkedEpisodeId = nearest.id;
      }
    }

    const { data: document, error } = await supabase
      .from("event_documents")
      .insert({
        event_id: eventId,
        episode_id: linkedEpisodeId,
        user_id: effectiveUserId,
        doc_type: docType,
        storage_path: storagePath,
        extracted_data: parsedDocument,
        doctor_name: extractedDoctorName && extractedDoctorName !== "[unclear]" ? extractedDoctorName : doctorName || null,
        clinic_location: extractedClinicLocation && extractedClinicLocation !== "[unclear]" ? extractedClinicLocation : clinicLocation || null,
      })
      .select("*")
      .single();
    if (error) throw error;

    await syncExtractedClinicalUpdates({
      supabase,
      userId: effectiveUserId,
      eventId,
      sourceDoctorName: parsedDocument.doctor_or_lab_name ?? doctorName ?? null,
      sourceTimestampSec: null,
      sourceEpisodeId: linkedEpisodeId,
      extractedMedChanges: parsedDocument.medication_status_updates,
      nextReviewInDays: parsedDocument.next_review_in_days,
      nextReviewDateIso: parsedDocument.next_review_date_iso,
      eventStatusHint: parsedDocument.event_status_hint,
    });

    const { error: eventError } = await supabase
      .from("health_events")
      .update({ last_visit_at: new Date().toISOString() })
      .eq("id", eventId)
      .eq("user_id", effectiveUserId);
    if (eventError) throw eventError;
    return NextResponse.json({ document });
  } catch (error) {
    console.error("Document parsing failed", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Document parsing failed" },
      { status: 500 },
    );
  }
}
