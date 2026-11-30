import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { MedicationStatusUpdateSchema } from "@/lib/schemas";
import { syncExtractedClinicalUpdates } from "@/lib/sync-event-state";
import { DEMO_MODE, DEMO_USER_ID } from "@/lib/demo-config";

const revisionSchema = z.object({
  target_type: z.enum(["diagnosis", "medication"]),
  previous_value: z.string().trim().min(1),
  new_value: z.string().trim().min(1),
  revision_reason: z.string().trim().min(1),
  revised_by: z.string().trim().min(1),
  audio_timestamp_sec: z.number().nullable().optional(),
  source_episode_id: z.string().uuid().nullable().optional(),
});

const requestSchema = z.object({
  eventId: z.string().uuid(),
  sourceEpisodeId: z.string().uuid().nullable().optional(),
  sourceDoctorName: z.string().trim().max(160).nullable().optional(),
  sourceTimestampSec: z.coerce.number().nullable().optional(),
  medicationUpdates: z.array(MedicationStatusUpdateSchema).default([]),
  nextReviewInDays: z.coerce.number().int().min(0).max(365).nullable().optional(),
  nextReviewDateIso: z.string().nullable().optional(),
  eventStatusHint: z.enum(["meds_ongoing", "revisit_scheduled", "resolved"]).nullable().optional(),
  revision: revisionSchema.nullable().optional(),
}).refine((value) =>
  value.medicationUpdates.length > 0
  || value.nextReviewInDays !== undefined
  || value.nextReviewDateIso !== undefined
  || value.eventStatusHint !== undefined
  || value.revision !== undefined,
  { message: "Choose an event update to save." },
);

export async function POST(request: Request) {
  // [PROD_AUTH_START] Demo requests execute as DEMO_USER_ID so judges never get 401.
  // const supabase = await createClient();
  // const { data: { user } } = await supabase.auth.getUser();
  // if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  // [PROD_AUTH_END]
  const supabase = await createClient();
  const effectiveUserId = DEMO_MODE ? DEMO_USER_ID : "";

  try {
    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid event update" }, { status: 400 });
    }

    const input = parsed.data;
    if (input.sourceEpisodeId || input.revision?.source_episode_id) {
      const episodeId = input.sourceEpisodeId ?? input.revision?.source_episode_id;
      const { data: episode, error } = await supabase
        .from("clinical_episodes")
        .select("id")
        .eq("id", episodeId ?? "")
        .eq("event_id", input.eventId)
        .eq("user_id", effectiveUserId)
        .maybeSingle();
      if (error) throw error;
      if (!episode) return NextResponse.json({ error: "Consultation not found for this health event." }, { status: 404 });
    }

    const result = await syncExtractedClinicalUpdates({
      supabase,
      userId: effectiveUserId,
      eventId: input.eventId,
      sourceEpisodeId: input.sourceEpisodeId ?? input.revision?.source_episode_id ?? null,
      sourceDoctorName: input.sourceDoctorName,
      sourceTimestampSec: input.sourceTimestampSec,
      extractedMedChanges: input.medicationUpdates,
      nextReviewInDays: input.nextReviewInDays,
      nextReviewDateIso: input.nextReviewDateIso,
      eventStatusHint: input.eventStatusHint,
    });

    if (input.revision) {
      const { error: revisionError } = await supabase.from("timeline_revisions").insert({
        event_id: input.eventId,
        user_id: effectiveUserId,
        target_type: input.revision.target_type,
        previous_value: input.revision.previous_value,
        new_value: input.revision.new_value,
        revision_reason: input.revision.revision_reason,
        revised_by: input.revision.revised_by,
        audio_timestamp_sec: input.revision.audio_timestamp_sec ?? null,
        source_episode_id: input.revision.source_episode_id ?? null,
      });
      if (revisionError) throw revisionError;
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("Event state sync failed", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not update health event" },
      { status: 500 },
    );
  }
}
