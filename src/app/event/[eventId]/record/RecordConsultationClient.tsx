"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, LoaderCircle, Mic, Pause, Play, X, FileText } from "lucide-react";
import { useState } from "react";
import { useConsultationRecorder, type CaptureMode, type Pillar } from "@/hooks/useConsultationRecorder";
import { useWakeLock } from "@/hooks/useWakeLock";
import { createClient } from "@/lib/supabase/client";
import { encryptBinaryBlob, encryptJsonPayload } from "@/lib/crypto";
import { LOCAL_DATA_MODE, DEMO_USER_ID } from "@/lib/demo-config";
import { saveClinicalEpisode } from "@/lib/data-store";
import type { ClinicalEpisode } from "@/types/clinical";
import KeyNotSetNotice from "@/components/KeyNotSetNotice";
import OrganicSquircleCard from "@/components/ui/OrganicSquircleCard";
import MedicalIllustration3D from "@/components/ui/MedicalIllustration3D";
import type { VisitType } from "@/types/clinical";

const pillars: { key: Pillar; label: string }[] = [
  { key: "working_diagnosis", label: "Diagnosis" },
  { key: "differentials", label: "What Else" },
  { key: "med_rationale", label: "Why Meds" },
  { key: "recovery_timeline", label: "Timeline" },
  { key: "red_flags", label: "Red Flags" },
];

export default function RecordConsultationClient({
  eventId,
  eventTitle,
  specialty,
  initialDoctorName,
  initialClinicLocation,
}: {
  eventId: string;
  eventTitle: string;
  specialty: string | null;
  initialDoctorName: string | null;
  initialClinicLocation: string | null;
}) {
  const router = useRouter();
  const recorder = useConsultationRecorder();
  const [phase, setPhase] = useState<"gate" | "active" | "saving" | "complete">("gate");
  const [captureMode, setCaptureMode] = useState<CaptureMode>("live_consented");
  const [doctorName, setDoctorName] = useState(initialDoctorName ?? "");
  const [clinicLocation, setClinicLocation] = useState(initialClinicLocation ?? "");
  const [visitType, setVisitType] = useState<VisitType>("first_visit");
  const [quickNoteOpen, setQuickNoteOpen] = useState(false);
  const [quickNote, setQuickNote] = useState("");
  const active = phase === "active";
  const wake = useWakeLock(active);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [keyNotSet, setKeyNotSet] = useState(false);
  const [aiProcessingMessage, setAiProcessingMessage] = useState<string | null>(null);

  const minutes = Math.floor(recorder.elapsedSeconds / 60).toString().padStart(2, "0");
  const seconds = (recorder.elapsedSeconds % 60).toString().padStart(2, "0");

  async function begin(mode: CaptureMode) {
    setCaptureMode(mode);
    setPhase("active");
    await recorder.startRecording(mode);
  }

  async function finishVisit() {
    setPhase("saving");
    setSaveError(null);
    try {
      const finalized = await recorder.stopAndFinalize();

      if (LOCAL_DATA_MODE) {
        const now = new Date().toISOString();
        const episode: ClinicalEpisode = {
          id: crypto.randomUUID(),
          event_id: eventId,
          user_id: DEMO_USER_ID,
          visit_date: now,
          visit_type: visitType,
          doctor_name: doctorName.trim() || null,
          clinic_location: clinicLocation.trim() || null,
          capture_mode: captureMode,
          audio_storage_path: null,
          encrypted_transcript: null,
          reasoning_graph: {
            doctor_name: doctorName.trim() || null,
            clinic_location: clinicLocation.trim() || null,
            symptom_timeline: finalized.segments.map((segment) => segment.text).join(" "),
            transcript_segments: finalized.segments,
            working_diagnosis: {
              claim: "Not recorded in previous visits or uploaded reports.",
              certainty: "provisional",
              evidence_ref: { type: "audio", start_sec: null, end_sec: null, quote: "" },
            },
            differentials_ruled_out: [],
            medications: [],
            investigations_ordered: [],
            recovery_timeline: "",
            red_flags: [],
            patient_plain_summary: {
              overview: "Re-analyze this consultation to build a plain-language summary.",
              jargon_decoded: [],
              medication_guide: [],
              when_to_return: "",
            },
            doctor_handoff_bullets: [],
          },
          created_at: now,
        };
        await saveClinicalEpisode(episode, { doctor_handoff_bullets: [] });
        setPhase("complete");
        return;
      }

      const supabase = createClient();
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) throw new Error("Your session expired. Please sign in again.");

      const [encryptedTranscript, encryptedAudio] = await Promise.all([
        encryptJsonPayload(finalized.segments, userData.user.id),
        encryptBinaryBlob(finalized.audio, userData.user.id),
      ]);

      const objectPath = `${userData.user.id}/${eventId}/${crypto.randomUUID()}.enc`;
      const { error: uploadError } = await supabase.storage
        .from("clinical-vault")
        .upload(objectPath, encryptedAudio, { contentType: "application/octet-stream", upsert: false });
      if (uploadError) throw new Error("The encrypted audio could not be uploaded.");

      const { data: episode, error: insertError } = await supabase.from("clinical_episodes").insert({
        event_id: eventId,
        user_id: userData.user.id,
        capture_mode: captureMode,
        visit_type: visitType,
        doctor_name: doctorName.trim() || null,
        clinic_location: clinicLocation.trim() || null,
        audio_storage_path: objectPath,
        encrypted_transcript: encryptedTranscript,
        reasoning_graph: {},
      }).select("id").single();
      if (insertError) throw new Error("The consultation could not be saved.");

      try {
        const synthesisResponse = await fetch("/api/synthesize-episode", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ eventId, episodeId: episode.id, segments: finalized.segments }),
        });
        const synthesisResult = await synthesisResponse.json() as { keyNotSet?: boolean; error?: string };
        if (synthesisResult.keyNotSet) setKeyNotSet(true);
        else if (!synthesisResponse.ok) setAiProcessingMessage(synthesisResult.error ?? "AI synthesis could not complete.");
      } catch {
        setAiProcessingMessage("The consultation was saved, but AI synthesis could not be reached.");
      }

      const { error: updateError } = await supabase
        .from("health_events")
        .update({ last_visit_at: new Date().toISOString() })
        .eq("id", eventId);
      if (updateError) throw new Error("The event timestamp could not be updated.");

      setPhase("complete");
    } catch (finishError) {
      setSaveError(finishError instanceof Error ? finishError.message : "The consultation could not be saved.");
      setPhase("active");
    }
  }

  async function saveQuickNote() {
    const text = quickNote.trim();
    if (!text) {
      setSaveError("Enter or dictate a consultation note first.");
      return;
    }

    setPhase("saving");
    setSaveError(null);
    setKeyNotSet(false);
    setAiProcessingMessage(null);
    const now = new Date().toISOString();
    const segments = [{ start_sec: 0, end_sec: 0, text }];
    const reasoningGraph = {
      doctor_name: doctorName.trim() || null,
      clinic_location: clinicLocation.trim() || null,
      symptom_timeline: text,
      transcript_segments: segments,
      working_diagnosis: {
        claim: "Not recorded in previous visits or uploaded reports.",
        certainty: "provisional",
        evidence_ref: { type: "audio", start_sec: null, end_sec: null, quote: "" },
      },
      differentials_ruled_out: [],
      medications: [],
      investigations_ordered: [],
      recovery_timeline: "",
      red_flags: [],
      patient_plain_summary: {
        overview: "Re-analyze this consultation to build a plain-language summary.",
        jargon_decoded: [],
        medication_guide: [],
        when_to_return: "",
      },
      doctor_handoff_bullets: [],
    };

    try {
      if (LOCAL_DATA_MODE) {
        const episode: ClinicalEpisode = {
          id: crypto.randomUUID(),
          event_id: eventId,
          user_id: DEMO_USER_ID,
          visit_date: now,
          visit_type: visitType,
          doctor_name: doctorName.trim() || null,
          clinic_location: clinicLocation.trim() || null,
          capture_mode: "post_visit_debrief",
          audio_storage_path: null,
          encrypted_transcript: null,
          reasoning_graph: reasoningGraph,
          created_at: now,
        };
        await saveClinicalEpisode(episode, { doctor_handoff_bullets: [] });
      } else {
        const supabase = createClient();
        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (userError || !userData.user) throw new Error("Your session expired. Please sign in again.");
        const encryptedTranscript = await encryptJsonPayload(segments, userData.user.id);
        const { data: episode, error: insertError } = await supabase.from("clinical_episodes").insert({
          event_id: eventId,
          user_id: userData.user.id,
          capture_mode: "post_visit_debrief",
          visit_type: visitType,
          doctor_name: doctorName.trim() || null,
          clinic_location: clinicLocation.trim() || null,
          audio_storage_path: null,
          encrypted_transcript: encryptedTranscript,
          reasoning_graph: reasoningGraph,
        }).select("id").single();
        if (insertError) throw new Error("The consultation note could not be saved.");

        try {
          const synthesisResponse = await fetch("/api/synthesize-episode", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ eventId, episodeId: episode.id, segments }),
          });
          const synthesisResult = await synthesisResponse.json() as { keyNotSet?: boolean; error?: string };
          if (synthesisResult.keyNotSet) setKeyNotSet(true);
          else if (!synthesisResponse.ok) setAiProcessingMessage(synthesisResult.error ?? "AI synthesis could not complete.");
        } catch {
          setAiProcessingMessage("The consultation note was saved, but AI synthesis could not be reached.");
        }
      }
      setPhase("complete");
    } catch (noteError) {
      setSaveError(noteError instanceof Error ? noteError.message : "The consultation note could not be saved.");
      setPhase("gate");
    }
  }

  if (phase === "gate") {
    return (
      <main className="min-h-dvh w-full bg-[#EEF5FC] pb-8 text-[#0F172A]">
        <header className="relative overflow-hidden rounded-b-[32px] bg-gradient-to-b from-[#6CA4DE] to-[#84B5E6] px-5 pb-7 pt-5 text-white">
          <MedicalIllustration3D variant="doctor-handoff" className="pointer-events-none absolute -right-7 top-4 h-32 w-36 opacity-20" />
          <Link href={`/event/${eventId}`} className="relative z-10 grid h-10 w-10 place-items-center rounded-full bg-white/20 text-white backdrop-blur-md" aria-label="Back">
            <ArrowLeft size={19} />
          </Link>
          <div className="relative z-10 mt-4">
            <h1 className="truncate text-[24px] font-medium leading-[1.08] tracking-[-0.03em]">{eventTitle}</h1>
            <p className="mt-1 text-sm text-white/85">{specialty || "Consultation"} &amp; visit notes</p>
          </div>
        </header>

        <div className="px-5 pt-6">
          <OrganicSquircleCard className="border border-white p-5">
            <span className="rounded-full bg-[#EEF5FC] px-2.5 py-1 text-[11px] font-semibold text-[#397BB8]">
              Transparent Patient Note-Taker
            </span>
            <h2 className="mt-5 text-[24px] font-semibold leading-[1.08] tracking-[-0.03em]">Ask for permission first</h2>
            <blockquote className="mt-4 rounded-2xl bg-[#F2F7FC] p-4 text-[15px] font-semibold leading-6">
              “Doctor, can I record your instructions so I don&apos;t miss anything?”
            </blockquote>
            <p className="mt-4 text-sm leading-6 text-[#475569]">
              Your phone stays on the desk. Audio is encrypted and only used to remember your treatment plan.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-[#475569]">
                Doctor&apos;s Name
                <input value={doctorName} onChange={(event) => setDoctorName(event.target.value)} placeholder="Doctor for this visit" className="mt-1.5 h-11 w-full rounded-xl border border-[#D7E4F1] bg-[#F8FBFE] px-3 text-xs font-normal text-[#0F172A] outline-none focus:border-[#6CA4DE]" />
              </label>
              <label className="text-xs font-semibold text-[#475569]">
                Clinic / Location
                <input value={clinicLocation} onChange={(event) => setClinicLocation(event.target.value)} placeholder="Clinic or hospital" className="mt-1.5 h-11 w-full rounded-xl border border-[#D7E4F1] bg-[#F8FBFE] px-3 text-xs font-normal text-[#0F172A] outline-none focus:border-[#6CA4DE]" />
              </label>
            </div>
            <fieldset className="mt-4">
              <legend className="mb-2 text-xs font-semibold text-[#475569]">Visit Type</legend>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#EEF5FC] p-1">
                {([
                  ["first_visit", "First Visit"],
                  ["follow_up", "Follow-Up"],
                  ["second_opinion", "Second Opinion"],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={visitType === value}
                    onClick={() => setVisitType(value)}
                    className={`min-h-10 rounded-lg px-1 text-[10px] font-semibold ${visitType === value ? "bg-white text-[#397BB8] shadow-sm" : "text-[#64748B]"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="mt-4">
              <button
                type="button"
                onClick={() => setQuickNoteOpen((open) => !open)}
                aria-expanded={quickNoteOpen}
                className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[#D7E4F1] bg-[#F8FBFE] px-3 text-left text-xs font-semibold text-[#397BB8]"
              >
                <span className="flex items-center gap-2"><FileText size={15} /> Quick Dictation / Wispr Flow Text Note</span>
                <span>{quickNoteOpen ? "−" : "+"}</span>
              </button>
              {quickNoteOpen && (
                <div className="mt-3 space-y-3">
                  <textarea
                    value={quickNote}
                    onChange={(event) => setQuickNote(event.target.value)}
                    placeholder="Type or dictate the doctor's explanation, diagnosis, medicines, and follow-up plan."
                    rows={5}
                    className="w-full resize-y rounded-xl border border-[#D7E4F1] bg-white p-3 text-sm leading-6 outline-none focus:border-[#6CA4DE]"
                  />
                  <button
                    type="button"
                    onClick={() => void saveQuickNote()}
                    disabled={!quickNote.trim()}
                    className="h-11 w-full rounded-xl bg-[#E2F87B] text-sm font-semibold text-[#0F172A] disabled:opacity-50"
                  >
                    Save Text Note Without Recording
                  </button>
                </div>
              )}
              {saveError && <p className="mt-2 text-xs text-[#991B1B]" role="alert">{saveError}</p>}
            </div>
          </OrganicSquircleCard>

          <div className="mt-5 space-y-3">
          <button onClick={() => void begin("live_consented")} className="h-[52px] w-full rounded-2xl bg-[#E2F87B] text-[15px] font-semibold text-[#0F172A] shadow-sm active:scale-[0.99]">
            Doctor Agreed — Start Live Recording
          </button>
          <button onClick={() => void begin("post_visit_debrief")} className="h-[48px] w-full rounded-2xl border border-white bg-white text-[14px] font-semibold text-[#475569] shadow-sm active:scale-[0.99]">
            Doctor Declined — 60s Post-Visit Debrief
          </button>
          </div>
        </div>
      </main>
    );
  }

  if (phase === "saving") {
    return (
      <main className="grid min-h-dvh w-full place-items-center bg-[#EEF5FC] px-6 text-center">
        <div>
          <LoaderCircle className="mx-auto animate-spin text-[#4A89CC]" size={36} />
          <h1 className="mt-4 text-xl font-bold">Encrypting & Saving</h1>
          <p className="mt-2 text-sm text-[#475569]">Keeping this consultation private and secure.</p>
        </div>
      </main>
    );
  }

  if (phase === "complete") {
    return (
      <main className="min-h-dvh w-full bg-[#EEF5FC] px-5 pt-10 text-[#0F172A]">
        <div className="rounded-[28px] border border-white bg-white p-6 text-center shadow-[0_12px_32px_rgba(15,23,42,0.06)]">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#E2F87B]/60 text-[#526B13]">
            <Check size={28} strokeWidth={3} />
          </div>
          <h1 className="mt-4 text-xl font-bold">Consultation Saved &amp; Encrypted</h1>
          <p className="mt-2 text-sm text-[#475569]">Your conversation is now attached to this health event.</p>
        </div>
        {(keyNotSet || recorder.keyNotice) && <div className="mt-4"><KeyNotSetNotice /></div>}
        {aiProcessingMessage && <p className="mt-4 rounded-2xl border border-[#F6D782] bg-[#FFFBEB] p-3 text-xs leading-5 text-[#92400E]" role="status">{aiProcessingMessage}</p>}
        <div className="mt-5 space-y-3">
          <button onClick={() => router.push(`/event/${eventId}?upload=true`)} className="h-[52px] w-full rounded-2xl bg-[#E2F87B] text-[15px] font-semibold text-[#0F172A]">
            Snap Prescription or Report Now
          </button>
          <button onClick={() => router.push(`/event/${eventId}`)} className="h-[48px] w-full rounded-2xl border border-white bg-white text-[15px] font-semibold shadow-sm">
            Go to Health Event
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="relative flex min-h-dvh w-full flex-col bg-[#EEF5FC] pb-32 text-[#0F172A] lg:pb-8">
      <header className="relative flex items-center justify-between overflow-hidden px-5 pb-3 pt-5 lg:px-10 lg:pt-8">
        <MedicalIllustration3D variant="doctor-handoff" className="pointer-events-none absolute right-0 top-0 h-20 w-24 opacity-10" />
        <Link href={`/event/${eventId}`} className="grid h-10 w-10 place-items-center rounded-full bg-white text-[#4A89CC] shadow-sm" aria-label="Back">
          <ArrowLeft size={20} />
        </Link>
        <div className="flex items-center gap-2">
          <span className="flex h-8 items-center gap-1.5 rounded-full bg-[#FFF1F2] px-2.5 text-[10px] font-semibold text-[#9F1239]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#F43F5E]" />
            Patient Memory Note-Taker
          </span>
          <span className="flex h-8 items-center rounded-full border border-white bg-white px-2 text-[10px] font-semibold text-[#397BB8]">
            {wake.isWakeLockActive ? "Screen Awake" : "Active"}
          </span>
          <span className="rounded-full border border-white bg-white px-2 py-1 text-[11px] font-semibold tabular-nums">{minutes}:{seconds}</span>
        </div>
      </header>

      {captureMode === "post_visit_debrief" && (
        <p className="mx-5 mt-1 rounded-2xl border border-white bg-white p-3 text-xs leading-5 text-[#475569] shadow-sm lg:mx-10">
          Summarize what the doctor diagnosed, prescribed, and warned you to watch for.
        </p>
      )}
      {recorder.keyNotice && <div className="mx-5 mt-3 lg:mx-10"><KeyNotSetNotice /></div>}

      <div className="grid flex-1 grid-cols-1 items-start gap-4 px-5 pt-4 lg:grid-cols-12 lg:gap-6 lg:px-10">
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-7">
          <section className="flex h-24 shrink-0 flex-col rounded-[26px] border border-white bg-white p-3 shadow-[0_8px_24px_rgba(108,164,222,0.12)]" aria-live="polite">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[11px] font-bold text-[#475569]">Live Speech (Auto-updating)</h2>
              <div className="flex h-5 w-24 items-center gap-[3px]" aria-label={`Voice activity ${recorder.audioLevel}%`}>
                {Array.from({ length: 16 }).map((_, index) => (
                  <span key={index} className={`w-full rounded-full ${recorder.audioLevel >= ((index + 1) / 16) * 100 ? "bg-[#F43F5E]" : "bg-[#D7E4F1]"}`} style={{ height: `${6 + (index % 4) * 3}px` }} />
                ))}
              </div>
            </div>
            <p className="mt-2 line-clamp-2 flex-1 overflow-hidden text-base font-medium text-[#0F172A] transition-colors">{recorder.liveSubtitleText}</p>
          </section>

          <section className="flex min-h-[260px] flex-1 flex-col overflow-y-auto rounded-[26px] border border-white bg-white p-4 shadow-[0_8px_24px_rgba(108,164,222,0.12)] lg:min-h-[55vh]" aria-live="polite">
            <div className="mb-3 flex shrink-0 items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-[#0F172A]">Processed Consultation Transcript</h2>
              {recorder.isProcessingChunk && <span className="rounded-full bg-[#EEF5FC] px-2 py-1 text-[10px] font-semibold text-[#64748B]">Syncing...</span>}
            </div>
            {recorder.confirmedSegments.length === 0 ? (
              <p className="text-sm text-[#94A3B8]">Verified transcript segments will appear here.</p>
            ) : (
              <div className="space-y-3">
                {recorder.confirmedSegments.map((segment, index) => (
                  <p key={`${segment.start_sec}-${index}`} className="text-[14px] leading-6 text-[#0F172A]">
                    <span className="mr-2 font-semibold text-[#397BB8]">[{Math.floor(segment.start_sec / 60).toString().padStart(2, "0")}:{Math.floor(segment.start_sec % 60).toString().padStart(2, "0")}]</span>
                    {segment.text}
                  </p>
                ))}
              </div>
            )}
          </section>
          {(recorder.error || saveError) && (
            <p className="rounded-2xl border border-[#FECACA] bg-white p-3 text-xs text-[#991B1B] shadow-sm" role="alert">{saveError ?? recorder.error}</p>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-4 lg:col-span-5 lg:rounded-[26px] lg:border lg:border-[#DCE8F5] lg:bg-white lg:p-5 lg:shadow-sm">
          <section className="rounded-[26px] border border-white bg-white p-4 shadow-[0_8px_24px_rgba(108,164,222,0.12)] lg:border-0 lg:p-0 lg:shadow-none">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A]">Clinical completeness</h2>
                <p className="mt-1 text-xs leading-5 text-[#64748B]">Quiet reminders help capture the key parts of the visit.</p>
              </div>
              <span className="rounded-full bg-[#EEF5FC] px-2.5 py-1 text-[10px] font-semibold text-[#397BB8]">{Object.values(recorder.pillars).filter(Boolean).length} / 5</span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
              {pillars.map((pillar) => (
                <span key={pillar.key} className={`flex min-h-9 items-center gap-1.5 rounded-xl border px-2.5 py-2 text-[10px] font-semibold ${recorder.pillars[pillar.key] ? "border-[#86EFAC] bg-[#DCFCE7] text-[#166534]" : "border-[#D7E4F1] bg-[#F8FBFE] text-[#64748B]"}`}>
                  {recorder.pillars[pillar.key] && <Check size={12} />}
                  {pillar.label}
                </span>
              ))}
            </div>
          </section>
          {recorder.activeNudge && (
            <div className="relative rounded-2xl border border-[#F6D782] bg-[#FEF3C7] p-3 pr-11 text-sm font-semibold text-[#92400E]">
              {recorder.activeNudge.question}
              <button onClick={() => recorder.dismissNudge(recorder.activeNudge!.pillar)} className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full" aria-label="Dismiss tip">
                <X size={16} />
              </button>
            </div>
          )}

          <div className="fixed bottom-0 left-1/2 z-20 flex w-full max-w-md -translate-x-1/2 items-center justify-between border-t border-white bg-white/95 px-5 py-4 backdrop-blur-xl lg:static lg:mt-auto lg:w-full lg:max-w-none lg:translate-x-0 lg:rounded-2xl lg:border lg:border-[#DCE8F5] lg:px-3 lg:shadow-sm">
            <button onClick={() => recorder.isPaused ? recorder.resumeRecording() : recorder.pauseRecording()} className="flex h-12 min-w-20 items-center justify-center gap-1 rounded-xl border border-[#D7E4F1] bg-white px-3 text-xs font-semibold text-[#475569]">
              {recorder.isPaused ? <Play size={16} /> : <Pause size={16} />}
              {recorder.isPaused ? "Resume" : "Pause"}
            </button>
            <button className="grid h-[72px] w-[72px] place-items-center rounded-full border-[6px] border-[#FFE4E6] bg-[#F43F5E] text-white shadow-lg" aria-label="Recording active">
              <Mic className="animate-pulse" size={28} />
            </button>
            <button onClick={() => void finishVisit()} disabled={recorder.isProcessingChunk} className="h-12 min-w-20 rounded-xl bg-[#E2F87B] px-3 text-xs font-semibold text-[#0F172A] disabled:opacity-60">
              Finish Visit
            </button>
          </div>
        </div>
      </div>
      <span className="sr-only">{wake.isWakeLockActive ? "Screen Awake" : "Screen wake lock unavailable"}</span>
    </main>
  );
}
