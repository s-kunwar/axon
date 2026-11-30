import Dexie, { type EntityTable } from "dexie";
import type {
  ClinicalEpisode,
  EventDocument,
  HealthEvent,
  PatientProfile,
  TimelineRevision,
} from "@/types/clinical";

export class AxonClinicalDB extends Dexie {
  patient_profiles!: EntityTable<PatientProfile, "user_id">;
  health_events!: EntityTable<HealthEvent, "id">;
  clinical_episodes!: EntityTable<ClinicalEpisode, "id">;
  event_documents!: EntityTable<EventDocument, "id">;
  timeline_revisions!: EntityTable<TimelineRevision, "id">;

  constructor() {
    super("AxonClinicalDB");
    this.version(1).stores({
      patient_profiles: "user_id, updated_at",
      health_events: "id, user_id, last_visit_at, status, next_review_date",
      clinical_episodes: "id, event_id, user_id, visit_date",
      event_documents: "id, event_id, user_id, episode_id, captured_at",
      timeline_revisions: "id, event_id, user_id, created_at",
    });
  }
}

let instance: AxonClinicalDB | null = null;

export function getAxonDb(): AxonClinicalDB {
  if (!instance) instance = new AxonClinicalDB();
  return instance;
}

export function isOfflineCacheAvailable(): boolean {
  return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
}
