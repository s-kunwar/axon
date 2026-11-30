import { createClient } from "@/lib/supabase/client";
import { LOCAL_DATA_MODE, DEMO_USER_ID } from "@/lib/demo-config";
import { ensureDemoSeeded, resetDemoData } from "@/lib/demo-seed";
import { getAxonDb, isOfflineCacheAvailable } from "@/lib/offline-db";
import {
  newHealthEventSchema,
  patientProfileInputSchema,
  type NewHealthEventInput,
  type PatientProfileInput,
} from "@/lib/schemas";
import type {
  ClinicalEpisode,
  EventDocument,
  HealthEvent,
  PatientProfile,
  TimelineRevision,
} from "@/types/clinical";

export type MedicationStatus =
  | "taking_now"
  | "completed"
  | "stopped_side_effects"
  | "replaced_by_doctor";

export interface EvidenceRefView {
  type: string;
  start_sec: number | null;
  end_sec: number | null;
  doc_id: string | null;
  quote: string;
}

export interface TranscriptSegmentView {
  start_sec: number;
  end_sec: number;
  text: string;
}

export interface MedicationView {
  drug_generic: string;
  brand_name: string | null;
  dosage: string;
  rationale: string;
  status: MedicationStatus;
  evidence_ref: EvidenceRefView;
}

export interface HandoffBulletView {
  bullet: string;
  evidence_ref: EvidenceRefView;
}

export interface ReasoningGraphView {
  doctor_name: string | null;
  clinic_location: string | null;
  symptom_timeline: string;
  working_diagnosis: { claim: string; certainty: string; evidence_ref: EvidenceRefView };
  differentials_ruled_out: { condition: string; reason: string; evidence_ref: EvidenceRefView }[];
  medications: MedicationView[];
  investigations_ordered: { test_name: string; rationale: string; evidence_ref: EvidenceRefView }[];
  recovery_timeline: string;
  red_flags: string[];
  patient_plain_summary: {
    overview: string;
    jargon_decoded: { term: string; simple_meaning: string }[];
    medication_guide: string[];
    when_to_return: string;
  };
  doctor_handoff_bullets: HandoffBulletView[];
  transcript_segments: TranscriptSegmentView[];
  next_review_in_days: number | null;
  next_review_date_iso: string | null;
  event_status_hint: string | null;
}

export interface ClinicSnapshot {
  profile: PatientProfile | null;
  events: HealthEvent[];
  episodes: ClinicalEpisode[];
  documents: EventDocument[];
  revisions: TimelineRevision[];
}

export interface RevisionInput {
  eventId: string;
  target_type: "diagnosis" | "medication";
  previous_value: string;
  new_value: string;
  revision_reason: string;
  revised_by: string;
  audio_timestamp_sec?: number | null;
  source_episode_id?: string | null;
}

export interface EventStatePatch {
  eventStatusHint?: HealthEvent["status"];
  nextReviewDateIso?: string | null;
  nextReviewInDays?: number | null;
}

export interface MedicationStatusInput {
  eventId: string;
  sourceEpisodeId: string;
  medicationName: string;
  nextStatus: MedicationStatus;
  reason: string;
  revisedBy: string;
  audioTimestampSec?: number | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asNullableString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asRecords(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function asEvidenceRef(value: unknown): EvidenceRefView {
  const ref = isRecord(value) ? value : {};
  return {
    type: asString(ref.type) || "audio",
    start_sec: asNumber(ref.start_sec),
    end_sec: asNumber(ref.end_sec),
    doc_id: asNullableString(ref.doc_id),
    quote: asString(ref.quote),
  };
}

function asMedication(value: Record<string, unknown>): MedicationView {
  const status = value.status;
  return {
    drug_generic: asString(value.drug_generic),
    brand_name: asNullableString(value.brand_name),
    dosage: asString(value.dosage),
    rationale: asString(value.rationale),
    status: status === "completed" || status === "stopped_side_effects" || status === "replaced_by_doctor"
      ? status
      : "taking_now",
    evidence_ref: asEvidenceRef(value.evidence_ref),
  };
}

export function asGraph(value: unknown): ReasoningGraphView {
  const graph = isRecord(value) ? value : {};
  const diagnosis = isRecord(graph.working_diagnosis) ? graph.working_diagnosis : {};
  const plain = isRecord(graph.patient_plain_summary) ? graph.patient_plain_summary : {};
  return {
    doctor_name: asNullableString(graph.doctor_name),
    clinic_location: asNullableString(graph.clinic_location),
    symptom_timeline: asString(graph.symptom_timeline),
    working_diagnosis: {
      claim: asString(diagnosis.claim) || "Not recorded in previous visits or uploaded reports.",
      certainty: asString(diagnosis.certainty) || "provisional",
      evidence_ref: asEvidenceRef(diagnosis.evidence_ref),
    },
    differentials_ruled_out: asRecords(graph.differentials_ruled_out).map((item) => ({
      condition: asString(item.condition),
      reason: asString(item.reason),
      evidence_ref: asEvidenceRef(item.evidence_ref),
    })),
    medications: asRecords(graph.medications).map(asMedication),
    investigations_ordered: asRecords(graph.investigations_ordered).map((item) => ({
      test_name: asString(item.test_name),
      rationale: asString(item.rationale),
      evidence_ref: asEvidenceRef(item.evidence_ref),
    })),
    recovery_timeline: asString(graph.recovery_timeline),
    red_flags: Array.isArray(graph.red_flags) ? graph.red_flags.filter((item): item is string => typeof item === "string") : [],
    patient_plain_summary: {
      overview: asString(plain.overview),
      jargon_decoded: asRecords(plain.jargon_decoded).map((item) => ({
        term: asString(item.term),
        simple_meaning: asString(item.simple_meaning),
      })),
      medication_guide: Array.isArray(plain.medication_guide) ? plain.medication_guide.filter((item): item is string => typeof item === "string") : [],
      when_to_return: asString(plain.when_to_return),
    },
    doctor_handoff_bullets: asRecords(graph.doctor_handoff_bullets).map((item) => ({
      bullet: asString(item.bullet),
      evidence_ref: asEvidenceRef(item.evidence_ref),
    })),
    transcript_segments: asRecords(graph.transcript_segments).map((item) => ({
      start_sec: asNumber(item.start_sec) ?? 0,
      end_sec: asNumber(item.end_sec) ?? 0,
      text: asString(item.text),
    })),
    next_review_in_days: asNumber(graph.next_review_in_days),
    next_review_date_iso: asNullableString(graph.next_review_date_iso),
    event_status_hint: asNullableString(graph.event_status_hint),
  };
}

function byNewest<T>(rows: T[], field: string): T[] {
  return [...rows].sort((left, right) => {
    const recordLeft = left as unknown as Record<string, unknown>;
    const recordRight = right as unknown as Record<string, unknown>;
    return new Date(String(recordRight[field])).getTime() - new Date(String(recordLeft[field])).getTime();
  });
}

export async function getCurrentUserId(): Promise<string> {
  if (LOCAL_DATA_MODE) return DEMO_USER_ID;
  const supabase = createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Your session expired. Please sign in again.");
  return data.user.id;
}

export async function loadClinicSnapshot(): Promise<ClinicSnapshot> {
  if (LOCAL_DATA_MODE) {
    await ensureDemoSeeded();
    if (!isOfflineCacheAvailable()) {
      return { profile: null, events: [], episodes: [], documents: [], revisions: [] };
    }
    const db = getAxonDb();
    const [profile, events, episodes, documents, revisions] = await Promise.all([
      db.patient_profiles.get(DEMO_USER_ID) ?? null,
      db.health_events.toArray(),
      db.clinical_episodes.toArray(),
      db.event_documents.toArray(),
      db.timeline_revisions.toArray(),
    ]);
    return {
      profile: profile ?? null,
      events: byNewest(events, "last_visit_at"),
      episodes: byNewest(episodes, "visit_date"),
      documents: byNewest(documents, "captured_at"),
      revisions: byNewest(revisions, "created_at"),
    };
  }

  const userId = await getCurrentUserId();
  const supabase = createClient();
  const [profileResult, eventsResult, episodesResult, documentsResult, revisionsResult] = await Promise.all([
    supabase.from("patient_profiles").select("*").eq("user_id", userId).maybeSingle(),
    supabase.from("health_events").select("*").eq("user_id", userId).order("last_visit_at", { ascending: false }),
    supabase.from("clinical_episodes").select("*").eq("user_id", userId),
    supabase.from("event_documents").select("*").eq("user_id", userId),
    supabase.from("timeline_revisions").select("*").eq("user_id", userId),
  ]);
  if (eventsResult.error) throw new Error(eventsResult.error.message);
  return {
    profile: (profileResult.data as PatientProfile | null) ?? null,
    events: (eventsResult.data ?? []) as HealthEvent[],
    episodes: (episodesResult.data ?? []) as ClinicalEpisode[],
    documents: (documentsResult.data ?? []) as EventDocument[],
    revisions: (revisionsResult.data ?? []) as TimelineRevision[],
  };
}

export async function loadEventSnapshot(eventId: string): Promise<{
  profile: PatientProfile | null;
  event: HealthEvent;
  episodes: ClinicalEpisode[];
  documents: EventDocument[];
  revisions: TimelineRevision[];
} | null> {
  const snapshot = await loadClinicSnapshot();
  const event = snapshot.events.find((item) => item.id === eventId);
  if (!event) return null;
  return {
    profile: snapshot.profile,
    event,
    episodes: byNewest(snapshot.episodes.filter((item) => item.event_id === eventId), "visit_date"),
    documents: byNewest(snapshot.documents.filter((item) => item.event_id === eventId), "captured_at"),
    revisions: byNewest(snapshot.revisions.filter((item) => item.event_id === eventId), "created_at"),
  };
}

export async function createEvent(input: NewHealthEventInput): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const parsed = newHealthEventSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const userId = await getCurrentUserId();
  const now = new Date().toISOString();
  const dueDate = parsed.data.nextReviewDate ?? (parsed.data.nextReviewInDays === undefined
    ? null
    : new Date(Date.now() + parsed.data.nextReviewInDays * 86_400_000).toISOString().slice(0, 10));

  const record: HealthEvent = {
    id: crypto.randomUUID(),
    user_id: userId,
    title: parsed.data.title,
    specialty: parsed.data.specialty ?? null,
    status: parsed.data.status,
    revisit_in_days: parsed.data.status === "revisit_scheduled" ? parsed.data.nextReviewInDays ?? null : null,
    primary_doctor_name: parsed.data.primaryDoctorName ?? null,
    primary_clinic_location: parsed.data.primaryClinicLocation ?? null,
    symptom_onset_date: parsed.data.symptomOnsetDate ?? null,
    symptom_onset_label: parsed.data.symptomOnsetLabel ?? null,
    prior_self_medication: parsed.data.priorSelfMedication ?? null,
    next_review_date: dueDate,
    last_visit_at: now,
    handoff_summary: {},
    created_at: now,
  };

  if (LOCAL_DATA_MODE) {
    if (!isOfflineCacheAvailable()) return { ok: false, error: "Offline storage is unavailable." };
    await ensureDemoSeeded();
    await getAxonDb().health_events.put(record);
    return { ok: true, id: record.id };
  }

  const { data, error } = await createClient()
    .from("health_events")
    .insert({
      user_id: userId,
      title: record.title,
      specialty: record.specialty,
      status: record.status,
      revisit_in_days: record.revisit_in_days,
      primary_doctor_name: record.primary_doctor_name,
      primary_clinic_location: record.primary_clinic_location,
      symptom_onset_date: record.symptom_onset_date,
      symptom_onset_label: record.symptom_onset_label,
      prior_self_medication: record.prior_self_medication,
      next_review_date: record.next_review_date,
      last_visit_at: record.last_visit_at,
      handoff_summary: {},
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, id: data.id };
}

export async function savePatientProfile(input: PatientProfileInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = patientProfileInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check your profile." };
  const userId = await getCurrentUserId();
  const record: PatientProfile = {
    user_id: userId,
    full_name: parsed.data.full_name ?? null,
    age: parsed.data.age,
    biological_sex: parsed.data.biological_sex,
    drug_allergies: parsed.data.drug_allergies,
    chronic_conditions: parsed.data.chronic_conditions,
    updated_at: new Date().toISOString(),
  };

  if (LOCAL_DATA_MODE) {
    if (!isOfflineCacheAvailable()) return { ok: false, error: "Offline storage is unavailable." };
    await ensureDemoSeeded();
    await getAxonDb().patient_profiles.put(record);
    return { ok: true };
  }

  const { error } = await createClient().from("patient_profiles").upsert(record, { onConflict: "user_id" });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

function medicationMatches(name: string, candidate: string): boolean {
  const left = name.trim().toLocaleLowerCase();
  const right = candidate.trim().toLocaleLowerCase();
  return Boolean(left && right && (left.includes(right) || right.includes(left)));
}

export async function saveRevision(input: RevisionInput): Promise<void> {
  const userId = await getCurrentUserId();
  const revision: TimelineRevision = {
    id: crypto.randomUUID(),
    event_id: input.eventId,
    user_id: userId,
    target_type: input.target_type,
    previous_value: input.previous_value,
    new_value: input.new_value,
    revision_reason: input.revision_reason,
    revised_by: input.revised_by,
    audio_timestamp_sec: input.audio_timestamp_sec ?? null,
    source_episode_id: input.source_episode_id ?? null,
    created_at: new Date().toISOString(),
  };

  if (!LOCAL_DATA_MODE) {
    const response = await fetch("/api/sync-event-state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventId: input.eventId,
        sourceEpisodeId: input.source_episode_id ?? null,
        revision: {
          target_type: input.target_type,
          previous_value: input.previous_value,
          new_value: input.new_value,
          revision_reason: input.revision_reason,
          revised_by: input.revised_by,
          audio_timestamp_sec: input.audio_timestamp_sec ?? null,
          source_episode_id: input.source_episode_id ?? null,
        },
      }),
    });
    if (!response.ok) {
      const body = await response.json() as { error?: string };
      throw new Error(body.error ?? "The revision could not be saved.");
    }
    return;
  }

  const db = getAxonDb();
  const event = await db.health_events.get(input.eventId);
  const episodes = await db.clinical_episodes.where("event_id").equals(input.eventId).toArray();
  const targetEpisode = episodes.find((episode) => episode.id === input.source_episode_id) ?? episodes[0];

  if (targetEpisode) {
    const graph = asGraph(targetEpisode.reasoning_graph);
    if (input.target_type === "diagnosis") {
      graph.working_diagnosis.claim = input.new_value;
      graph.working_diagnosis.evidence_ref = {
        type: "revision",
        start_sec: input.audio_timestamp_sec ?? null,
        end_sec: null,
        doc_id: null,
        quote: input.revision_reason,
      };
    } else {
      graph.medications = graph.medications.map((medication) => {
        const currentName = [medication.drug_generic, medication.brand_name].filter(Boolean).join(" ");
        return medicationMatches(input.previous_value, currentName)
          ? { ...medication, status: "replaced_by_doctor" as const }
          : medication;
      });
      if (!graph.medications.some((medication) => medicationMatches(input.new_value, medication.drug_generic))) {
        graph.medications.push({
          drug_generic: input.new_value,
          brand_name: null,
          dosage: "As stated by the revising doctor",
          rationale: input.revision_reason,
          status: "taking_now",
          evidence_ref: {
            type: "revision",
            start_sec: input.audio_timestamp_sec ?? null,
            end_sec: null,
            doc_id: null,
            quote: input.revision_reason,
          },
        });
      }
    }
    await db.clinical_episodes.put({ ...targetEpisode, reasoning_graph: graph as unknown as Record<string, unknown> });
    if (event) {
      const handoff = isRecord(event.handoff_summary) ? event.handoff_summary : {};
      await db.health_events.put({
        ...event,
        handoff_summary: {
          ...handoff,
          latest_revision: {
            target_type: input.target_type,
            previous_value: input.previous_value,
            new_value: input.new_value,
            revision_reason: input.revision_reason,
            revised_by: input.revised_by,
          },
          active_medications: graph.medications
            .filter((medication) => medication.status === "taking_now")
            .map((medication) => medication.drug_generic),
        },
      });
    }
  }

  await db.timeline_revisions.put(revision);
}

export async function updateEventState(eventId: string, patch: EventStatePatch): Promise<void> {
  if (!LOCAL_DATA_MODE) {
    const response = await fetch("/api/sync-event-state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventId,
        eventStatusHint: patch.eventStatusHint,
        nextReviewDateIso: patch.nextReviewDateIso,
        nextReviewInDays: patch.nextReviewInDays,
      }),
    });
    if (!response.ok) {
      const body = await response.json() as { error?: string };
      throw new Error(body.error ?? "The event could not be updated.");
    }
    return;
  }

  const db = getAxonDb();
  const event = await db.health_events.get(eventId);
  if (!event) return;
  const reviewDate = patch.nextReviewDateIso === undefined
    ? event.next_review_date
    : patch.nextReviewDateIso;
  const status = patch.eventStatusHint ?? (reviewDate ? "revisit_scheduled" : event.status);
  await db.health_events.put({
    ...event,
    status,
    next_review_date: reviewDate,
    revisit_in_days: status === "revisit_scheduled" ? patch.nextReviewInDays ?? event.revisit_in_days ?? 14 : null,
    last_visit_at: new Date().toISOString(),
  });
}

export async function updateMedicationStatus(input: MedicationStatusInput): Promise<void> {
  const userId = await getCurrentUserId();
  if (!LOCAL_DATA_MODE) {
    const response = await fetch("/api/sync-event-state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventId: input.eventId,
        sourceEpisodeId: input.sourceEpisodeId,
        sourceTimestampSec: input.audioTimestampSec ?? null,
        medicationUpdates: [{
          medication_name: input.medicationName,
          action: input.nextStatus,
          reason: input.reason,
          source_timestamp_sec: input.audioTimestampSec ?? null,
        }],
      }),
    });
    if (!response.ok) {
      const body = await response.json() as { error?: string };
      throw new Error(body.error ?? "The medication status could not be saved.");
    }
    return;
  }

  const db = getAxonDb();
  const episodes = await db.clinical_episodes.where("event_id").equals(input.eventId).toArray();
  const updated: ClinicalEpisode[] = [];
  for (const episode of episodes) {
    const graph = asGraph(episode.reasoning_graph);
    let changed = false;
    graph.medications = graph.medications.map((medication) => {
      const currentName = [medication.drug_generic, medication.brand_name].filter(Boolean).join(" ");
      if (!medicationMatches(input.medicationName, currentName)) return medication;
      changed = true;
      return { ...medication, status: input.nextStatus };
    });
    if (changed) {
      const record = { ...episode, reasoning_graph: graph as unknown as Record<string, unknown> };
      await db.clinical_episodes.put(record);
      updated.push(record);
    }
  }
  if (updated.length === 0) return;

  await db.timeline_revisions.put({
    id: crypto.randomUUID(),
    event_id: input.eventId,
    user_id: userId,
    target_type: "medication",
    previous_value: input.medicationName,
    new_value: input.nextStatus === "replaced_by_doctor" ? input.reason : `${input.medicationName} — ${input.nextStatus.replaceAll("_", " ")}`,
    revision_reason: input.reason,
    revised_by: input.revisedBy,
    audio_timestamp_sec: input.audioTimestampSec ?? null,
    source_episode_id: input.sourceEpisodeId,
    created_at: new Date().toISOString(),
  });
}

export async function mirrorHandoffOffline(
  eventId: string,
  handoffSummary: Record<string, unknown>,
  profile?: PatientProfile | null,
): Promise<void> {
  if (!isOfflineCacheAvailable() || (typeof navigator !== "undefined" && navigator.onLine)) return;
  const db = getAxonDb();
  const event = await db.health_events.get(eventId);
  if (!event) return;
  await db.health_events.put({
    ...event,
    handoff_summary: { ...(isRecord(event.handoff_summary) ? event.handoff_summary : {}), ...handoffSummary },
  });
  if (profile?.user_id) {
    await db.patient_profiles.put({
      ...profile,
      updated_at: new Date().toISOString(),
    });
  }
}

export async function saveEventDocument(document: EventDocument): Promise<void> {
  if (!LOCAL_DATA_MODE || !isOfflineCacheAvailable()) return;
  await getAxonDb().event_documents.put(document);
}

export async function saveClinicalEpisode(episode: ClinicalEpisode, handoffSummary?: Record<string, unknown>): Promise<void> {
  if (!LOCAL_DATA_MODE || !isOfflineCacheAvailable()) return;
  const db = getAxonDb();
  await db.clinical_episodes.put(episode);
  const event = await db.health_events.get(episode.event_id);
  if (event) {
    await db.health_events.put({
      ...event,
      last_visit_at: episode.visit_date,
      handoff_summary: { ...(isRecord(event.handoff_summary) ? event.handoff_summary : {}), ...(handoffSummary ?? {}) },
    });
  }
}

export { resetDemoData };
