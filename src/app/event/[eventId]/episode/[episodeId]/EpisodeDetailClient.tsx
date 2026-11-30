"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, LoaderCircle, Play } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { decryptBinaryBlob, decryptJsonPayload } from "@/lib/crypto";
import { formatReviewCountdown } from "@/lib/schemas";
import { LOCAL_DATA_MODE } from "@/lib/demo-config";
import { updateMedicationStatus as persistMedicationStatus } from "@/lib/data-store";
import type { VisitType } from "@/types/clinical";
import KeyNotSetNotice from "@/components/KeyNotSetNotice";

type MedicationStatus = "taking_now" | "completed" | "stopped_side_effects" | "replaced_by_doctor";

const medicationStatuses: { value: MedicationStatus; label: string }[] = [
  { value: "taking_now", label: "Taking Now" },
  { value: "completed", label: "Completed" },
  { value: "stopped_side_effects", label: "Stopped — Side Effects" },
  { value: "replaced_by_doctor", label: "Replaced by Doctor" },
];

interface Segment {
  start_sec: number;
  end_sec: number;
  text: string;
}

interface EvidenceRef {
  type: string;
  start_sec?: number;
  end_sec?: number;
  doc_id?: string;
  quote: string;
}

interface ReasoningGraph {
  doctor_name: string | null;
  clinic_location: string | null;
  symptom_timeline: string;
  working_diagnosis: { claim: string; certainty: "confirmed" | "suspected" | "provisional"; evidence_ref: EvidenceRef };
  differentials_ruled_out: { condition: string; reason: string; evidence_ref: EvidenceRef }[];
  medications: { drug_generic: string; brand_name: string | null; dosage: string; rationale: string; status: MedicationStatus; evidence_ref: EvidenceRef }[];
  investigations_ordered: { test_name: string; rationale: string; evidence_ref: EvidenceRef }[];
  recovery_timeline: string;
  red_flags: string[];
  patient_plain_summary: { overview: string; jargon_decoded: { term: string; simple_meaning: string }[]; medication_guide: string[]; when_to_return: string };
  doctor_handoff_bullets: { bullet: string; evidence_ref: EvidenceRef }[];
  next_review_in_days?: number | null;
  next_review_date_iso?: string | null;
}

export default function EpisodeDetailClient({
  eventId,
  episodeId,
  eventTitle,
  specialty,
  nextReviewDate,
  initialSeekSeconds,
  episode,
  seedSegments = [],
}: {
  eventId: string;
  episodeId: string;
  eventTitle: string;
  specialty: string | null;
  nextReviewDate: string | null;
  initialSeekSeconds: number | null;
  episode: {
    visit_date: string;
    capture_mode: "live_consented" | "post_visit_debrief";
    visit_type: VisitType;
    doctor_name: string | null;
    clinic_location: string | null;
    audio_storage_path: string | null;
    encrypted_transcript: { ciphertext: string; iv: string } | null;
    reasoning_graph: ReasoningGraph | Record<string, never>;
  };
  seedSegments?: Segment[];
}) {
  const router = useRouter();
  const audioRef = useRef<HTMLAudioElement>(null);
  const [graph, setGraph] = useState<ReasoningGraph | null>(
    Object.keys(episode.reasoning_graph).length ? episode.reasoning_graph as ReasoningGraph : null,
  );
  const [segments, setSegments] = useState<Segment[]>(seedSegments);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keyNotSet, setKeyNotSet] = useState(false);
  const [savingMedication, setSavingMedication] = useState<number | null>(null);

  async function getSegments() {
    if (!episode.encrypted_transcript || LOCAL_DATA_MODE) return seedSegments;
    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) throw new Error("Your session expired.");
    return decryptJsonPayload<Segment[]>(episode.encrypted_transcript, userData.user.id);
  }

  async function analyze() {
    setLoading(true);
    setError(null);
    setKeyNotSet(false);
    try {
      const decryptedSegments = await getSegments();
      setSegments(decryptedSegments);
      if (LOCAL_DATA_MODE) return;
      const response = await fetch("/api/synthesize-episode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, episodeId, segments: decryptedSegments }),
      });
      const result = await response.json() as { keyNotSet?: boolean; error?: string; reasoningGraph?: ReasoningGraph };
      if (result.keyNotSet) {
        setKeyNotSet(true);
        return;
      }
      if (!response.ok) {
        throw new Error(result.error ?? "Failed to synthesize clinical summary");
      }
      if (!result.reasoningGraph) throw new Error("The clinical summary response was incomplete.");
      setGraph(result.reasoningGraph);
    } catch (analysisError) {
      setError(analysisError instanceof Error ? analysisError.message : "Analysis failed.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!graph && episode.encrypted_transcript) {
      const timer = window.setTimeout(() => {
        void analyze();
      }, 0);
      return () => window.clearTimeout(timer);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (initialSeekSeconds === null || !episode.audio_storage_path) return;
    const timer = window.setTimeout(() => {
      void loadAudio();
    }, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSeekSeconds]);

  useEffect(() => {
    if (!audioUrl || initialSeekSeconds === null || !audioRef.current) return;
    audioRef.current.currentTime = initialSeekSeconds;
  }, [audioUrl, initialSeekSeconds]);

  async function loadAudio() {
    if (!episode.audio_storage_path) {
      setError("No recording is attached to this consultation.");
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error("Your session expired.");
      const { data, error: downloadError } = await supabase.storage
        .from("clinical-vault")
        .download(episode.audio_storage_path);
      if (downloadError || !data) throw new Error("The encrypted recording could not be downloaded.");
      const playable = await decryptBinaryBlob(data, "audio/webm", userData.user.id);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl(URL.createObjectURL(playable));
      const decryptedSegments = await getSegments();
      setSegments(decryptedSegments);
    } catch (audioError) {
      setError(audioError instanceof Error ? audioError.message : "Recording could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  async function updateMedicationStatus(index: number, status: MedicationStatus) {
    if (!graph) return;
    if (graph.medications[index]?.status === status) return;
    const previousGraph = graph;
    const medications = graph.medications.map((medication, medicationIndex) =>
      medicationIndex === index ? { ...medication, status } : medication,
    );
    const updatedGraph = { ...graph, medications };
    setGraph(updatedGraph);
    setSavingMedication(index);
    setError(null);
    try {
      const medication = graph.medications[index];
      const evidence = medication.evidence_ref;
      await persistMedicationStatus({
        eventId,
        sourceEpisodeId: episodeId,
        medicationName: medication.brand_name
          ? `${medication.drug_generic} (${medication.brand_name})`
          : medication.drug_generic,
        nextStatus: status,
        reason: "Medication status updated in the health record",
        revisedBy: episode.doctor_name || "Doctor 2",
        audioTimestampSec: typeof evidence.start_sec === "number" ? evidence.start_sec : null,
      });
      router.refresh();
    } catch (statusError) {
      setGraph(previousGraph);
      setError(statusError instanceof Error ? statusError.message : "Medication status could not be saved.");
    } finally {
      setSavingMedication(null);
    }
  }

  function seek(seconds: number) {
    const audio = audioRef.current;
    if (audio) {
      audio.currentTime = seconds;
      void audio.play();
    }
  }

  const timestamp = (seconds: number) =>
    `[${Math.floor(seconds / 60).toString().padStart(2, "0")}:${Math.floor(seconds % 60).toString().padStart(2, "0")}]`;
  const reviewCountdown = formatReviewCountdown(
    graph?.next_review_date_iso ?? nextReviewDate,
    graph?.next_review_in_days,
  );
  const visitTypeLabel = episode.visit_type === "first_visit"
    ? "First Visit"
    : episode.visit_type === "follow_up"
      ? "Follow-Up"
      : "Second Opinion";
  const attributedDoctor = episode.doctor_name ?? graph?.doctor_name;
  const attributedClinic = episode.clinic_location ?? graph?.clinic_location;

  return (
    <main className="min-h-dvh w-full bg-[#EEF5FC] pb-10 text-[#0F172A]">
      <header className="rounded-b-[32px] bg-gradient-to-b from-[#6CA4DE] to-[#84B5E6] px-5 pb-7 pt-5 text-white">
        <div className="flex items-center gap-3">
          <Link href={`/event/${eventId}`} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/20 text-white backdrop-blur-md" aria-label="Back">
            <ArrowLeft size={19} />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold tracking-[-0.02em]">{eventTitle}</h1>
            {specialty && <p className="truncate text-xs text-white/80">{specialty}</p>}
          </div>
        </div>
        <div className="ml-[52px] mt-4">
          {(attributedDoctor || attributedClinic) && (
            <p className="mb-2 text-xs font-medium text-white/90">
              {[attributedDoctor, attributedClinic].filter(Boolean).join(" · ")}
            </p>
          )}
          <p className="text-sm font-medium">
            {new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(episode.visit_date))}
          </p>
          <span className="mt-2 inline-block rounded-full border border-white/20 bg-white/20 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur">
            {visitTypeLabel} · {episode.capture_mode === "live_consented" ? "Live Consented" : "60s Debrief"}
          </span>
        </div>
      </header>

      <div className="space-y-4 px-5 pt-5">
        <button type="button" onClick={() => void analyze()} disabled={loading} className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#E2F87B] text-sm font-semibold text-[#0F172A] shadow-sm transition hover:bg-[#D4EE5E] disabled:opacity-60">
          {loading ? <LoaderCircle className="animate-spin" size={17} /> : <Play size={17} />}
          Re-analyze Consultation
        </button>
        {keyNotSet && <KeyNotSetNotice />}
        {error && <p className="rounded-2xl border border-[#FECACA] bg-white p-4 text-xs text-[#991B1B] shadow-sm" role="alert">{error}</p>}
        {reviewCountdown && (
          <p className="inline-flex items-center rounded-full bg-[#FEF3C7] px-3 py-1.5 text-xs font-semibold text-[#92400E]">
            {reviewCountdown}
          </p>
        )}

      {graph && (
        <div className="mt-5 space-y-4">
          <section className="rounded-[26px] border border-white bg-white p-5 shadow-[0_8px_24px_rgba(108,164,222,0.12)]">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-sm font-bold">Working Diagnosis</h2>
              <span className="rounded-full bg-[#E2F87B]/60 px-2.5 py-1 text-[10px] font-semibold capitalize text-[#40520B]">{graph.working_diagnosis.certainty}</span>
            </div>
            <p className="mt-3 text-[15px] leading-6">{graph.working_diagnosis.claim}</p>
            {graph.working_diagnosis.evidence_ref.start_sec !== undefined && (
              <button onClick={() => seek(graph.working_diagnosis.evidence_ref.start_sec!)} className="mt-3 rounded-full bg-[#EEF5FC] px-2.5 py-1.5 text-[11px] font-semibold text-[#397BB8]">
                {timestamp(graph.working_diagnosis.evidence_ref.start_sec)}
              </button>
            )}
          </section>

          {graph.patient_plain_summary.jargon_decoded.length > 0 && (
            <section className="rounded-[26px] border border-white bg-white p-5 shadow-[0_8px_24px_rgba(108,164,222,0.12)]">
              <h2 className="text-sm font-bold">Plain-Language Decoder</h2>
              <div className="mt-3 space-y-3">
                {graph.patient_plain_summary.jargon_decoded.map((item, index) => (
                  <p key={`${item.term}-${index}`} className="text-sm"><span className="font-bold">{item.term}</span> → {item.simple_meaning}</p>
                ))}
              </div>
            </section>
          )}

          {graph.medications.length > 0 && (
            <section className="rounded-[26px] border border-white bg-white p-5 shadow-[0_8px_24px_rgba(108,164,222,0.12)]">
              <h2 className="text-sm font-bold">Medicines &amp; Why</h2>
              <div className="mt-3 space-y-3">
                {graph.medications.map((medication, index) => (
                  <article key={`${medication.drug_generic}-${index}`} className="rounded-2xl bg-[#F2F7FC] p-4">
                    <p className="text-sm font-bold">{medication.brand_name ? `${medication.brand_name} (${medication.drug_generic})` : medication.drug_generic}</p>
                    <p className="mt-1 text-xs text-[#475569]">{medication.dosage}</p>
                    <p className="mt-2 text-xs leading-5">{medication.rationale}</p>
                    <fieldset className="mt-4">
                      <legend className="mb-2 text-[10px] font-semibold text-[#475569]">Medication adherence</legend>
                      <div className="flex flex-wrap gap-1.5">
                        {medicationStatuses.map((status) => (
                          <button
                            key={status.value}
                            type="button"
                            disabled={savingMedication !== null}
                            aria-pressed={(medication.status ?? "taking_now") === status.value}
                            onClick={() => void updateMedicationStatus(index, status.value)}
                            className={`rounded-full px-2.5 py-1.5 text-[10px] font-semibold transition disabled:opacity-60 ${
                              (medication.status ?? "taking_now") === status.value
                                ? "bg-[#E2F87B] text-[#0F172A]"
                                : "bg-white text-[#475569]"
                            }`}
                          >
                            {status.label}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  </article>
                ))}
              </div>
            </section>
          )}

          <section className="rounded-[26px] border border-white bg-white p-5 shadow-[0_8px_24px_rgba(108,164,222,0.12)]">
            <h2 className="text-sm font-bold">Differentials &amp; Red Flags</h2>
            {graph.differentials_ruled_out.map((item, index) => (
              <p key={index} className="mt-2 text-xs leading-5"><span className="font-bold">{item.condition}:</span> {item.reason}</p>
            ))}
            {graph.red_flags.map((flag, index) => <p key={index} className="mt-2 text-xs font-semibold text-[#B45309]">• {flag}</p>)}
          </section>
        </div>
      )}

      <section className="mt-5 rounded-[26px] border border-white bg-white p-5 shadow-[0_8px_24px_rgba(108,164,222,0.12)]">
        <button type="button" onClick={() => void loadAudio()} disabled={loading} className="h-12 w-full rounded-xl border border-[#D7E4F1] bg-[#F8FBFE] text-sm font-semibold text-[#397BB8] disabled:opacity-60">
          Load Encrypted Recording
        </button>
        {audioUrl && <audio ref={audioRef} src={audioUrl} controls className="mt-3 w-full" />}
      </section>

      <section className="mt-4 rounded-[26px] border border-white bg-white p-5 shadow-[0_8px_24px_rgba(108,164,222,0.12)]">
        <button type="button" onClick={() => setTranscriptOpen((value) => !value)} className="flex h-12 w-full items-center justify-between text-sm font-bold">
          Full Timestamped Transcript
          <span>{transcriptOpen ? "−" : "+"}</span>
        </button>
        {transcriptOpen && (
          <div className="mt-2 space-y-2">
            {segments.map((segment, index) => (
              <button key={`${segment.start_sec}-${index}`} type="button" onClick={() => seek(segment.start_sec)} className="block w-full text-left text-xs leading-5">
                <span className="mr-2 font-bold text-[#0D9488]">{timestamp(segment.start_sec)}</span>{segment.text}
              </button>
            ))}
          </div>
        )}
      </section>
      </div>
    </main>
  );
}
