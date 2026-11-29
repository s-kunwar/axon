export type EventStatus = "meds_ongoing" | "revisit_scheduled" | "resolved";
export type BiologicalSex = "Male" | "Female" | "Other" | "Prefer not to say";
export type VisitType = "first_visit" | "follow_up" | "second_opinion";

export interface PatientProfile {
  user_id: string;
  full_name: string | null;
  age: number | null;
  biological_sex: BiologicalSex | null;
  drug_allergies: string[];
  chronic_conditions: string[];
  updated_at: string;
}

export interface HealthEvent {
  id: string;
  user_id: string;
  title: string;
  specialty: string | null;
  status: EventStatus;
  revisit_in_days: number | null;
  primary_doctor_name: string | null;
  primary_clinic_location: string | null;
  symptom_onset_date: string | null;
  symptom_onset_label: string | null;
  prior_self_medication: string | null;
  next_review_date: string | null;
  last_visit_at: string;
  handoff_summary: Record<string, unknown>;
  created_at: string;
}

export interface ClinicalEpisode {
  id: string;
  event_id: string;
  user_id: string;
  visit_date: string;
  visit_type: VisitType;
  doctor_name: string | null;
  clinic_location: string | null;
  capture_mode: "live_consented" | "post_visit_debrief";
  audio_storage_path: string | null;
  encrypted_transcript: unknown | null;
  reasoning_graph: Record<string, unknown>;
  created_at: string;
}

export type DocumentType = "prescription" | "lab_report" | "doctor_note" | "pharmacy_bill";

export interface EventDocument {
  id: string;
  event_id: string;
  episode_id: string | null;
  user_id: string;
  doc_type: DocumentType;
  storage_path: string;
  extracted_data: Record<string, unknown>;
  doctor_name: string | null;
  clinic_location: string | null;
  captured_at: string;
}

export interface TimelineRevision {
  id: string;
  event_id: string;
  user_id: string;
  target_type: "diagnosis" | "medication";
  previous_value: string;
  new_value: string;
  revision_reason: string;
  revised_by: string;
  audio_timestamp_sec: number | null;
  source_episode_id: string | null;
  created_at: string;
}

export interface EpisodeChunk {
  id: string;
  event_id: string;
  user_id: string;
  source_type: "transcript" | "prescription" | "lab_report" | "doctor_note" | "pharmacy_bill" | "revision";
  source_ref: string;
  content: string;
  embedding: number[] | null;
}
