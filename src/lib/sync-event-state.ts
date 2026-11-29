import type { createClient } from "@/lib/supabase/server";
import type { EventStatus } from "@/types/clinical";

type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>;

export type MedicationUpdateAction =
  | "taking_now"
  | "completed"
  | "stopped_side_effects"
  | "replaced_by_doctor";

export interface ExtractedMedicationChange {
  medication_name: string;
  action: MedicationUpdateAction;
  replaced_with?: string | null;
  reason?: string | null;
  source_timestamp_sec?: number | null;
}

export type EventStatusHint = EventStatus | null | undefined;

interface SyncExtractedClinicalUpdatesInput {
  supabase: ServerSupabaseClient;
  userId: string;
  eventId: string;
  sourceDoctorName?: string | null;
  sourceTimestampSec?: number | null;
  sourceEpisodeId?: string | null;
  extractedMedChanges: ExtractedMedicationChange[];
  nextReviewInDays?: number | null;
  nextReviewDateIso?: string | null;
  eventStatusHint?: EventStatusHint;
}

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getString(value: unknown) {
  return typeof value === "string" ? value : "";
}

function normalized(value: string) {
  return value.trim().toLocaleLowerCase();
}

function medicationMatches(medication: JsonRecord, targetName: string) {
  const target = normalized(targetName);
  if (!target) return false;
  return [getString(medication.drug_generic), getString(medication.brand_name)]
    .map(normalized)
    .filter(Boolean)
    .some((candidate) => candidate.includes(target) || target.includes(candidate));
}

function medicationLabel(medication: JsonRecord) {
  const generic = getString(medication.drug_generic).trim();
  const brand = getString(medication.brand_name).trim();
  const dosage = getString(medication.dosage).trim();
  const name = brand && generic ? `${generic} (${brand})` : generic || brand || "Medication";
  return dosage ? `${name} — ${dosage}` : name;
}

function medicationStatusLabel(status: unknown) {
  if (status === "taking_now") return "Taking now";
  if (status === "active") return "Taking now";
  if (status === "completed") return "Completed";
  if (status === "stopped_side_effects") return "Stopped due to side effects";
  if (status === "replaced_by_doctor") return "Replaced by doctor";
  return "Status not recorded";
}

function isoDate(value: string | null | undefined): string | null {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    const calendarDate = new Date(Date.UTC(year, month - 1, day));
    if (
      calendarDate.getUTCFullYear() !== year
      || calendarDate.getUTCMonth() !== month - 1
      || calendarDate.getUTCDate() !== day
    ) return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

function utcDateAfterDays(baseDate: Date, days: number) {
  const date = new Date(Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth(), baseDate.getUTCDate()));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function utcDayDifference(from: Date, to: Date) {
  const fromDay = Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate());
  const toDay = Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate());
  return Math.round((toDay - fromDay) / 86_400_000);
}

function hasActiveMedication(graph: unknown) {
  if (!isRecord(graph) || !Array.isArray(graph.medications)) return false;
  return graph.medications.some((medication) => {
    if (!isRecord(medication)) return false;
    const status = getString(medication.status);
    return status === "taking_now" || status === "active";
  });
}

export async function syncExtractedClinicalUpdates({
  supabase,
  userId,
  eventId,
  sourceDoctorName,
  sourceTimestampSec,
  sourceEpisodeId,
  extractedMedChanges,
  nextReviewInDays,
  nextReviewDateIso,
  eventStatusHint,
}: SyncExtractedClinicalUpdatesInput) {
  const [
    { data: event, error: eventReadError },
    { data: episodes, error: episodesReadError },
    { data: existingRevisions, error: revisionsReadError },
  ] = await Promise.all([
    supabase.from("health_events")
      .select("id,status,next_review_date,handoff_summary")
      .eq("id", eventId)
      .eq("user_id", userId)
      .maybeSingle(),
    supabase.from("clinical_episodes")
      .select("id,reasoning_graph")
      .eq("event_id", eventId)
      .eq("user_id", userId),
    supabase.from("timeline_revisions")
      .select("previous_value,new_value,revision_reason,audio_timestamp_sec,source_episode_id")
      .eq("event_id", eventId)
      .eq("user_id", userId)
      .eq("target_type", "medication"),
  ]);
  if (eventReadError) throw new Error(`Could not read health event state: ${eventReadError.message}`);
  if (episodesReadError) throw new Error(`Could not read prior consultations: ${episodesReadError.message}`);
  if (revisionsReadError) throw new Error(`Could not read medication revisions: ${revisionsReadError.message}`);
  if (!event) throw new Error("Health event not found.");

  const changes = extractedMedChanges.filter((change) => change.medication_name.trim().length > 0);
  const updateRows: Array<{ id: string; reasoning_graph: JsonRecord }> = [];
  const finalEpisodeGraphs = new Map((episodes ?? []).map((episode) => [episode.id, episode.reasoning_graph]));
  const revisionCandidates = new Map<string, {
    event_id: string;
    user_id: string;
    target_type: "medication";
    previous_value: string;
    new_value: string;
    revision_reason: string;
    revised_by: string;
    audio_timestamp_sec: number | null;
    source_episode_id: string | null;
  }>();

  for (const episode of episodes ?? []) {
    if (!isRecord(episode.reasoning_graph)) continue;
    const graph = episode.reasoning_graph;
    if (!Array.isArray(graph.medications)) continue;
    let graphChanged = false;
    const medications = graph.medications.map((entry) => {
      if (!isRecord(entry)) return entry;
      const applicableChange = changes.filter((change) => medicationMatches(entry, change.medication_name)).slice(-1)[0];
      if (!applicableChange) return entry;
      const previousValue = `${medicationLabel(entry)} — ${medicationStatusLabel(entry.status)}`;
      if (entry.status !== applicableChange.action) {
        graphChanged = true;
      }

      if (entry.status !== applicableChange.action) {
        const replacement = applicableChange.replaced_with?.trim();
        const newValue = applicableChange.action === "replaced_by_doctor" && replacement
          ? `${replacement} — Replaced by doctor`
          : `${medicationLabel(entry)} — ${medicationStatusLabel(applicableChange.action)}`;
        const revisionReason = applicableChange.reason?.trim()
          || (applicableChange.action === "stopped_side_effects"
            ? "Stopped due to side effects"
            : applicableChange.action === "replaced_by_doctor"
              ? "Replaced by doctor"
              : `Medication status changed to ${medicationStatusLabel(applicableChange.action).toLowerCase()}`);
        const timestamp = applicableChange.source_timestamp_sec ?? sourceTimestampSec ?? null;
        const audioTimestamp = timestamp === null ? null : Math.round(timestamp);
        const revision = {
          event_id: eventId,
          user_id: userId,
          target_type: "medication" as const,
          previous_value: previousValue,
          new_value: newValue,
          revision_reason: revisionReason,
          revised_by: sourceDoctorName?.trim() || "Patient",
          audio_timestamp_sec: audioTimestamp,
          source_episode_id: sourceEpisodeId ?? null,
        };
        const key = JSON.stringify([
          revision.previous_value,
          revision.new_value,
          revision.revision_reason,
          revision.revised_by,
          revision.audio_timestamp_sec,
          revision.source_episode_id,
        ]);
        revisionCandidates.set(key, revision);
      }
      return { ...entry, status: applicableChange.action };
    });

    if (graphChanged) {
      const updatedGraph = { ...graph, medications };
      updateRows.push({ id: episode.id, reasoning_graph: updatedGraph });
      finalEpisodeGraphs.set(episode.id, updatedGraph);
    }
  }

  for (const row of updateRows) {
    const { error } = await supabase.from("clinical_episodes")
      .update({ reasoning_graph: row.reasoning_graph })
      .eq("id", row.id)
      .eq("event_id", eventId)
      .eq("user_id", userId);
    if (error) throw new Error(`Could not propagate medication status to a consultation: ${error.message}`);
  }

  const existingKeys = new Set((existingRevisions ?? []).map((revision) => JSON.stringify([
    revision.previous_value,
    revision.new_value,
    revision.revision_reason,
    sourceDoctorName?.trim() || "Patient",
    revision.audio_timestamp_sec,
    revision.source_episode_id ?? null,
  ])));
  const revisionsToInsert = [...revisionCandidates.entries()]
    .filter(([key]) => !existingKeys.has(key))
    .map(([, revision]) => revision);
  if (revisionsToInsert.length) {
    const { error } = await supabase.from("timeline_revisions").insert(revisionsToInsert);
    if (error) throw new Error(`Could not record medication revision: ${error.message}`);
  }

  const now = new Date();
  const validReviewDays = nextReviewInDays !== null
    && nextReviewInDays !== undefined
    && Number.isFinite(nextReviewInDays)
    && nextReviewInDays >= 0
    ? Math.trunc(nextReviewInDays)
    : null;
  const suppliedReviewDate = isoDate(nextReviewDateIso);
  const computedReviewDate = suppliedReviewDate
    ?? (validReviewDays !== null
      ? utcDateAfterDays(now, validReviewDays)
      : null);
  const eventUpdate: Record<string, unknown> = {};

  if (computedReviewDate) {
    const reviewDate = new Date(`${computedReviewDate}T00:00:00Z`);
    const daysUntilReview = utcDayDifference(now, reviewDate);
    eventUpdate.status = "revisit_scheduled";
    eventUpdate.revisit_in_days = validReviewDays ?? daysUntilReview;
    eventUpdate.next_review_date = computedReviewDate;
    eventUpdate.last_visit_at = now.toISOString();
  } else if (eventStatusHint === "resolved") {
    eventUpdate.status = "resolved";
    eventUpdate.next_review_date = null;
    eventUpdate.revisit_in_days = null;
    eventUpdate.last_visit_at = now.toISOString();
  } else if (eventStatusHint === "revisit_scheduled") {
    eventUpdate.status = "revisit_scheduled";
    eventUpdate.last_visit_at = now.toISOString();
  } else {
    const activeMedications = [...finalEpisodeGraphs.values()].some(hasActiveMedication);
    const existingReviewDate = isoDate(event.next_review_date);
    const hasFutureReview = existingReviewDate !== null
      && utcDayDifference(now, new Date(`${existingReviewDate}T00:00:00Z`)) > 0;
    if (
      activeMedications
      && event.status !== "resolved"
      && !(event.status === "revisit_scheduled" && hasFutureReview)
    ) {
      eventUpdate.status = "meds_ongoing";
      eventUpdate.last_visit_at = now.toISOString();
    } else if (
      eventStatusHint === "meds_ongoing"
      && event.status !== "resolved"
      && !(event.status === "revisit_scheduled" && hasFutureReview)
    ) {
      eventUpdate.status = "meds_ongoing";
      eventUpdate.last_visit_at = now.toISOString();
    }
  }

  if (changes.length && !eventUpdate.last_visit_at) {
    eventUpdate.last_visit_at = now.toISOString();
  }

  if (Object.keys(eventUpdate).length || changes.length || eventStatusHint) {
    const previousHandoff = isRecord(event.handoff_summary) ? event.handoff_summary : {};
    const activeMedicationNames = [...new Set([...finalEpisodeGraphs.values()].flatMap((graph) => {
      if (!isRecord(graph) || !Array.isArray(graph.medications)) return [];
      return graph.medications
        .filter((medication) => isRecord(medication) && (medication.status === "taking_now" || medication.status === "active"))
        .map((medication) => isRecord(medication) ? medicationLabel(medication) : "");
    }).filter(Boolean))];
    eventUpdate.handoff_summary = {
      ...previousHandoff,
      ...(changes.length ? { medication_status_updates: changes } : {}),
      ...(computedReviewDate ? {
        next_review_in_days: validReviewDays,
        next_review_date_iso: computedReviewDate,
      } : {}),
      ...(eventStatusHint ? { event_status_hint: eventStatusHint } : {}),
      active_medications: activeMedicationNames,
    };
  }

  if (Object.keys(eventUpdate).length) {
    const { error } = await supabase.from("health_events")
      .update(eventUpdate)
      .eq("id", eventId)
      .eq("user_id", userId);
    if (error) throw new Error(`Could not update health event status: ${error.message}`);
  }

  return {
    updatedEpisodes: updateRows.length,
    insertedRevisions: revisionsToInsert.length,
    nextReviewDate: computedReviewDate,
    eventStatus: typeof eventUpdate.status === "string" ? eventUpdate.status : event.status,
    persistedReviewDate: "next_review_date" in eventUpdate
      ? eventUpdate.next_review_date
      : event.next_review_date,
  };
}
