import { LOCAL_DATA_MODE, DEMO_USER_ID, DEMO_USER_NAME } from "@/lib/demo-config";
import { getAxonDb, isOfflineCacheAvailable } from "@/lib/offline-db";
import type {
  ClinicalEpisode,
  EventDocument,
  HealthEvent,
  PatientProfile,
  TimelineRevision,
} from "@/types/clinical";

export const DEMO_EVENT_IDS = {
  eyeInfection: "11111111-1111-4111-8111-111111111111",
  thyroid: "22222222-2222-4222-8222-222222222221",
  ankleSprain: "33333333-3333-4333-8333-333333333331",
} as const;

export const DEMO_EPISODE_IDS = {
  eyeVisit: "11111111-1111-4111-8111-111111111112",
  thyroidVisit: "22222222-2222-4222-8222-222222222222",
  ankleVisit: "33333333-3333-4333-8333-333333333332",
} as const;

function daysFromToday(days: number): string {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

const eyeGraph: Record<string, unknown> = {
  doctor_name: "Dr. Priya Nair",
  clinic_location: "Indiranagar Eye Clinic, Bengaluru",
  symptom_timeline: "Right-eye watering and stickiness for 3 days; one day of over-the-counter rose water eye drops before review.",
  working_diagnosis: {
    claim: "Suspected bacterial conjunctivitis (right eye)",
    certainty: "suspected",
    evidence_ref: { type: "audio", start_sec: 42, end_sec: 49, quote: "Suspected bacterial conjunctivitis." },
  },
  differentials_ruled_out: [
    {
      condition: "Viral keratitis",
      reason: "No severe photophobia and discharge is thick and purulent rather than watery.",
      evidence_ref: { type: "audio", start_sec: 42, end_sec: 51, quote: "Viral keratitis rule out ho raha hai." },
    },
    {
      condition: "Corneal ulcer",
      reason: "Vision is clear and there is no focal corneal opacity or severe light sensitivity.",
      evidence_ref: { type: "audio", start_sec: 44, end_sec: 54, quote: "Corneal ulcer nahi lag raha, vision clear hai." },
    },
  ],
  medications: [
    {
      drug_generic: "Moxifloxacin 0.5% Eye Drops (Vigamox)",
      brand_name: null,
      dosage: "1 drop QID x 5 days",
      rationale: "Broad-spectrum empirical antibiotic cover for thick purulent discharge",
      status: "taking_now",
      evidence_ref: { type: "audio", start_sec: 56, end_sec: 68, quote: "Moxifloxacin 0.5% eye drops, one drop QID for five days." },
    },
  ],
  investigations_ordered: [],
  recovery_timeline: "Expect improvement in 3-5 days; complete the full 5-day antibiotic course even if symptoms settle earlier.",
  red_flags: ["Blurred vision", "Severe light sensitivity"],
  patient_plain_summary: {
    overview: "A likely bacterial eye infection in the right eye. Antibiotic drops should clear it in about five days.",
    jargon_decoded: [
      { term: "Conjunctivitis", simple_meaning: "Inflammation of the thin layer covering the white of the eye." },
      { term: "Purulent", simple_meaning: "Thick, yellow-green discharge rather than plain watery tears." },
      { term: "Empirical", simple_meaning: "Treatment started from the likely cause before a lab test confirms it." },
      { term: "QID", simple_meaning: "Four times a day." },
    ],
    medication_guide: ["Wash hands before putting drops in.", "Do not touch the dropper tip to the eye.", "Continue all five days even if the eye feels better."],
    when_to_return: "Return immediately if vision blurs or bright light becomes painful.",
  },
  doctor_handoff_bullets: [
    {
      bullet: "Right-eye purulent discharge and morning stickiness for 3 days.",
      evidence_ref: { type: "audio", start_sec: 14, end_sec: 20, quote: "3 din se pani aa raha hai, subah chipak gaya tha." },
    },
    {
      bullet: "Self-medicated with over-the-counter rose water eye drops for 1 day.",
      evidence_ref: { type: "audio", start_sec: 31, end_sec: 39, quote: "Rose water drops 1 din istemal kiye the." },
    },
    {
      bullet: "Working diagnosis: suspected bacterial conjunctivitis (right eye).",
      evidence_ref: { type: "audio", start_sec: 42, end_sec: 49, quote: "Suspected bacterial conjunctivitis." },
    },
    {
      bullet: "Viral keratitis and corneal ulcer ruled out on clear vision and absence of severe photophobia.",
      evidence_ref: { type: "audio", start_sec: 42, end_sec: 54, quote: "Viral keratitis aur corneal ulcer rule out." },
    },
    {
      bullet: "Started Vigamox 0.5% drops QID for 5 days for empirical broad-spectrum cover.",
      evidence_ref: { type: "audio", start_sec: 56, end_sec: 68, quote: "Moxifloxacin 0.5% eye drops, one drop QID for five days." },
    },
    {
      bullet: "Red flags counselled: blurred vision and severe light sensitivity; Refresh Tears SOS for dryness.",
      evidence_ref: { type: "audio", start_sec: 68, end_sec: 72, quote: "Blurred vision, severe light sensitivity." },
    },
  ],
  transcript_segments: [
    { start_sec: 8, end_sec: 13, text: "[00:08] Doctor: Aankh mein kya problem hai? Kab se hai?" },
    { start_sec: 14, end_sec: 20, text: "[00:14] Patient: Right eye se 3 din se pani aa raha hai, subah bilkul chipak gaya tha." },
    { start_sec: 24, end_sec: 30, text: "[00:24] Doctor: Discharge kaisa hai — paani jaisa ya mota aur peela?" },
    { start_sec: 31, end_sec: 39, text: "[00:31] Patient: Thoda mota aur peela hai. Rose water drops 1 din istemal kiye the." },
    { start_sec: 42, end_sec: 54, text: "[00:42] Doctor: Suspected bacterial conjunctivitis. Viral keratitis aur corneal ulcer rule out; vision clear hai aur severe photophobia nahi hai." },
    { start_sec: 56, end_sec: 68, text: "[00:56] Doctor: Moxifloxacin 0.5% eye drops, Vigamox, one drop QID for five days — broad-spectrum cover for purulent discharge." },
    { start_sec: 64, end_sec: 70, text: "[01:04] Patient: Blurred vision ya tez roshni se dard hua to?" },
    { start_sec: 68, end_sec: 72, text: "[01:08] Doctor: Blurred vision aur severe light sensitivity mein turbon check karna." },
    { start_sec: 70, end_sec: 72, text: "[01:12] Doctor: Refresh Tears SOS for dryness; paanch din baad review." },
  ],
  next_review_in_days: null,
  next_review_date_iso: null,
  event_status_hint: "meds_ongoing",
};

const thyroidGraph: Record<string, unknown> = {
  doctor_name: "Dr. Arvind Kulkarni",
  clinic_location: "Koramangala Endocrine Care",
  symptom_timeline: "Fatigue and mild weight gain; repeat thyroid panel reviewed today.",
  working_diagnosis: {
    claim: "Subclinical hypothyroidism",
    certainty: "confirmed",
    evidence_ref: { type: "lab_report", doc_id: "22222222-2222-4222-8222-222222222223", quote: "TSH: 7.8 mIU/L [High]" },
  },
  differentials_ruled_out: [],
  medications: [
    {
      drug_generic: "Thyronorm 50 mcg",
      brand_name: null,
      dosage: "1 tablet empty stomach morning",
      rationale: "Replace low-level thyroid hormone to normalise the raised TSH",
      status: "taking_now",
      evidence_ref: { type: "prescription", doc_id: "22222222-2222-4222-8222-222222222223", quote: "Thyronorm 50 mcg — 1 tablet empty stomach morning" },
    },
  ],
  investigations_ordered: [
    { test_name: "Repeat TSH and Free T4", rationale: "Review after 14 days of therapy", evidence_ref: { type: "lab_report", quote: "TSH 7.8, Free T4 1.1" } },
  ],
  recovery_timeline: "Recheck thyroid function in 14 days; dose adjustment depends on the repeat TSH.",
  red_flags: ["New palpitations", "Excessive heat intolerance"],
  patient_plain_summary: {
    overview: "Your thyroid hormone level is slightly low. The small morning tablet replaces what your body is not making enough of; we will repeat the blood test in two weeks.",
    jargon_decoded: [
      { term: "TSH", simple_meaning: "A blood signal that rises when the thyroid gland is underactive." },
      { term: "Subclinical", simple_meaning: "Early thyroid change where symptoms are mild and Free T4 is still normal." },
    ],
    medication_guide: ["Take on an empty stomach with water.", "Wait 45 minutes before breakfast or coffee."],
    when_to_return: "Return for the repeat blood test in 14 days, or sooner for palpitations.",
  },
  doctor_handoff_bullets: [
    {
      bullet: "TSH 7.8 mIU/L (high; reference 0.4–4.2), Free T4 1.1 ng/dL (normal).",
      evidence_ref: { type: "lab_report", doc_id: "22222222-2222-4222-8222-222222222223", quote: "TSH: 7.8 mIU/L [High]; Free T4: 1.1 ng/dL [Normal]" },
    },
    {
      bullet: "Diagnosis: subclinical hypothyroidism, confirmed on today's lab report.",
      evidence_ref: { type: "lab_report", quote: "Subclinical Hypothyroidism" },
    },
    {
      bullet: "Thyronorm 50 mcg once each morning on an empty stomach.",
      evidence_ref: { type: "prescription", quote: "1 tablet empty stomach morning" },
    },
    {
      bullet: "Repeat TSH and Free T4 review scheduled in 14 days.",
      evidence_ref: { type: "audio", start_sec: 24, end_sec: 30, quote: "Review after 14 days." },
    },
  ],
  transcript_segments: [
    { start_sec: 6, end_sec: 14, text: "[00:06] Doctor: Thyroid report dekhiye — TSH 7.8 high hai, Free T4 normal hai." },
    { start_sec: 18, end_sec: 26, text: "[00:18] Doctor: Subclinical hypothyroidism. Thyronorm 50 mcg empty stomach morning." },
    { start_sec: 24, end_sec: 30, text: "[00:24] Doctor: 14 din baad repeat TSH aur Free T4 ke liye review." },
  ],
  next_review_in_days: 14,
  next_review_date_iso: null,
  event_status_hint: "revisit_scheduled",
};

const ankleGraph: Record<string, unknown> = {
  doctor_name: "Dr. Meera Krishnan",
  clinic_location: "HSR Sports Ortho Clinic",
  symptom_timeline: "Left ankle twist while playing; sprain managed conservatively and now resolved.",
  working_diagnosis: {
    claim: "Left ankle ligament sprain (resolved)",
    certainty: "confirmed",
    evidence_ref: { type: "audio", start_sec: 12, end_sec: 20, quote: "Grade 1 lateral ligament sprain." },
  },
  differentials_ruled_out: [
    { condition: "Fracture", reason: "No bony tenderness and ability to weight-bear immediately after injury.", evidence_ref: { type: "audio", quote: "X-ray normal, fracture nahi." } },
  ],
  medications: [
    {
      drug_generic: "Topical Diclofenac Gel + Ice Compression",
      brand_name: null,
      dosage: "Apply thin layer TID for 7 days",
      rationale: "Patient reported mild gastritis history; switched to topical NSAID to avoid gastric irritation",
      status: "taking_now",
      evidence_ref: { type: "audio", start_sec: 40, end_sec: 52, quote: "Topical diclofenac gel and ice compression." },
    },
  ],
  investigations_ordered: [],
  recovery_timeline: "Full recovery expected within 2–3 weeks with rest, ice and gradual mobility.",
  red_flags: ["Inability to bear weight", "Increasing swelling after 72 hours"],
  patient_plain_summary: {
    overview: "A mild ankle ligament sprain that has settled. The oral pain tablet was changed to a gel because of your sensitive stomach.",
    jargon_decoded: [{ term: "NSAID", simple_meaning: "A pain-relieving anti-inflammatory medicine that can irritate the stomach when swallowed." }],
    medication_guide: ["Apply a thin layer of gel three times daily.", "Ice the ankle for 15 minutes, three times a day."],
    when_to_return: "Return if you cannot walk or the swelling keeps increasing.",
  },
  doctor_handoff_bullets: [
    { bullet: "Grade 1 left ankle lateral ligament sprain; fracture ruled out clinically.", evidence_ref: { type: "audio", start_sec: 12, end_sec: 20, quote: "Grade 1 lateral ligament sprain." } },
    { bullet: "Oral Aceclofenac 100mg BD replaced with topical Diclofenac Gel + ice because of gastritis history.", evidence_ref: { type: "audio", start_sec: 40, end_sec: 52, quote: "Gastritis history hai, topical NSAID use karenge." } },
    { bullet: "Episode marked resolved after full recovery.", evidence_ref: { type: "audio", start_sec: 60, end_sec: 66, quote: "Ab completely resolved hai." } },
  ],
  transcript_segments: [
    { start_sec: 8, end_sec: 16, text: "[00:08] Patient: Left ankle twist hua tha, ab chala ja raha hai." },
    { start_sec: 12, end_sec: 20, text: "[00:12] Doctor: Grade 1 lateral ligament sprain hai; X-ray normal, fracture nahi." },
    { start_sec: 36, end_sec: 52, text: "[00:36] Patient: Aceclofenac se pet thik nahi lag raha tha." },
    { start_sec: 40, end_sec: 52, text: "[00:40] Doctor: Oral Aceclofenac 100mg BD band karke Topical Diclofenac Gel + Ice Compression shuru karte hain." },
    { start_sec: 60, end_sec: 66, text: "[01:00] Doctor: Ab ankle completely resolved hai." },
  ],
  next_review_in_days: null,
  next_review_date_iso: null,
  event_status_hint: "resolved",
};

function buildRecords(): {
  profile: PatientProfile;
  events: HealthEvent[];
  episodes: ClinicalEpisode[];
  documents: EventDocument[];
  revisions: TimelineRevision[];
} {
  const now = new Date().toISOString();
  const profile: PatientProfile = {
    user_id: DEMO_USER_ID,
    full_name: DEMO_USER_NAME,
    age: 24,
    biological_sex: "Male",
    drug_allergies: ["Penicillin"],
    chronic_conditions: ["Subclinical Hypothyroidism"],
    updated_at: now,
  };

  const events: HealthEvent[] = [
    {
      id: DEMO_EVENT_IDS.eyeInfection,
      user_id: DEMO_USER_ID,
      title: "Right Eye Infection",
      specialty: "Ophthalmology",
      status: "meds_ongoing",
      revisit_in_days: null,
      primary_doctor_name: "Dr. Priya Nair",
      primary_clinic_location: "Indiranagar Eye Clinic, Bengaluru",
      symptom_onset_date: daysFromToday(-3),
      symptom_onset_label: "3 days ago",
      prior_self_medication: "Used over-the-counter rose water eye drops for 1 day",
      next_review_date: null,
      last_visit_at: now,
      handoff_summary: {
        doctor_handoff_bullets: eyeGraph.doctor_handoff_bullets,
        patient_plain_summary: eyeGraph.patient_plain_summary,
        recovery_timeline: eyeGraph.recovery_timeline,
        red_flags: eyeGraph.red_flags,
        active_medications: ["Moxifloxacin 0.5% Eye Drops (Vigamox)"],
      },
      created_at: now,
    },
    {
      id: DEMO_EVENT_IDS.thyroid,
      user_id: DEMO_USER_ID,
      title: "Subclinical Hypothyroidism",
      specialty: "Endocrinology",
      status: "revisit_scheduled",
      revisit_in_days: 14,
      primary_doctor_name: "Dr. Arvind Kulkarni",
      primary_clinic_location: "Koramangala Endocrine Care",
      symptom_onset_date: null,
      symptom_onset_label: "Fatigue and weight gain",
      prior_self_medication: null,
      next_review_date: daysFromToday(14),
      last_visit_at: daysAgo(2),
      handoff_summary: {
        doctor_handoff_bullets: thyroidGraph.doctor_handoff_bullets,
        patient_plain_summary: thyroidGraph.patient_plain_summary,
        recovery_timeline: thyroidGraph.recovery_timeline,
        red_flags: thyroidGraph.red_flags,
        active_medications: ["Thyronorm 50 mcg"],
      },
      created_at: daysAgo(30),
    },
    {
      id: DEMO_EVENT_IDS.ankleSprain,
      user_id: DEMO_USER_ID,
      title: "Left Ankle Ligament Sprain",
      specialty: "Orthopedics",
      status: "resolved",
      revisit_in_days: null,
      primary_doctor_name: "Dr. Meera Krishnan",
      primary_clinic_location: "HSR Sports Ortho Clinic",
      symptom_onset_date: daysAgo(40),
      symptom_onset_label: "40 days ago",
      prior_self_medication: null,
      next_review_date: null,
      last_visit_at: daysAgo(25),
      handoff_summary: {
        doctor_handoff_bullets: ankleGraph.doctor_handoff_bullets,
        patient_plain_summary: ankleGraph.patient_plain_summary,
        recovery_timeline: ankleGraph.recovery_timeline,
        red_flags: ankleGraph.red_flags,
        active_medications: ["Topical Diclofenac Gel + Ice Compression"],
      },
      created_at: daysAgo(40),
    },
  ];

  const episodes: ClinicalEpisode[] = [
    {
      id: DEMO_EPISODE_IDS.eyeVisit,
      event_id: DEMO_EVENT_IDS.eyeInfection,
      user_id: DEMO_USER_ID,
      visit_date: now,
      visit_type: "first_visit",
      doctor_name: "Dr. Priya Nair",
      clinic_location: "Indiranagar Eye Clinic, Bengaluru",
      capture_mode: "live_consented",
      audio_storage_path: null,
      encrypted_transcript: null,
      reasoning_graph: eyeGraph,
      created_at: now,
    },
    {
      id: DEMO_EPISODE_IDS.thyroidVisit,
      event_id: DEMO_EVENT_IDS.thyroid,
      user_id: DEMO_USER_ID,
      visit_date: daysAgo(2),
      visit_type: "first_visit",
      doctor_name: "Dr. Arvind Kulkarni",
      clinic_location: "Koramangala Endocrine Care",
      capture_mode: "post_visit_debrief",
      audio_storage_path: null,
      encrypted_transcript: null,
      reasoning_graph: thyroidGraph,
      created_at: daysAgo(2),
    },
    {
      id: DEMO_EPISODE_IDS.ankleVisit,
      event_id: DEMO_EVENT_IDS.ankleSprain,
      user_id: DEMO_USER_ID,
      visit_date: daysAgo(25),
      visit_type: "first_visit",
      doctor_name: "Dr. Meera Krishnan",
      clinic_location: "HSR Sports Ortho Clinic",
      capture_mode: "post_visit_debrief",
      audio_storage_path: null,
      encrypted_transcript: null,
      reasoning_graph: ankleGraph,
      created_at: daysAgo(25),
    },
  ];

  const documents: EventDocument[] = [
    {
      id: "11111111-1111-4111-8111-111111111113",
      event_id: DEMO_EVENT_IDS.eyeInfection,
      episode_id: DEMO_EPISODE_IDS.eyeVisit,
      user_id: DEMO_USER_ID,
      doc_type: "prescription",
      storage_path: "demo/prescription-right-eye-infection.jpg",
      doctor_name: "Dr. Priya Nair",
      clinic_location: "Indiranagar Eye Clinic, Bengaluru",
      captured_at: now,
      extracted_data: {
        doc_type: "prescription",
        document_date: daysFromToday(0),
        doctor_or_lab_name: "Dr. Priya Nair",
        clinic_location: "Indiranagar Eye Clinic, Bengaluru",
        source_mime_type: "image/jpeg",
        summary: "Right-eye bacterial conjunctivitis; antibiotic and lubricating drops prescribed.",
        medications: [
          { name: "Vigamox 0.5% Eye Drops", dosage: "0.5%", frequency: "1 drop four times a day", duration: "5 days", status: "taking_now" },
          { name: "Refresh Tears SOS", dosage: " lubrication", frequency: "as needed", duration: "ongoing", status: "taking_now" },
        ],
        lab_findings: [],
        raw_extracted_text: "Dr. Priya Nair, Indiranagar Eye Clinic. Vigamox 0.5% Eye Drops — 1 drop QID x 5 days. Refresh Tears SOS — SOS. Review after 5 days.",
        next_review_in_days: 5,
        next_review_date_iso: daysFromToday(5),
        event_status_hint: "meds_ongoing",
        medication_status_updates: [],
      },
    },
    {
      id: "22222222-2222-4222-8222-222222222223",
      event_id: DEMO_EVENT_IDS.thyroid,
      episode_id: DEMO_EPISODE_IDS.thyroidVisit,
      user_id: DEMO_USER_ID,
      doc_type: "lab_report",
      storage_path: "demo/lab-report-thyroid-panel.jpg",
      doctor_name: "Koramangala Endocrine Care Lab",
      clinic_location: "Koramangala Endocrine Care",
      captured_at: daysAgo(2),
      extracted_data: {
        doc_type: "lab_report",
        document_date: daysAgo(2),
        doctor_or_lab_name: "Koramangala Endocrine Care Lab",
        clinic_location: "Koramangala Endocrine Care",
        source_mime_type: "image/jpeg",
        summary: "TSH elevated with normal Free T4, consistent with subclinical hypothyroidism.",
        medications: [],
        lab_findings: [
          { test: "TSH", value: "7.8 mIU/L", reference_range: "0.4–4.2", flag: "high" },
          { test: "Free T4", value: "1.1 ng/dL", reference_range: "0.8–1.8", flag: "normal" },
        ],
        raw_extracted_text: "TSH: 7.8 mIU/L [High, ref 0.4–4.2]. Free T4: 1.1 ng/dL [Normal].",
        next_review_in_days: 14,
        next_review_date_iso: daysFromToday(14),
        event_status_hint: "revisit_scheduled",
        medication_status_updates: [],
      },
    },
  ];

  const revisions: TimelineRevision[] = [
    {
      id: "33333333-3333-4333-8333-333333333333",
      event_id: DEMO_EVENT_IDS.ankleSprain,
      user_id: DEMO_USER_ID,
      target_type: "medication",
      previous_value: "Oral Aceclofenac 100mg BD",
      new_value: "Topical Diclofenac Gel + Ice Compression",
      revision_reason: "Patient reported mild gastritis history; switched to topical NSAID to avoid gastric irritation",
      revised_by: "Dr. Meera Krishnan",
      audio_timestamp_sec: 40,
      source_episode_id: DEMO_EPISODE_IDS.ankleVisit,
      created_at: daysAgo(25),
    },
  ];

  return { profile, events, episodes, documents, revisions };
}

function refreshDynamicDates(events: HealthEvent[]) {
  return events.map((event) => event.id === DEMO_EVENT_IDS.thyroid
    ? { ...event, next_review_date: daysFromToday(14), revisit_in_days: 14, status: "revisit_scheduled" as const }
    : event);
}

let seedPromise: Promise<void> | null = null;

async function writeSeed() {
  const db = getAxonDb();
  const records = buildRecords();
  await db.transaction("rw", db.patient_profiles, db.health_events, db.clinical_episodes, db.event_documents, db.timeline_revisions, async () => {
    await Promise.all([
      db.patient_profiles.put(records.profile),
      db.health_events.bulkPut(records.events),
      db.clinical_episodes.bulkPut(records.episodes),
      db.event_documents.bulkPut(records.documents),
      db.timeline_revisions.bulkPut(records.revisions),
    ]);
  });
}

export async function ensureDemoSeeded(): Promise<void> {
  if (!LOCAL_DATA_MODE || !isOfflineCacheAvailable()) return;
  if (!seedPromise) {
    seedPromise = (async () => {
      const db = getAxonDb();
      const count = await db.health_events.count();
      if (count === 0) {
        await writeSeed();
        return;
      }
      const events = await db.health_events.toArray();
      await db.health_events.bulkPut(refreshDynamicDates(events));
    })().catch((error) => {
      seedPromise = null;
      throw error;
    });
  }
  return seedPromise;
}

export async function resetDemoData(): Promise<void> {
  if (!isOfflineCacheAvailable()) return;
  const db = getAxonDb();
  await Promise.all([
    db.patient_profiles.clear(),
    db.health_events.clear(),
    db.clinical_episodes.clear(),
    db.event_documents.clear(),
    db.timeline_revisions.clear(),
  ]);
  seedPromise = null;
  if (LOCAL_DATA_MODE) await ensureDemoSeeded();
}
