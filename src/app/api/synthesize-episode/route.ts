import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createGeminiClient, GEMINI_REASONING_MODEL, generateGeminiWithFallback, hasGeminiKey } from "@/lib/ai-config";
import { ReasoningGraphSchema } from "@/lib/schemas";
import { syncExtractedClinicalUpdates } from "@/lib/sync-event-state";
import { DEMO_MODE, DEMO_USER_ID } from "@/lib/demo-config";

export const maxDuration = 30;

const evidenceRefResponseSchema = {
  type: "object",
  properties: {
    type: {
      type: "string",
      enum: ["audio", "prescription", "lab_report", "doctor_note", "pharmacy_bill"],
    },
    start_sec: { type: "number" },
    end_sec: { type: "number" },
    doc_id: { type: "string" },
    quote: { type: "string" },
  },
  required: ["type", "quote"],
};

const reasoningGraphResponseSchema = {
  type: "object",
  properties: {
    doctor_name: { type: "string" },
    clinic_location: { type: "string" },
    symptom_timeline: { type: "string" },
    working_diagnosis: {
      type: "object",
      properties: {
        claim: { type: "string" },
        certainty: { type: "string", enum: ["confirmed", "suspected", "provisional"] },
        evidence_ref: evidenceRefResponseSchema,
      },
      required: ["claim", "certainty", "evidence_ref"],
    },
    differentials_ruled_out: {
      type: "array",
      items: {
        type: "object",
        properties: {
          condition: { type: "string" },
          reason: { type: "string" },
          evidence_ref: evidenceRefResponseSchema,
        },
        required: ["condition", "reason", "evidence_ref"],
      },
    },
    medications: {
      type: "array",
      items: {
        type: "object",
        properties: {
          drug_generic: { type: "string" },
          brand_name: { type: "string" },
          dosage: { type: "string" },
          rationale: { type: "string" },
          status: { type: "string", enum: ["taking_now", "completed", "stopped_side_effects", "replaced_by_doctor"] },
          evidence_ref: evidenceRefResponseSchema,
        },
        required: ["drug_generic", "brand_name", "dosage", "rationale", "status", "evidence_ref"],
      },
    },
    investigations_ordered: {
      type: "array",
      items: {
        type: "object",
        properties: {
          test_name: { type: "string" },
          rationale: { type: "string" },
          evidence_ref: evidenceRefResponseSchema,
        },
        required: ["test_name", "rationale", "evidence_ref"],
      },
    },
    recovery_timeline: { type: "string" },
    red_flags: { type: "array", items: { type: "string" } },
    patient_plain_summary: {
      type: "object",
      properties: {
        overview: { type: "string" },
        jargon_decoded: {
          type: "array",
          items: {
            type: "object",
            properties: {
              term: { type: "string" },
              simple_meaning: { type: "string" },
            },
            required: ["term", "simple_meaning"],
          },
        },
        medication_guide: { type: "array", items: { type: "string" } },
        when_to_return: { type: "string" },
      },
      required: ["overview", "jargon_decoded", "medication_guide", "when_to_return"],
    },
    doctor_handoff_bullets: {
      type: "array",
      maxItems: 6,
      items: {
        type: "object",
        properties: {
          bullet: { type: "string" },
          evidence_ref: evidenceRefResponseSchema,
        },
        required: ["bullet", "evidence_ref"],
      },
    },
    next_review_in_days: { type: "number", nullable: true },
    next_review_date_iso: { type: "string", nullable: true },
    event_status_hint: {
      type: "string",
      enum: ["meds_ongoing", "revisit_scheduled", "resolved"],
      nullable: true,
    },
    medication_status_updates: {
      type: "array",
      items: {
        type: "object",
        properties: {
          medication_name: { type: "string" },
          action: { type: "string", enum: ["taking_now", "completed", "stopped_side_effects", "replaced_by_doctor"] },
          replaced_with: { type: "string", nullable: true },
          reason: { type: "string", nullable: true },
          source_timestamp_sec: { type: "number", nullable: true },
        },
        required: ["medication_name", "action"],
      },
    },
  },
  required: [
    "doctor_name",
    "clinic_location",
    "symptom_timeline",
    "working_diagnosis",
    "differentials_ruled_out",
    "medications",
    "investigations_ordered",
    "recovery_timeline",
    "red_flags",
    "patient_plain_summary",
    "doctor_handoff_bullets",
  ],
};

const bodySchema = z.object({
  eventId: z.string().uuid(),
  episodeId: z.string().uuid(),
  segments: z.array(z.object({
    start_sec: z.number(),
    end_sec: z.number(),
    text: z.string(),
  })),
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizedMedicationName(value: unknown) {
  return typeof value === "string" ? value.trim().toLocaleLowerCase() : "";
}

function sameMedication(left: Record<string, unknown>, right: Record<string, unknown>) {
  const leftNames = [left.drug_generic, left.brand_name].map(normalizedMedicationName).filter(Boolean);
  const rightNames = [right.drug_generic, right.brand_name].map(normalizedMedicationName).filter(Boolean);
  return leftNames.some((leftName) => rightNames.some((rightName) =>
    leftName.includes(rightName) || rightName.includes(leftName),
  ));
}

export async function POST(request: Request) {
  if (!hasGeminiKey()) {
    return NextResponse.json({
      keyNotSet: true,
      error: "Key not set: GEMINI_API_KEY is not configured. Add it in .env to generate clinical reasoning.",
    }, { status: 400 });
  }

  // [PROD_AUTH] Demo requests execute as DEMO_USER_ID so judges never get 401.
  // const supabase = await createClient();
  // const { data: { user } } = await supabase.auth.getUser();
  // if (!user && !DEMO_MODE) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const supabase = await createClient();
  const effectiveUserId = DEMO_MODE ? DEMO_USER_ID : "";

  const parsed = bodySchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid synthesis request" }, { status: 400 });
  const { eventId, episodeId, segments } = parsed.data;

  try {
    const [
      { data: episode, error: episodeReadError },
      { data: documents, error: documentsReadError },
      { data: revisions, error: revisionsReadError },
      { data: event, error: eventReadError },
      { data: patientProfile, error: profileReadError },
    ] = await Promise.all([
      supabase.from("clinical_episodes").select("*").eq("id", episodeId).eq("user_id", effectiveUserId).maybeSingle(),
      supabase.from("event_documents").select("*").eq("episode_id", episodeId).eq("user_id", effectiveUserId),
      supabase.from("timeline_revisions").select("*").eq("event_id", eventId).eq("user_id", effectiveUserId),
      supabase.from("health_events")
        .select("id,title,specialty,primary_doctor_name,primary_clinic_location,symptom_onset_date,symptom_onset_label,prior_self_medication,next_review_date")
        .eq("id", eventId)
        .eq("user_id", effectiveUserId)
        .maybeSingle(),
      supabase.from("patient_profiles")
        .select("age,biological_sex,drug_allergies,chronic_conditions")
        .eq("user_id", effectiveUserId)
        .maybeSingle(),
    ]);
    if (episodeReadError) throw new Error(`Could not load consultation: ${episodeReadError.message}`);
    if (documentsReadError) throw new Error(`Could not load uploaded documents: ${documentsReadError.message}`);
    if (revisionsReadError) throw new Error(`Could not load clinical revisions: ${revisionsReadError.message}`);
    if (eventReadError) throw new Error(`Could not load health event: ${eventReadError.message}`);
    if (profileReadError) throw new Error(`Could not load patient safety profile: ${profileReadError.message}`);
    if (!episode) return NextResponse.json({ error: "Episode not found" }, { status: 404 });
    if (!event) return NextResponse.json({ error: "Health event not found" }, { status: 404 });
    if (episode.event_id !== eventId) return NextResponse.json({ error: "Episode does not belong to this health event" }, { status: 400 });

    const transcript = segments.map((segment) =>
      `[${segment.start_sec}-${segment.end_sec}] ${segment.text}`,
    ).join("\n");
    const documentContext = (documents ?? []).map((document) =>
      `doc_id:${document.id} ${document.doc_type}: ${JSON.stringify(document.extracted_data)}`,
    ).join("\n");
    const revisionContext = (revisions ?? []).map((revision) =>
      `${revision.target_type}: ${revision.previous_value} -> ${revision.new_value}; reason: ${revision.revision_reason}`,
    ).join("\n");
    const profileContext = patientProfile
      ? `Age: ${patientProfile.age ?? "not provided"}; biological sex: ${patientProfile.biological_sex ?? "not provided"}; ` +
        `drug allergies: ${patientProfile.drug_allergies?.length ? patientProfile.drug_allergies.join(", ") : "none recorded"}; ` +
        `chronic conditions: ${patientProfile.chronic_conditions?.length ? patientProfile.chronic_conditions.join(", ") : "none recorded"}`
      : "No baseline patient profile is available.";
    const visitContext = [
      `Health event: ${event.title}${event.specialty ? ` (${event.specialty})` : ""}`,
      `Doctor for this visit: ${episode.doctor_name || event.primary_doctor_name || "not provided"}`,
      `Clinic for this visit: ${episode.clinic_location || event.primary_clinic_location || "not provided"}`,
      `Visit type: ${episode.visit_type || "not provided"}`,
      `Symptom onset: ${event.symptom_onset_label || event.symptom_onset_date || "not provided"}`,
      `Prior self-medication: ${event.prior_self_medication || "not provided"}`,
      `Existing next review date: ${event.next_review_date || "not set"}`,
      `Patient baseline: ${profileContext}`,
    ].join("\n");

    const prompt =
      "Return one JSON object with every field in the response schema. Do not omit keys. " +
      "Build a clinically factual reasoning graph using only the supplied transcript and documents. " +
      "Do not invent symptoms, diagnoses, medicines, rationales, tests, or timestamps. " +
      "If a string field has no source, return \"Not mentioned in the supplied sources.\"; if an array has no supported entries, return []. " +
      "If no brand is provided, use an empty string. Use \"Not explicitly stated in visit\" for an unstated medicine rationale. " +
      "Only include medication/differential/investigation entries when supported by a source. " +
      "Every evidence_ref.type must be exactly one of audio, prescription, lab_report, doctor_note, pharmacy_bill. " +
      "Audio evidence must use a start_sec from a supplied transcript segment; document evidence must use its exact doc_id. " +
      "Every evidence_ref.quote must be a short verbatim quote from its cited source. " +
      "Use [unclear] rather than guessing illegible text. The diagnosis certainty must be confirmed, suspected, or provisional. " +
      "Set doctor_handoff_bullets to no more than six evidence-backed bullets. " +
      "Use the supplied onset, prior self-medication, visit type, and attribution to make the handoff and patient summary accurate. " +
      "Clearly flag listed drug allergies in the handoff and summary; never infer or override an allergy. " +
      "If a clinician explicitly gives a follow-up interval or date, extract next_review_in_days and/or next_review_date_iso; otherwise use null. " +
      "Extract medication_status_updates only when a source explicitly changes a previously mentioned medicine; include its exact name, action, and reason when available. " +
      "Set event_status_hint only when the clinician explicitly says the condition is resolved, a revisit is scheduled, or medication treatment is ongoing; otherwise use null. " +
      "Write patient_plain_summary in empathetic, jargon-free English; do not add treatment advice beyond the sources.\n\n" +
      `VISIT CONTEXT:\n${visitContext}\n\nTRANSCRIPT:\n${transcript || "None"}\n\nDOCUMENTS:\n${documentContext || "None"}\n\nREVISIONS:\n${revisionContext || "None"}`;

    const response = await generateGeminiWithFallback({
      model: GEMINI_REASONING_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: reasoningGraphResponseSchema,
      },
    });
    const generatedGraph = ReasoningGraphSchema.parse(JSON.parse(response.text?.trim() ?? "{}"));
    const previousGraph = isRecord(episode.reasoning_graph) ? episode.reasoning_graph : {};
    const previousMedications: Record<string, unknown>[] = Array.isArray(previousGraph.medications)
      ? previousGraph.medications.filter((item: unknown): item is Record<string, unknown> => isRecord(item))
      : [];
    const graph = {
      ...generatedGraph,
      medications: generatedGraph.medications.map((medication) => {
        const previousMedication = previousMedications.find((candidate) =>
          sameMedication(candidate, {
            drug_generic: medication.drug_generic,
            brand_name: medication.brand_name,
          }),
        );
        const previousStatus = previousMedication?.status;
        if (
          previousStatus === "taking_now"
          || previousStatus === "completed"
          || previousStatus === "stopped_side_effects"
          || previousStatus === "replaced_by_doctor"
        ) {
          return { ...medication, status: previousStatus };
        }
        return medication;
      }),
      doctor_name: episode.doctor_name ?? generatedGraph.doctor_name ?? null,
      clinic_location: episode.clinic_location ?? generatedGraph.clinic_location ?? null,
    };

    const { error: episodeError } = await supabase
      .from("clinical_episodes")
      .update({ reasoning_graph: graph })
      .eq("id", episodeId)
      .eq("user_id", effectiveUserId);
    if (episodeError) throw episodeError;

    const eventUpdate: Record<string, unknown> = {
      handoff_summary: {
        doctor_handoff_bullets: graph.doctor_handoff_bullets,
        patient_plain_summary: graph.patient_plain_summary,
        recovery_timeline: graph.recovery_timeline,
        red_flags: graph.red_flags,
      },
    };
    const suggestedReviewDate = graph.next_review_date_iso
      ? new Date(graph.next_review_date_iso)
      : null;
    if (suggestedReviewDate && !Number.isNaN(suggestedReviewDate.getTime())) {
      eventUpdate.next_review_date = suggestedReviewDate.toISOString().slice(0, 10);
    } else if (graph.next_review_in_days !== undefined && graph.next_review_in_days !== null) {
      const reviewDate = new Date(episode.visit_date);
      if (!Number.isNaN(reviewDate.getTime())) {
        reviewDate.setUTCDate(reviewDate.getUTCDate() + graph.next_review_in_days);
        eventUpdate.next_review_date = reviewDate.toISOString().slice(0, 10);
        eventUpdate.revisit_in_days = graph.next_review_in_days;
      }
    }

    const { error: eventError } = await supabase
      .from("health_events")
      .update(eventUpdate)
      .eq("id", eventId)
      .eq("user_id", effectiveUserId);
    if (eventError) throw eventError;

    let nextReviewDateForSync = graph.next_review_date_iso ?? null;
    if (!nextReviewDateForSync && graph.next_review_in_days !== undefined && graph.next_review_in_days !== null) {
      const reviewDate = new Date(episode.visit_date);
      if (!Number.isNaN(reviewDate.getTime())) {
        reviewDate.setUTCDate(reviewDate.getUTCDate() + graph.next_review_in_days);
        nextReviewDateForSync = reviewDate.toISOString().slice(0, 10);
      }
    }
    await syncExtractedClinicalUpdates({
      supabase,
      userId: effectiveUserId,
      eventId,
      sourceDoctorName: episode.doctor_name ?? event.primary_doctor_name ?? null,
      sourceEpisodeId: episodeId,
      extractedMedChanges: graph.medication_status_updates,
      nextReviewInDays: graph.next_review_in_days,
      nextReviewDateIso: nextReviewDateForSync,
      eventStatusHint: graph.event_status_hint,
    });

    const chunks = [
      ...segments.map((segment, index) => ({
        source_type: "transcript" as const,
        source_ref: `${episodeId}: Visit [${segment.start_sec}-${segment.end_sec}]`,
        content: segment.text,
        sort: index,
      })),
      ...(documents ?? []).map((document) => ({
        source_type: document.doc_type as "prescription" | "lab_report" | "doctor_note" | "pharmacy_bill",
        source_ref: `${episodeId}: ${document.doc_type} (${document.captured_at.slice(0, 10)})`,
        content: JSON.stringify(document.extracted_data),
        sort: 10000,
      })),
    ];

    try {
      const { error: deleteError } = await supabase
        .from("episode_chunks")
        .delete()
        .eq("event_id", eventId)
        .eq("user_id", effectiveUserId)
        .like("source_ref", `${episodeId}:%`);
      if (deleteError) throw deleteError;

      const ai = createGeminiClient();
      for (const chunk of chunks) {
        if (!chunk.content.trim()) continue;
        let embedding: number[] | null = null;
        try {
          const primary = await ai.models.embedContent({
            model: "gemini-embedding-001",
            contents: chunk.content,
            config: { outputDimensionality: 768 },
          });
          const primaryValues = primary.embeddings?.[0]?.values;
          if (primaryValues?.length === 768) {
            embedding = primaryValues;
          }
        } catch (embeddingError) {
          console.warn("Primary embedding generation failed; trying fallback", embeddingError);
        }

        if (!embedding) {
          try {
            const fallback = await ai.models.embedContent({
              model: "text-embedding-004",
              contents: chunk.content,
            });
            const fallbackValues = fallback.embeddings?.[0]?.values;
            if (fallbackValues?.length === 768) embedding = fallbackValues;
          } catch (fallbackError) {
            console.warn("Fallback embedding generation failed; storing text-only chunk", fallbackError);
          }
        }

        const { error: chunkError } = await supabase.from("episode_chunks").insert({
          event_id: eventId,
          user_id: effectiveUserId,
          source_type: chunk.source_type,
          source_ref: chunk.source_ref,
          content: chunk.content,
          embedding,
        });
        if (chunkError) throw chunkError;
      }
    } catch (indexingError) {
      console.error("Episode chunk indexing failed after saving the clinical summary", indexingError);
    }

    return NextResponse.json({ reasoningGraph: graph });
  } catch (error) {
    console.error("Episode synthesis failed", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to synthesize clinical summary" },
      { status: 500 },
    );
  }
}
