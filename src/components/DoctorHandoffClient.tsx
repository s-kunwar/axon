"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Clock3,
  Mic,
  Send,
  ShieldCheck,
  Square,
  Stethoscope,
  TriangleAlert,
  X,
} from "lucide-react";
import RevisionItemCard, { type RevisionItem } from "@/components/RevisionItemCard";
import KeyNotSetNotice from "@/components/KeyNotSetNotice";
import MedicalIllustration3D from "@/components/ui/MedicalIllustration3D";
import { asGraph, loadClinicSnapshot, mirrorHandoffOffline, saveRevision, type ClinicSnapshot } from "@/lib/data-store";
import { formatEventStatus, formatReviewCountdown } from "@/lib/schemas";

type Intent = "QUESTION" | "REVISION" | "BOTH";

interface RevisionPayload {
  target_type: "diagnosis" | "medication";
  previous_value: string;
  new_value: string;
  revision_reason: string;
  revised_by: string;
}

interface ChatMessage {
  id: string;
  role: "doctor" | "assistant";
  text: string;
  intent?: Intent;
  citations?: string[];
  revision?: RevisionPayload;
  saved?: boolean;
}

interface RecognitionResultLike {
  0: { transcript: string };
}

interface RecognitionEventLike {
  results: ArrayLike<RecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: RecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

const NOT_RECORDED = "Not recorded in previous visits or uploaded reports.";

function citationLabel(ref: { type: string; start_sec: number | null; doc_id: string | null }, visitLabel: string): string {
  if (ref.type === "prescription") return "[Prescription]";
  if (ref.type === "lab_report" || ref.type === "lab report") return "[Lab Report]";
  if (ref.type === "revision") return "[Revision]";
  if (typeof ref.start_sec === "number") {
    const minutes = Math.floor(ref.start_sec / 60).toString().padStart(2, "0");
    const seconds = Math.floor(ref.start_sec % 60).toString().padStart(2, "0");
    return `[${visitLabel} • ${minutes}:${seconds}]`;
  }
  return `[${visitLabel}]`;
}

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const scope = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

function medicationPill(status: string): { label: string; className: string } {
  if (status === "taking_now") return { label: "Taking Now", className: "bg-[#D1FAE5] text-[#047857]" };
  if (status === "replaced_by_doctor") return { label: "Replaced", className: "bg-[#FEF3C7] text-[#92400E]" };
  return { label: "Stopped", className: "bg-[#FEE2E2] text-[#991B1B]" };
}

function buildOfflineHandoffSummary(snapshot: ClinicSnapshot, eventId: string): Record<string, unknown> {
  const foundEvent = snapshot.events.find((item) => item.id === eventId) ?? null;
  const graphs = snapshot.episodes
    .filter((item) => item.event_id === eventId)
    .map((episode, index) => ({
      label: `Visit ${index + 1}`,
      graph: asGraph(episode.reasoning_graph),
    }));
  return {
    title: foundEvent?.title ?? null,
    status: foundEvent?.status ?? null,
    safety_strip: {
      age: snapshot.profile?.age ?? null,
      biological_sex: snapshot.profile?.biological_sex ?? null,
      drug_allergies: snapshot.profile?.drug_allergies ?? [],
      symptom_onset_label: foundEvent?.symptom_onset_label ?? null,
      prior_self_medication: foundEvent?.prior_self_medication ?? null,
    },
    handoff_bullets: graphs.flatMap(({ label, graph }) =>
      graph.doctor_handoff_bullets.map((bullet) => ({
        text: bullet.bullet,
        source: citationLabel(bullet.evidence_ref, label),
      })),
    ).slice(0, 6),
    medications: graphs.flatMap(({ label, graph }) =>
      graph.medications.map((medication) => ({
        name: [medication.drug_generic, medication.brand_name].filter(Boolean).join(" "),
        status: medication.status,
        rationale: medication.rationale,
        source: citationLabel(medication.evidence_ref, label),
      })),
    ),
    revision_count: snapshot.revisions.filter((item) => item.event_id === eventId).length,
  };
}

export default function DoctorHandoffClient({ eventId }: { eventId: string }) {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<ClinicSnapshot | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [exitOpen, setExitOpen] = useState(false);
  const [queryText, setQueryText] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keyNotSet, setKeyNotSet] = useState(false);
  const [recording, setRecording] = useState(false);
  const [speechSupported] = useState(() => Boolean(getSpeechRecognitionConstructor()));
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const mirrorOffline = useCallback(async (result: ClinicSnapshot) => {
    await mirrorHandoffOffline(eventId, buildOfflineHandoffSummary(result, eventId), result.profile);
  }, [eventId]);

  const reload = async () => {
    try {
      const result = await loadClinicSnapshot();
      setSnapshot(result);
      setLoadError(null);
      await mirrorOffline(result);
    } catch (loadFailure) {
      setLoadError(loadFailure instanceof Error ? loadFailure.message : "This handoff could not be loaded.");
    }
  };

  useEffect(() => {
    let active = true;
    loadClinicSnapshot().then((result) => {
      if (!active) return;
      setSnapshot(result);
      setLoadError(null);
      void mirrorOffline(result);
    }).catch((loadFailure: unknown) => {
      if (active) setLoadError(loadFailure instanceof Error ? loadFailure.message : "This handoff could not be loaded.");
    });
    return () => {
      active = false;
      if (mediaRecorderRef.current?.state === "recording") mediaRecorderRef.current.stop();
      recognitionRef.current?.stop();
    };
  }, [eventId, mirrorOffline]);

  const event = snapshot?.events.find((item) => item.id === eventId) ?? null;
  const profile = snapshot?.profile ?? null;
  const episodes = useMemo(
    () => (snapshot?.episodes ?? []).filter((item) => item.event_id === eventId),
    [snapshot, eventId],
  );
  const documents = useMemo(
    () => (snapshot?.documents ?? []).filter((item) => item.event_id === eventId),
    [snapshot, eventId],
  );
  const revisions = useMemo(
    () => (snapshot?.revisions ?? []).filter((item) => item.event_id === eventId),
    [snapshot, eventId],
  );

  const graphs = useMemo(() => episodes.map((episode, index) => ({
    label: `Visit ${index + 1}`,
    episode,
    graph: asGraph(episode.reasoning_graph),
  })), [episodes]);

  const handoffBullets = useMemo(() => graphs.flatMap(({ label, graph }) =>
    graph.doctor_handoff_bullets.map((bullet) => ({
      text: bullet.bullet,
      source: citationLabel(bullet.evidence_ref, label),
    })),
  ).slice(0, 6), [graphs]);

  const medications = useMemo(() => graphs.flatMap(({ label, graph }) =>
    graph.medications.map((medication) => ({
      name: [medication.drug_generic, medication.brand_name].filter(Boolean).join(" "),
      dosage: medication.dosage,
      rationale: medication.rationale,
      status: medication.status,
      source: citationLabel(medication.evidence_ref, label),
    })),
  ), [graphs]);

  const reviewCountdown = event ? formatReviewCountdown(event.next_review_date, event.revisit_in_days) : null;
  const statusPresentation = event ? formatEventStatus(event.status) : null;

  function buildEventContext(): Record<string, unknown> {
    return {
      event: event ? {
        title: event.title,
        specialty: event.specialty,
        status: event.status,
        primary_doctor_name: event.primary_doctor_name,
        primary_clinic_location: event.primary_clinic_location,
        symptom_onset_label: event.symptom_onset_label,
        prior_self_medication: event.prior_self_medication,
        next_review_date: event.next_review_date,
      } : {},
      patient_profile: profile ? {
        age: profile.age,
        biological_sex: profile.biological_sex,
        drug_allergies: profile.drug_allergies,
        chronic_conditions: profile.chronic_conditions,
      } : {},
      visits: graphs.map(({ label, episode, graph }) => ({
        source_ref: label,
        visit_date: episode.visit_date,
        doctor_name: episode.doctor_name ?? graph.doctor_name,
        clinic_location: episode.clinic_location ?? graph.clinic_location,
        working_diagnosis: graph.working_diagnosis,
        differentials_ruled_out: graph.differentials_ruled_out,
        medications: graph.medications,
        red_flags: graph.red_flags,
        patient_plain_summary: graph.patient_plain_summary,
        recovery_timeline: graph.recovery_timeline,
        transcript: graph.transcript_segments
          .map((segment) => `${citationLabel({ type: "audio", start_sec: segment.start_sec, doc_id: null }, label)} ${segment.text}`)
          .join("\n"),
        handoff_bullets: graph.doctor_handoff_bullets
          .map((bullet) => `${bullet.bullet} ${citationLabel(bullet.evidence_ref, label)}`)
          .join("\n"),
      })),
      documents: documents.map((document) => ({
        source_ref: document.doc_type === "prescription"
          ? "Prescription"
          : document.doc_type === "lab_report"
            ? "Lab Report"
            : document.doc_type.replaceAll("_", " "),
        doctor_name: document.doctor_name,
        clinic_location: document.clinic_location,
        extracted_data: document.extracted_data,
      })),
      revisions: revisions.map((revision) => ({
        source_ref: `Revision • ${revision.revised_by}`,
        target_type: revision.target_type,
        previous_value: revision.previous_value,
        new_value: revision.new_value,
        revision_reason: revision.revision_reason,
        revised_by: revision.revised_by,
      })),
    };
  }

  async function sendQuery(text: string) {
    const cleanText = text.trim();
    if (!cleanText || busy) return;
    setBusy(true);
    setError(null);
    const doctorMessage: ChatMessage = { id: crypto.randomUUID(), role: "doctor", text: cleanText };
    setMessages((current) => [...current, doctorMessage]);

    try {
      const response = await fetch("/api/doctor-voice-assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId,
          queryText: cleanText,
          eventContext: buildEventContext(),
        }),
      });
      const payload = await response.json() as {
        keyNotSet?: boolean;
        error?: string;
        intent?: Intent;
        answer?: string;
        citations?: string[];
        revision?: RevisionPayload | null;
      };
      if (payload.keyNotSet) {
        setKeyNotSet(true);
        setQueryText("");
        return;
      }
      if (!response.ok) throw new Error(payload.error ?? "Doctor assist is unavailable.");

      const revision = payload.revision ?? null;
      let saved = false;
      if (revision) {
        await saveRevision({
          eventId,
          target_type: revision.target_type,
          previous_value: revision.previous_value,
          new_value: revision.new_value,
          revision_reason: revision.revision_reason,
          revised_by: "Doctor 2",
          source_episode_id: episodes[0]?.id ?? null,
        });
        saved = true;
        await reload();
      }

      setMessages((current) => [...current, {
        id: crypto.randomUUID(),
        role: "assistant",
        text: payload.answer?.trim() || NOT_RECORDED,
        intent: payload.intent ?? "QUESTION",
        citations: payload.citations ?? [],
        revision: revision ?? undefined,
        saved,
      }]);
      setQueryText("");
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "The question could not be processed.");
    } finally {
      setBusy(false);
    }
  }

  async function transcribeAndSend(blob: Blob) {
    try {
      const form = new FormData();
      form.append("audio", blob, "doctor-2-utterance.webm");
      form.append("offsetSec", "0");
      const response = await fetch("/api/transcribe", { method: "POST", body: form });
      const payload = await response.json() as { keyNotSet?: boolean; error?: string; segments?: { text: string }[] };
      if (payload.keyNotSet) {
        setKeyNotSet(true);
        return;
      }
      if (!response.ok) throw new Error(payload.error ?? "Transcription failed.");
      const transcript = (payload.segments ?? []).map((segment) => segment.text).join(" ").trim();
      if (!transcript) throw new Error("No speech was detected. Please try again or type your question.");
      setQueryText(transcript);
      await sendQuery(transcript);
    } catch (transcriptionError) {
      setError(transcriptionError instanceof Error ? transcriptionError.message : "Voice input could not be transcribed.");
    }
  }

  function startSpeechFallback() {
    const SpeechCtor = getSpeechRecognitionConstructor();
    if (!SpeechCtor) {
      setError("This browser has no microphone support. Type your question instead.");
      return;
    }
    const recognition = new SpeechCtor();
    recognition.lang = "en-IN";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (recognitionEvent) => {
      const result = recognitionEvent.results[recognitionEvent.results.length - 1];
      const transcript = result?.[0]?.transcript?.trim();
      if (transcript) {
        setQueryText(transcript);
        void sendQuery(transcript);
      }
    };
    recognition.onerror = () => setError("Voice input failed. Type your question instead.");
    recognition.onend = () => setRecording(false);
    recognitionRef.current = recognition;
    setRecording(true);
    recognition.start();
  }

  async function toggleMic() {
    if (recording) {
      if (mediaRecorderRef.current?.state === "recording") mediaRecorderRef.current.stop();
      recognitionRef.current?.stop();
      setRecording(false);
      return;
    }

    if (!speechSupported || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      startSpeechFallback();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (dataEvent) => {
        if (dataEvent.data.size > 0) chunks.push(dataEvent.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        setRecording(false);
        void transcribeAndSend(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
      };
      recorder.start();
      setRecording(true);
    } catch {
      startSpeechFallback();
    }
  }

  if (loadError) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#EEF5FC] px-6 text-center">
        <p className="text-sm text-[#991B1B]">{loadError}</p>
        <Link href="/dashboard" className="rounded-full bg-[#E2F87B] px-5 py-3 text-xs font-semibold text-[#0F172A]">
          Back to health timelines
        </Link>
      </main>
    );
  }

  return (
    <main className="flex min-h-dvh w-full flex-col bg-[#EEF5FC] text-[#0F172A]">
      <header className="relative overflow-hidden rounded-b-[32px] bg-gradient-to-b from-[#6CA4DE] to-[#84B5E6] px-5 pb-6 pt-5 text-white">
        <MedicalIllustration3D variant="doctor-handoff" className="pointer-events-none absolute -right-8 top-3 h-36 w-40 opacity-20" />
        <div className="relative z-10 flex items-center justify-between gap-2">
          <button type="button" onClick={() => setExitOpen(true)} className="grid h-10 w-10 place-items-center rounded-full bg-white/20 text-white backdrop-blur-md" aria-label="Exit doctor mode">
            <ArrowLeft size={19} />
          </button>
          <span className="flex items-center gap-1.5 rounded-full border border-white/25 bg-white/20 px-3 py-1.5 text-[10px] font-semibold backdrop-blur-md">
            <ShieldCheck size={12} /> Doctor Handoff View • Read-Only
          </span>
          <button type="button" onClick={() => setExitOpen(true)} className="hidden rounded-full bg-white px-3 py-2 text-[10px] font-bold text-[#0F172A] shadow-sm sm:inline-flex">
            Exit Doctor Mode
          </button>
        </div>
        <div className="relative z-10 mt-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/75">60-second clinical handoff</p>
          <h1 className="mt-1 truncate text-[26px] font-medium leading-tight tracking-[-0.03em]">{event?.title ?? "Loading…"}</h1>
          <p className="mt-1 text-xs text-white/85">{event?.specialty || "Clinical timeline"}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {statusPresentation && <span className={`rounded-full px-3 py-1 text-[10px] font-bold ${statusPresentation.className}`}>{statusPresentation.label}</span>}
            {reviewCountdown && <span className="rounded-full bg-[#FEF3C7] px-3 py-1 text-[10px] font-bold text-[#92400E]">{reviewCountdown}</span>}
          </div>
        </div>
      </header>

      <div className="grid flex-1 grid-cols-1 items-start gap-4 px-4 py-4 lg:grid-cols-12 lg:gap-6 lg:px-8">
        <div className="space-y-4 lg:col-span-7">
        {keyNotSet && <KeyNotSetNotice />}
        <section className="rounded-[26px] border border-white bg-white p-4 shadow-[0_8px_24px_rgba(108,164,222,0.12)]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold">Patient safety strip</h2>
            <TriangleAlert size={17} className="text-[#B45309]" />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-2xl bg-[#F8FBFE] p-3">
              <p className="text-[10px] font-semibold text-[#64748B]">Age / Sex</p>
              <p className="mt-1 font-bold">{profile?.age ?? "—"} / {profile?.biological_sex ?? "—"}</p>
            </div>
            <div className="rounded-2xl border border-[#F6D782] bg-[#FFFBEB] p-3">
              <p className="text-[10px] font-semibold text-[#92400E]">Known drug allergies</p>
              <p className="mt-1 font-bold text-[#92400E]">{profile?.drug_allergies?.length ? profile.drug_allergies.join(", ") : "None recorded"}</p>
            </div>
          </div>
          <div className="mt-2 space-y-2 rounded-2xl bg-[#F8FBFE] p-3 text-[11px] leading-5">
            <p><span className="font-semibold text-[#0F172A]">Symptom onset:</span> {event?.symptom_onset_label || "Not recorded"}</p>
            <p><span className="font-semibold text-[#0F172A]">Prior self-medication:</span> {event?.prior_self_medication || "Not recorded"}</p>
            <p><span className="font-semibold text-[#0F172A]">Primary doctor:</span> {[event?.primary_doctor_name, event?.primary_clinic_location].filter(Boolean).join(" · ") || "Not recorded"}</p>
          </div>
        </section>

        <section className="rounded-[26px] border border-white bg-white p-4 shadow-[0_8px_24px_rgba(108,164,222,0.12)]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold">Clinical timeline</h2>
            <span className="rounded-full bg-[#EEF5FC] px-2.5 py-1 text-[10px] font-semibold text-[#397BB8]">{handoffBullets.length} points</span>
          </div>
          {handoffBullets.length ? (
            <ul className="mt-3 space-y-2">
              {handoffBullets.map((bullet, index) => (
                <li key={`${bullet.source}-${index}`} className="flex gap-2 text-xs leading-5 text-[#334155]">
                  <span className="mt-1 text-[#4A89CC]">•</span>
                  <span className="min-w-0 flex-1">
                    {bullet.text}
                    <span className="ml-1.5 whitespace-nowrap rounded-full bg-[#EEF5FC] px-2 py-0.5 text-[9px] font-semibold text-[#397BB8]">{bullet.source}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-[#64748B]">No handoff points have been recorded for this event.</p>
          )}
        </section>

        <section className="rounded-[26px] border border-white bg-white p-4 shadow-[0_8px_24px_rgba(108,164,222,0.12)]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold">Active medications &amp; rationale</h2>
            <Stethoscope size={17} className="text-[#4A89CC]" />
          </div>
          {medications.length ? (
            <div className="mt-3 space-y-2">
              {medications.map((medication, index) => {
                const pill = medicationPill(medication.status);
                return (
                  <article key={`${medication.name}-${index}`} className="rounded-2xl bg-[#F8FBFE] p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold leading-5">{medication.name}{medication.dosage ? ` — ${medication.dosage}` : ""}</p>
                      <span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-bold ${pill.className}`}>{pill.label}</span>
                    </div>
                    <p className="mt-2 text-[11px] leading-5 text-[#475569]">{medication.rationale || "No rationale recorded."}</p>
                    <span className="mt-2 inline-block rounded-full bg-white px-2 py-0.5 text-[9px] font-semibold text-[#397BB8]">{medication.source}</span>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="mt-3 text-xs text-[#64748B]">No medications recorded for this event.</p>
          )}
        </section>

        {revisions.length > 0 && (
          <section className="rounded-[26px] border border-[#F6D782] bg-[#FFFBEB] p-4 shadow-[0_8px_24px_rgba(180,83,9,0.08)]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#92400E]">Plan revisions</h2>
              <span className="rounded-full bg-[#FEF3C7] px-2.5 py-1 text-[10px] font-bold text-[#92400E]">Timeline Updated • Revised with reason</span>
            </div>
            <div className="mt-3 space-y-2">
              {revisions.map((revision) => (
                <RevisionItemCard key={revision.id} revision={revision as RevisionItem} eventId={eventId} handoff />
              ))}
            </div>
          </section>
        )}

        </div>
        <div className="space-y-4 lg:sticky lg:top-6 lg:col-span-5">
        <section className="rounded-[26px] border border-white bg-white p-4 shadow-[0_8px_24px_rgba(108,164,222,0.12)]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">Ask Doctor 2</h2>
              <p className="mt-1 text-[10px] text-[#64748B]">Answers are grounded only in recorded visits and reports.</p>
            </div>
            <Clock3 size={16} className="text-[#4A89CC]" />
          </div>
          <div className="mt-3 flex flex-wrap gap-2" aria-label="Clinical quick actions">
            {[
              "Prior self-medication?",
              "Any drug allergies?",
              "Switch Moxifloxacin to Refresh Tears because of dryness",
            ].map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={busy}
                onClick={() => {
                  setQueryText(prompt);
                  void sendQuery(prompt);
                }}
                className="min-h-9 rounded-full border border-[#DCE8F5] bg-[#F8FBFE] px-3 text-[10px] font-semibold text-[#397BB8] transition hover:bg-[#EEF5FC] disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
          <div className="mt-3 space-y-2 lg:max-h-[42vh] lg:overflow-y-auto" aria-live="polite">
            {messages.length === 0 && (
              <p className="rounded-2xl bg-[#F8FBFE] p-3 text-[11px] leading-5 text-[#64748B]">
                Use the mic or type a question, or state a plan change such as “Stop Moxifloxacin, start Refresh Tears QID because of dryness”.
              </p>
            )}
            {messages.map((message) => message.role === "doctor" ? (
              <div key={message.id} className="ml-auto max-w-[88%] rounded-2xl rounded-br-md bg-[#6CA4DE] p-3 text-xs leading-5 text-white">
                {message.text}
              </div>
            ) : message.revision && message.saved ? (
              <div key={message.id} className="rounded-2xl border border-[#F6D782] bg-[#FFFBEB] p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#92400E]"><Check size={13} /> Timeline Updated • Revised with reason</p>
                <p className="mt-2 text-xs leading-5 text-[#475569]">{message.text}</p>
                <p className="mt-2 text-[11px] font-semibold text-[#0F172A]">{message.revision.previous_value} → {message.revision.new_value}</p>
                <p className="mt-1 text-[11px] leading-5 text-[#92400E]">Why: {message.revision.revision_reason}</p>
                {message.citations?.map((citation) => <span key={citation} className="mr-1.5 mt-2 inline-block rounded-full bg-white px-2 py-0.5 text-[9px] font-semibold text-[#92400E]">{citation}</span>)}
              </div>
            ) : (
              <div key={message.id} className="max-w-[92%] rounded-2xl rounded-bl-md bg-[#F8FBFE] p-3">
                <p className="text-xs leading-5 text-[#334155]">{message.text}</p>
                {!!message.citations?.length && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {message.citations.map((citation) => (
                      <span key={citation} className="rounded-full bg-white px-2 py-0.5 text-[9px] font-semibold text-[#397BB8]">{citation}</span>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {busy && <p className="text-[11px] font-medium text-[#64748B]">Doctor 2 is checking the recorded history…</p>}
            {error && <p className="rounded-2xl border border-[#FECACA] bg-white p-3 text-[11px] text-[#991B1B]" role="alert">{error}</p>}
          </div>
        </section>
          <div className="sticky bottom-0 z-20 border-t border-[#D7E4F1] bg-white/95 px-4 py-3 backdrop-blur-md lg:bottom-4 lg:rounded-[24px] lg:border lg:shadow-lg">
            <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void toggleMic()}
            disabled={busy}
            aria-label={recording ? "Stop recording" : "Tap to speak"}
            className={`grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full text-white shadow-md transition disabled:opacity-60 ${recording ? "bg-[#F43F5E]" : "bg-[#6CA4DE]"}`}
          >
            {recording ? <Square size={19} fill="currentColor" /> : <Mic size={22} />}
          </button>
          <form
            className="flex min-w-0 flex-1 items-center gap-1.5 rounded-full border border-[#D7E4F1] bg-[#F8FBFE] py-1 pl-3 pr-1"
            onSubmit={(submitEvent) => {
              submitEvent.preventDefault();
              void sendQuery(queryText);
            }}
          >
            <input
              value={queryText}
              onChange={(change) => setQueryText(change.target.value)}
              placeholder="Ask about history or state a plan revision..."
              aria-label="Ask about history or state a plan revision"
              className="min-w-0 flex-1 bg-transparent text-xs text-[#0F172A] outline-none placeholder:text-[#94A3B8]"
            />
            <button
              type="submit"
              disabled={busy || !queryText.trim()}
              aria-label="Send question"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#E2F87B] text-[#0F172A] transition disabled:opacity-50"
            >
              <Send size={16} />
            </button>
            </form>
            </div>
            <p className="mt-1.5 text-center text-[9px] text-[#64748B]">
              {recording ? "Listening… tap the mic to stop and send." : "Tap the mic to speak, or type on laptops."}
            </p>
          </div>
        </div>
      </div>

      {exitOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#0F172A]/40" role="dialog" aria-modal="true" aria-label="Exit doctor mode">
          <div className="w-full max-w-md rounded-t-[32px] bg-white p-5 pb-7">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-base font-bold">Return to Patient Workspace?</h2>
              <button type="button" onClick={() => setExitOpen(false)} className="grid h-8 w-8 place-items-center rounded-full bg-[#EEF5FC] text-[#475569]" aria-label="Stay in doctor view">
                <X size={16} />
              </button>
            </div>
            <p className="mt-2 text-xs leading-5 text-[#475569]">This unlocks your full health folder list.</p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setExitOpen(false)} className="h-12 rounded-2xl border border-[#D7E4F1] bg-white text-xs font-semibold text-[#397BB8]">
                Stay in Doctor View
              </button>
              <button type="button" onClick={() => router.push("/dashboard")} className="h-12 rounded-2xl bg-[#E2F87B] text-xs font-semibold text-[#0F172A]">
                Confirm &amp; Exit
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
