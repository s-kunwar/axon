import { z } from "zod";
import type { EventStatus } from "@/types/clinical";

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
});

export const newHealthEventSchema = z.object({
  title: z.string().trim().min(2, "Enter a condition or symptom name").max(100),
  specialty: z.string().trim().max(80).optional(),
  primaryDoctorName: z.string().trim().max(120).optional(),
  primaryClinicLocation: z.string().trim().max(160).optional(),
  symptomOnsetDate: isoDateSchema.optional(),
  symptomOnsetLabel: z.string().trim().max(80).optional(),
  priorSelfMedication: z.string().trim().max(500).optional(),
  status: z.enum(["meds_ongoing", "revisit_scheduled", "resolved"]),
  nextReviewInDays: z.coerce.number().int().min(0).max(365).optional(),
  nextReviewDate: isoDateSchema.optional(),
});

export type NewHealthEventInput = z.infer<typeof newHealthEventSchema>;

export const patientProfileInputSchema = z.object({
  full_name: z.string().trim().max(160).nullable().optional(),
  age: z.preprocess(
    (value) => value === "" || value === undefined ? null : Number(value),
    z.number().int().min(0).max(130).nullable(),
  ),
  biological_sex: z.enum(["Male", "Female", "Other", "Prefer not to say"]).nullable(),
  drug_allergies: z.array(z.string().trim().min(1).max(100)).max(30),
  chronic_conditions: z.array(z.string().trim().min(1).max(100)).max(30),
});

export type PatientProfileInput = z.infer<typeof patientProfileInputSchema>;

const defaultEvidenceRef = {
  type: "audio" as const,
  quote: "Not explicitly stated in the supplied sources.",
};

export const EvidenceRefSchema = z.object({
  type: z.enum(["audio", "prescription", "lab_report", "doctor_note", "pharmacy_bill"]).default("audio"),
  start_sec: z.coerce.number().optional().nullable(),
  end_sec: z.coerce.number().optional().nullable(),
  doc_id: z.string().nullable().optional(),
  quote: z.string().default("Not explicitly stated in the supplied sources."),
}).default(defaultEvidenceRef);

export const MedicationEntrySchema = z.object({
  drug_generic: z.string().default("[unclear]"),
  brand_name: z.string().nullable().optional(),
  dosage: z.string().default("Not mentioned in the supplied sources."),
  rationale: z.string().default("Not explicitly stated in the supplied sources."),
  status: z.enum(["taking_now", "completed", "stopped_side_effects", "replaced_by_doctor"]).default("taking_now"),
  evidence_ref: EvidenceRefSchema.default(defaultEvidenceRef),
});

export const MedicationStatusUpdateSchema = z.object({
  medication_name: z.string().trim().min(1),
  action: z.enum(["taking_now", "completed", "stopped_side_effects", "replaced_by_doctor"]),
  replaced_with: z.string().nullable().optional(),
  reason: z.string().nullable().optional(),
  source_timestamp_sec: z.coerce.number().nullable().optional(),
});

export const ReasoningGraphSchema = z.object({
  doctor_name: z.string().nullable().optional(),
  clinic_location: z.string().nullable().optional(),
  next_review_in_days: z.coerce.number().nullable().optional(),
  next_review_date_iso: z.string().nullable().optional(),
  event_status_hint: z.enum(["meds_ongoing", "revisit_scheduled", "resolved"]).nullable().optional(),
  medication_status_updates: z.array(MedicationStatusUpdateSchema).default([]),
  symptom_timeline: z.string().default("Not mentioned in the supplied sources."),
  working_diagnosis: z.object({
    claim: z.string().default("Not mentioned in the supplied sources."),
    certainty: z.enum(["confirmed", "suspected", "provisional"]).default("provisional"),
    evidence_ref: EvidenceRefSchema.default(defaultEvidenceRef),
  }).default({
    claim: "Not mentioned in the supplied sources.",
    certainty: "provisional",
    evidence_ref: defaultEvidenceRef,
  }),
  differentials_ruled_out: z.array(z.object({
    condition: z.string().default("Not specified."),
    reason: z.string().default("Not specified in the supplied sources."),
    evidence_ref: EvidenceRefSchema.default(defaultEvidenceRef),
  })).default([]),
  medications: z.array(MedicationEntrySchema).default([]),
  investigations_ordered: z.array(z.object({
    test_name: z.string().default("Not specified."),
    rationale: z.string().default("Not specified in the supplied sources."),
    evidence_ref: EvidenceRefSchema.default(defaultEvidenceRef),
  })).default([]),
  recovery_timeline: z.string().default("Not mentioned in the supplied sources."),
  red_flags: z.array(z.string()).default([]),
  patient_plain_summary: z.object({
    overview: z.string().default("No summary could be generated from the supplied sources."),
    jargon_decoded: z.array(z.object({
      term: z.string(),
      simple_meaning: z.string(),
    })).default([]),
    medication_guide: z.array(z.string()).default([]),
    when_to_return: z.string().default("Follow the clinician's instructions for when to return."),
  }).default({
    overview: "No summary could be generated from the supplied sources.",
    jargon_decoded: [],
    medication_guide: [],
    when_to_return: "Follow the clinician's instructions for when to return.",
  }),
  doctor_handoff_bullets: z.array(z.object({
    bullet: z.string().default("Not specified in the supplied sources."),
    evidence_ref: EvidenceRefSchema.default(defaultEvidenceRef),
  })).max(6).default([]),
});

export const ParsedDocumentSchema = z.object({
  doc_type: z.enum(["prescription", "lab_report", "doctor_note", "pharmacy_bill"]),
  document_date: z.string().nullable().optional(),
  doctor_or_lab_name: z.string().nullable().optional(),
  clinic_location: z.string().nullable().optional(),
  source_mime_type: z.string().nullable().optional(),
  next_review_in_days: z.coerce.number().nullable().optional(),
  next_review_date_iso: z.string().nullable().optional(),
  event_status_hint: z.enum(["meds_ongoing", "revisit_scheduled", "resolved"]).nullable().optional(),
  medication_status_updates: z.array(MedicationStatusUpdateSchema).default([]),
  summary: z.string().nullable().optional().default(""),
  medications: z.array(z.object({
    name: z.string().nullable().optional().default("[unclear]"),
    dosage: z.string().nullable().optional().default("[unclear]"),
    frequency: z.string().nullable().optional().default("[unclear]"),
    duration: z.string().nullable().optional().default("[unclear]"),
    status: z.enum(["taking_now", "completed", "stopped_side_effects", "replaced_by_doctor"]).nullable().optional(),
  })).default([]),
  lab_findings: z.array(z.object({
    test: z.string().nullable().optional().default("[unclear]"),
    value: z.string().nullable().optional().default("[unclear]"),
    reference_range: z.string().nullable().optional(),
    flag: z.enum(["normal", "high", "low", "abnormal"]).nullable().optional(),
  })).default([]),
  raw_extracted_text: z.string().nullable().optional().default(""),
});

export function formatEventStatus(status: EventStatus) {
  if (status === "revisit_scheduled") {
    return { label: "Revisit Scheduled", className: "bg-[#FEF3C7] text-[#92400E]" };
  }
  if (status === "resolved") {
    return {
      label: "Resolved",
      className: "bg-[#D1FAE5] text-[#047857]",
    };
  }
  return {
    label: "Meds Going On",
    className: "bg-[#CCFBF1] text-[#0F766E]",
  };
}

export function formatReviewCountdown(
  nextReviewDate?: string | null,
  revisitInDays?: number | null,
): string | null {
  let daysUntilReview: number | null = null;
  if (nextReviewDate) {
    const dateValue = /^\d{4}-\d{2}-\d{2}$/.test(nextReviewDate)
      ? `${nextReviewDate}T00:00:00`
      : nextReviewDate;
    const parsedDate = new Date(dateValue);
    if (!Number.isNaN(parsedDate.getTime())) {
      const dueDay = Date.UTC(parsedDate.getFullYear(), parsedDate.getMonth(), parsedDate.getDate());
      const now = new Date();
      const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
      daysUntilReview = Math.round((dueDay - today) / 86_400_000);
    }
  }
  if (daysUntilReview === null && revisitInDays !== null && revisitInDays !== undefined && Number.isFinite(revisitInDays)) {
    daysUntilReview = Math.trunc(revisitInDays);
  }
  if (daysUntilReview === null) return null;
  if (daysUntilReview === 0) return "Review due today";
  if (daysUntilReview > 0) return `Review due in ${daysUntilReview} ${daysUntilReview === 1 ? "day" : "days"}`;
  const overdueDays = Math.abs(daysUntilReview);
  return `Review overdue by ${overdueDays} ${overdueDays === 1 ? "day" : "days"}`;
}
