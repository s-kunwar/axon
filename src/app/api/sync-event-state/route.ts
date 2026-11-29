import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { MedicationStatusUpdateSchema } from "@/lib/schemas";
import { syncExtractedClinicalUpdates } from "@/lib/sync-event-state";

const requestSchema = z.object({
  eventId: z.string().uuid(),
  sourceEpisodeId: z.string().uuid().nullable().optional(),
  sourceDoctorName: z.string().trim().max(160).nullable().optional(),
  sourceTimestampSec: z.coerce.number().nullable().optional(),
  medicationUpdates: z.array(MedicationStatusUpdateSchema).default([]),
  nextReviewInDays: z.coerce.number().int().min(0).max(365).nullable().optional(),
  nextReviewDateIso: z.string().nullable().optional(),
  eventStatusHint: z.enum(["meds_ongoing", "revisit_scheduled", "resolved"]).nullable().optional(),
}).refine((value) =>
  value.medicationUpdates.length > 0
  || value.nextReviewInDays !== undefined
  || value.nextReviewDateIso !== undefined
  || value.eventStatusHint !== undefined,
  { message: "Choose an event update to save." },
);

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid event update" }, { status: 400 });
    }

    const input = parsed.data;
    if (input.sourceEpisodeId) {
      const { data: episode, error } = await supabase
        .from("clinical_episodes")
        .select("id")
        .eq("id", input.sourceEpisodeId)
        .eq("event_id", input.eventId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;
      if (!episode) return NextResponse.json({ error: "Consultation not found for this health event." }, { status: 404 });
    }

    const result = await syncExtractedClinicalUpdates({
      supabase,
      userId: user.id,
      eventId: input.eventId,
      sourceEpisodeId: input.sourceEpisodeId,
      sourceDoctorName: input.sourceDoctorName,
      sourceTimestampSec: input.sourceTimestampSec,
      extractedMedChanges: input.medicationUpdates,
      nextReviewInDays: input.nextReviewInDays,
      nextReviewDateIso: input.nextReviewDateIso,
      eventStatusHint: input.eventStatusHint,
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("Event state sync failed", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not update health event" },
      { status: 500 },
    );
  }
}
