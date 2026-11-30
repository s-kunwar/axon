"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarDays, FileText, Mic, Plus, Stethoscope } from "lucide-react";
import type { EventStatus, VisitType } from "@/types/clinical";
import DocumentDetailModal, { type EventDocumentRecord } from "@/components/DocumentDetailModal";
import DocumentUploadSheet from "@/components/DocumentUploadSheet";
import ModeToggle, { type SummaryMode } from "@/components/ModeToggle";
import RevisionItemCard, { type RevisionItem } from "@/components/RevisionItemCard";
import MedicalIllustration3D from "@/components/ui/MedicalIllustration3D";
import { formatEventStatus, formatReviewCountdown } from "@/lib/schemas";
import { updateEventState, updateMedicationStatus } from "@/lib/data-store";
import type { PatientProfile } from "@/types/clinical";

type MedicationStatus = "taking_now" | "completed" | "stopped_side_effects" | "replaced_by_doctor";

interface EventRecord {
  id: string;
  title: string;
  specialty: string | null;
  status: EventStatus;
  revisit_in_days: number | null;
  next_review_date: string | null;
  primary_doctor_name: string | null;
  primary_clinic_location: string | null;
  symptom_onset_label: string | null;
  handoff_summary: unknown;
}

interface EpisodeRecord {
  id: string;
  visit_date: string;
  capture_mode: "live_consented" | "post_visit_debrief";
  visit_type: VisitType;
  doctor_name: string | null;
  clinic_location: string | null;
  reasoning_graph: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asRecords(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function visitTypeLabel(visitType: VisitType) {
  if (visitType === "first_visit") return "First Visit";
  if (visitType === "follow_up") return "Follow-Up";
  return "Second Opinion";
}

function medicationStatus(value: unknown): MedicationStatus {
  if (value === "completed" || value === "stopped_side_effects" || value === "replaced_by_doctor") return value;
  return "taking_now";
}

function medicationName(medication: Record<string, unknown>) {
  return asString(medication.drug_generic) || asString(medication.brand_name) || "Medication";
}

function medicationDisplayName(medication: Record<string, unknown>) {
  const generic = asString(medication.drug_generic);
  const brand = asString(medication.brand_name);
  const dosage = asString(medication.dosage);
  const name = generic && brand ? `${generic} (${brand})` : generic || brand || "Medication";
  return dosage ? `${name} — ${dosage}` : name;
}

function matchesMedication(medication: Record<string, unknown>, targetName: string) {
  const target = targetName.trim().toLocaleLowerCase();
  return [asString(medication.drug_generic), asString(medication.brand_name)]
    .map((value) => value.trim().toLocaleLowerCase())
    .filter(Boolean)
    .some((value) => value.includes(target) || target.includes(value));
}

const medicationStatusOptions: { value: MedicationStatus; label: string }[] = [
  { value: "taking_now", label: "Taking Now" },
  { value: "completed", label: "Completed" },
  { value: "stopped_side_effects", label: "Stopped — Side Effects" },
  { value: "replaced_by_doctor", label: "Replaced by Doctor" },
];

export default function EventHubClient({
  profile,
  initialEvent,
  initialEpisodes,
  documents,
  revisions,
  initialUploadOpen = false,
}: {
  profile: PatientProfile | null;
  initialEvent: EventRecord;
  initialEpisodes: EpisodeRecord[];
  documents: EventDocumentRecord[];
  revisions: RevisionItem[];
  initialUploadOpen?: boolean;
}) {
  const router = useRouter();
  const [event, setEvent] = useState(initialEvent);
  const [episodes, setEpisodes] = useState(initialEpisodes);
  const [summaryMode, setSummaryMode] = useState<SummaryMode>("doctor");
  const [selectedDocument, setSelectedDocument] = useState<EventDocumentRecord | null>(null);
  const [uploadOpen, setUploadOpen] = useState(initialUploadOpen);
  const [reviewDateDraft, setReviewDateDraft] = useState(initialEvent.next_review_date ?? "");
  const [savingEvent, setSavingEvent] = useState(false);
  const [savingMedication, setSavingMedication] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reviewCountdown = formatReviewCountdown(event.next_review_date, event.revisit_in_days);
  const statusPresentation = formatEventStatus(event.status);
  const eventHandoff = isRecord(event.handoff_summary) ? event.handoff_summary : {};
  const latestGraph = isRecord(episodes[0]?.reasoning_graph) ? episodes[0].reasoning_graph : {};
  const fallbackHandoffBullets = asRecords(eventHandoff.doctor_handoff_bullets);
  const plainSummaryFallback = isRecord(eventHandoff.patient_plain_summary)
    ? eventHandoff.patient_plain_summary
    : {};

  const totalMedicationCount = useMemo(() => episodes.reduce((count, episode) => {
    const graph = isRecord(episode.reasoning_graph) ? episode.reasoning_graph : {};
    return count + asRecords(graph.medications).length;
  }, 0), [episodes]);

  function applySyncResult(result: { eventStatus?: EventStatus; persistedReviewDate?: unknown }) {
    setEvent((current) => ({
      ...current,
      status: result.eventStatus ?? current.status,
      next_review_date: typeof result.persistedReviewDate === "string" ? result.persistedReviewDate : result.persistedReviewDate === null ? null : current.next_review_date,
      revisit_in_days: result.eventStatus === "resolved" ? null : current.revisit_in_days,
    }));
    if (typeof result.persistedReviewDate === "string") setReviewDateDraft(result.persistedReviewDate);
    if (result.eventStatus === "resolved") setReviewDateDraft("");
    router.refresh();
  }

  async function saveEventUpdate(body: {
    eventStatusHint?: EventStatus;
    nextReviewDateIso?: string;
  }) {
    setSavingEvent(true);
    setError(null);
    try {
      await updateEventState(event.id, body);
      const nextStatus = body.eventStatusHint ?? (body.nextReviewDateIso ? "revisit_scheduled" : event.status);
      applySyncResult({
        eventStatus: nextStatus,
        persistedReviewDate: nextStatus === "resolved"
          ? null
          : body.nextReviewDateIso ?? event.next_review_date,
      });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not update the health event.");
    } finally {
      setSavingEvent(false);
    }
  }

  async function saveMedicationStatus(
    episode: EpisodeRecord,
    medication: Record<string, unknown>,
    index: number,
    nextStatus: MedicationStatus,
  ) {
    const currentStatus = medicationStatus(medication.status);
    if (nextStatus === currentStatus) return;

    const targetName = medicationName(medication);
    const previousEpisodes = episodes;
    const medicationKey = `${episode.id}:${index}`;
    setSavingMedication(medicationKey);
    setError(null);
    setEpisodes((current) => current.map((item) => {
      const currentGraph = isRecord(item.reasoning_graph) ? item.reasoning_graph : {};
      if (!Array.isArray(currentGraph.medications)) return item;
      return {
        ...item,
        reasoning_graph: {
          ...currentGraph,
          medications: currentGraph.medications.map((candidate) =>
            isRecord(candidate) && matchesMedication(candidate, targetName)
              ? { ...candidate, status: nextStatus }
              : candidate,
          ),
        },
      };
    }));

    try {
      const evidence = isRecord(medication.evidence_ref) ? medication.evidence_ref : {};
      await updateMedicationStatus({
        eventId: event.id,
        sourceEpisodeId: episode.id,
        medicationName: targetName,
        nextStatus,
        reason: "Medication status updated in the health record",
        revisedBy: episode.doctor_name || "Patient",
        audioTimestampSec: typeof evidence.start_sec === "number" ? evidence.start_sec : null,
      });
    } catch (saveError) {
      setEpisodes(previousEpisodes);
      setError(saveError instanceof Error ? saveError.message : "Medication status could not be saved.");
    } finally {
      setSavingMedication(null);
    }
  }

  const handoffEpisodes = episodes.filter((episode) => {
    const graph = isRecord(episode.reasoning_graph) ? episode.reasoning_graph : {};
    return asRecords(graph.doctor_handoff_bullets).length > 0;
  });
  const summaryEpisodes = episodes.filter((episode) => {
    const graph = isRecord(episode.reasoning_graph) ? episode.reasoning_graph : {};
    return isRecord(graph.patient_plain_summary) || episode.id === episodes[0]?.id;
  });

  return (
    <main className="min-h-dvh w-full bg-[#EEF5FC] pb-10 text-[#0F172A]">
      <header className="relative mx-4 mt-4 overflow-hidden rounded-[28px] bg-gradient-to-r from-[#6CA4DE] to-[#7FB2E6] p-5 text-white sm:mx-6 sm:p-6 lg:mx-8 lg:mt-8 lg:p-8">
        <MedicalIllustration3D variant="doctor-handoff" className="pointer-events-none absolute -right-7 top-4 h-32 w-36 opacity-20" />
        <div className="relative z-10 flex items-center justify-between">
          <Link href="/dashboard" className="grid h-10 w-10 place-items-center rounded-full bg-white/20 text-white backdrop-blur-md" aria-label="Back to health timelines">
            <ArrowLeft size={19} />
          </Link>
          <span className="rounded-full bg-white/20 px-3 py-1.5 text-[10px] font-semibold text-white backdrop-blur-md">Health Timeline</span>
        </div>
        <div className="relative z-10 mt-5 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-white/75">{event.specialty || "Health timeline"}</p>
            <h1 className="mt-1 text-3xl font-semibold leading-tight tracking-[-0.03em] sm:text-4xl">{event.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-3 py-1.5 text-[10px] font-bold ${statusPresentation.className}`}>{statusPresentation.label}</span>
              {event.symptom_onset_label && <span className="rounded-full bg-white/20 px-3 py-1.5 text-[10px] font-semibold text-white">{event.symptom_onset_label}</span>}
              {reviewCountdown && <span className="rounded-full bg-[#FEF3C7] px-3 py-1.5 text-[10px] font-bold text-[#92400E]">{reviewCountdown}</span>}
              <span className="rounded-full border border-[#F6D782]/50 bg-[#FEF3C7] px-3 py-1.5 text-[10px] font-bold text-[#92400E]">
                Known allergies: {profile?.drug_allergies?.length ? profile.drug_allergies.join(", ") : "None recorded"}
              </span>
            </div>
            {(event.primary_doctor_name || event.primary_clinic_location) && (
              <p className="mt-3 text-xs font-medium text-white/85">{[event.primary_doctor_name, event.primary_clinic_location].filter(Boolean).join(" · ")}</p>
            )}
          </div>
          <div className="grid w-full shrink-0 gap-2 sm:grid-cols-3 lg:w-auto lg:min-w-[460px]">
            <Link href={`/event/${event.id}/record`} className="flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#E2F87B] px-4 text-center text-xs font-semibold text-[#0F172A] shadow-sm transition hover:bg-[#D4EE5E]">
              <Mic size={16} /> Record Consultation
            </Link>
            <button type="button" onClick={() => setUploadOpen(true)} className="flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/35 bg-white/15 px-4 text-center text-xs font-semibold text-white transition hover:bg-white/25">
              <FileText size={16} /> Add Rx / Report
            </button>
            <Link href={`/event/${event.id}/handoff`} className="flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/35 bg-white/15 px-4 text-center text-xs font-semibold text-white transition hover:bg-white/25">
              <Stethoscope size={16} /> Doctor Handoff View
            </Link>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-5 px-4 pt-5 sm:px-6 lg:grid-cols-12 lg:gap-6 lg:px-8">
        <div className="space-y-5 lg:col-span-7">
          {error && <p className="rounded-2xl border border-[#FECACA] bg-white p-3 text-xs text-[#991B1B]" role="alert">{error}</p>}

        <section className="rounded-[26px] border border-white bg-white p-4 shadow-[0_8px_24px_rgba(108,164,222,0.12)]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold">Your visit summary</h2>
              <p className="mt-1 text-[10px] text-[#64748B]">Switch between a clinician-ready brief and plain language.</p>
            </div>
            <Stethoscope className="shrink-0 text-[#4A89CC]" size={20} />
          </div>
          <div className="mt-4">
            <ModeToggle value={summaryMode} onChange={setSummaryMode} />
          </div>

          {summaryMode === "doctor" ? (
            handoffEpisodes.length ? (
              <div className="mt-4 space-y-4">
                {handoffEpisodes.map((episode) => {
                  const graph = isRecord(episode.reasoning_graph) ? episode.reasoning_graph : {};
                  const bullets = asRecords(graph.doctor_handoff_bullets);
                  return (
                    <article key={episode.id} className="border-t border-[#E6EEF6] pt-3 first:border-0 first:pt-0">
                      <Link href={`/event/${event.id}/episode/${episode.id}`} className="flex items-center justify-between gap-3 text-xs font-semibold text-[#397BB8]">
                        <span>{[episode.doctor_name, visitTypeLabel(episode.visit_type)].filter(Boolean).join(" · ")}</span>
                        <span>{new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(episode.visit_date))}</span>
                      </Link>
                      <ul className="mt-2 space-y-2">
                        {bullets.map((item, index) => (
                          <li key={`${episode.id}-${index}`} className="flex gap-2 text-xs leading-5 text-[#334155]">
                            <span className="mt-1 text-[#4A89CC]">•</span>
                            <span>{asString(item.bullet) || "Clinical detail not available."}</span>
                          </li>
                        ))}
                      </ul>
                    </article>
                  );
                })}
              </div>
            ) : fallbackHandoffBullets.length ? (
              <ul className="mt-4 space-y-2">
                {fallbackHandoffBullets.map((item, index) => (
                  <li key={`event-handoff-${index}`} className="flex gap-2 text-xs leading-5 text-[#334155]">
                    <span className="mt-1 text-[#4A89CC]">•</span>
                    <span>{asString(item.bullet) || "Clinical detail not available."}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 rounded-2xl bg-[#F8FBFE] p-4 text-xs leading-5 text-[#64748B]">
                {asString(latestGraph.symptom_timeline) || "Your doctor-ready brief will appear after a consultation is processed."}
              </p>
            )
          ) : summaryEpisodes.length ? (
            <div className="mt-4 space-y-4">
              {summaryEpisodes.map((episode) => {
                const graph = isRecord(episode.reasoning_graph) ? episode.reasoning_graph : {};
                const plainSummary = isRecord(graph.patient_plain_summary) ? graph.patient_plain_summary : plainSummaryFallback;
                const jargon = asRecords(plainSummary.jargon_decoded);
                return (
                  <article key={episode.id} className="border-t border-[#E6EEF6] pt-3 first:border-0 first:pt-0">
                    <Link href={`/event/${event.id}/episode/${episode.id}`} className="text-xs font-semibold text-[#397BB8]">
                      {new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(episode.visit_date))}
                      {episode.doctor_name ? ` · ${episode.doctor_name}` : ""}
                    </Link>
                    <p className="mt-2 text-sm leading-6 text-[#334155]">
                      {asString(plainSummary.overview) || "A plain-language visit summary will appear after this consultation is processed."}
                    </p>
                    {jargon.length > 0 && (
                      <div className="mt-3 space-y-2 rounded-2xl bg-[#F8FBFE] p-3">
                        {jargon.map((item, index) => (
                          <p key={`${episode.id}-jargon-${index}`} className="text-xs leading-5 text-[#475569]">
                            <span className="font-bold text-[#0F172A]">{asString(item.term)}:</span> {asString(item.simple_meaning)}
                          </p>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="mt-4 rounded-2xl bg-[#F8FBFE] p-4 text-xs leading-5 text-[#64748B]">
              {asString(plainSummaryFallback.overview) || "A plain-language summary will appear after your first consultation."}
            </p>
          )}
        </section>

        <section className="rounded-[26px] border border-white bg-white p-4 shadow-[0_8px_24px_rgba(108,164,222,0.12)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold">Event status &amp; follow-up</h2>
              <p className="mt-1 text-[10px] text-[#64748B]">Keep the next-review plan current across this timeline.</p>
            </div>
            <CalendarDays className="mt-0.5 shrink-0 text-[#4A89CC]" size={19} />
          </div>
          <label className="mt-4 block text-[10px] font-semibold text-[#475569]">
            Current status
            <select
              value={event.status}
              disabled={savingEvent}
              onChange={(change) => void saveEventUpdate({ eventStatusHint: change.target.value as EventStatus })}
              className="mt-1.5 h-11 w-full rounded-xl border border-[#D7E4F1] bg-[#F8FBFE] px-3 text-xs text-[#0F172A] outline-none focus:border-[#6CA4DE]"
            >
              <option value="meds_ongoing">Meds Going On</option>
              <option value="revisit_scheduled">Revisit Scheduled</option>
              <option value="resolved">Resolved</option>
            </select>
          </label>
          <div className="mt-3 flex items-end gap-2">
            <label className="min-w-0 flex-1 text-[10px] font-semibold text-[#475569]">
              Next review date
              <input
                type="date"
                value={reviewDateDraft}
                onChange={(change) => setReviewDateDraft(change.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#D7E4F1] bg-[#F8FBFE] px-3 text-xs text-[#0F172A] outline-none focus:border-[#6CA4DE]"
              />
            </label>
            <button
              type="button"
              disabled={savingEvent || !reviewDateDraft}
              onClick={() => void saveEventUpdate({ eventStatusHint: "revisit_scheduled", nextReviewDateIso: reviewDateDraft })}
              className="h-11 shrink-0 rounded-xl bg-[#E2F87B] px-4 text-xs font-semibold text-[#0F172A] disabled:opacity-50"
            >
              Save date
            </button>
          </div>
        </section>

        <section className="rounded-[26px] border border-white bg-white p-4 shadow-[0_8px_24px_rgba(108,164,222,0.12)]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold">Medication plan</h2>
              <p className="mt-1 text-[10px] text-[#64748B]">{totalMedicationCount} recorded medicine{totalMedicationCount === 1 ? "" : "s"} · changes sync across visits.</p>
            </div>
            <span className="grid h-9 w-9 place-items-center rounded-full bg-[#EEF5FC] text-[#397BB8]"><Plus size={18} /></span>
          </div>
          {totalMedicationCount === 0 ? (
            <p className="mt-3 rounded-2xl bg-[#F8FBFE] p-3 text-xs text-[#64748B]">Medicines will appear here after a consultation or prescription is processed.</p>
          ) : (
            <div className="mt-3 space-y-3">
              {episodes.map((episode) => {
                const graph = isRecord(episode.reasoning_graph) ? episode.reasoning_graph : {};
                return asRecords(graph.medications).map((medication, index) => {
                  const currentStatus = medicationStatus(medication.status);
                  const itemKey = `${episode.id}:${index}`;
                  return (
                    <article key={itemKey} className="rounded-2xl bg-[#F8FBFE] p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#0F172A]">{medicationDisplayName(medication)}</p>
                          {episode.doctor_name && <p className="mt-1 text-[10px] text-[#64748B]">From {episode.doctor_name}</p>}
                        </div>
                        {savingMedication === itemKey && <span className="text-[10px] font-semibold text-[#397BB8]">Saving…</span>}
                      </div>
                      <label className="sr-only" htmlFor={`med-status-${itemKey}`}>Medication status for {medicationName(medication)}</label>
                      <select
                        id={`med-status-${itemKey}`}
                        value={currentStatus}
                        disabled={savingMedication !== null}
                        onChange={(change) => void saveMedicationStatus(episode, medication, index, change.target.value as MedicationStatus)}
                        className="mt-3 h-10 w-full rounded-xl border border-[#D7E4F1] bg-white px-3 text-xs font-semibold text-[#475569] outline-none focus:border-[#6CA4DE] disabled:opacity-60"
                      >
                        {medicationStatusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                    </article>
                  );
                });
              })}
            </div>
          )}
        </section>

        <section className="rounded-[26px] border border-[#F6D782] bg-[#FFFBEB] p-4 shadow-[0_8px_24px_rgba(180,83,9,0.08)]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#92400E]">Plan Revisions</h2>
              <p className="mt-1 text-[10px] text-[#92400E]">Revised with reason · A traceable record of plan changes</p>
            </div>
            <span className="rounded-full bg-[#FEF3C7] px-2.5 py-1 text-[10px] font-semibold text-[#92400E]">{revisions.length}</span>
          </div>
          {revisions.length ? (
            <div className="mt-3 space-y-2">
              {revisions.map((revision) => <RevisionItemCard key={revision.id} revision={revision} eventId={event.id} handoff />)}
            </div>
          ) : (
            <p className="mt-3 rounded-2xl bg-white/70 p-3 text-xs text-[#92400E]">No plan changes have been recorded yet.</p>
          )}
        </section>

        </div>
        <div className="space-y-5 lg:sticky lg:top-6 lg:col-span-5">
        <section className="rounded-[26px] border border-white bg-white p-4 shadow-[0_8px_24px_rgba(108,164,222,0.12)]">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Consultation timeline</h2>
            <span className="text-[10px] font-medium text-[#64748B]">{episodes.length} visit{episodes.length === 1 ? "" : "s"}</span>
          </div>
          {episodes.length ? (
            <div className="mt-3 space-y-2">
              {episodes.map((episode) => (
                <Link key={episode.id} href={`/event/${event.id}/episode/${episode.id}`} className="flex items-center justify-between gap-3 rounded-2xl bg-[#F8FBFE] p-3 transition hover:bg-[#EEF5FC]">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold">{episode.doctor_name || "Consultation"} · {visitTypeLabel(episode.visit_type)}</p>
                    <p className="mt-1 truncate text-[10px] text-[#64748B]">{[episode.clinic_location, episode.capture_mode === "live_consented" ? "Live recording" : "60-second debrief"].filter(Boolean).join(" · ")}</p>
                  </div>
                  <time className="shrink-0 text-[10px] text-[#64748B]">{new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short" }).format(new Date(episode.visit_date))}</time>
                </Link>
              ))}
            </div>
          ) : (
            <p className="mt-3 rounded-2xl bg-[#F8FBFE] p-3 text-xs text-[#64748B]">No consultations saved yet.</p>
          )}
        </section>

        <section className="rounded-[26px] border border-white bg-white p-4 shadow-[0_8px_24px_rgba(108,164,222,0.12)]">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold">Documents &amp; prescriptions</h2>
            <span className="text-[10px] font-medium text-[#64748B]">{documents.length} saved</span>
          </div>
          {documents.length ? (
            <div className="mt-3 grid grid-cols-2 gap-2">
              {documents.map((document) => (
                <button key={document.id} type="button" onClick={() => setSelectedDocument(document)} className="min-h-24 rounded-2xl bg-[#F8FBFE] p-3 text-left transition hover:bg-[#EEF5FC]">
                  <span className="grid h-8 w-8 place-items-center rounded-xl bg-white text-[#397BB8]"><FileText size={16} /></span>
                  <span className="mt-2 block text-[11px] font-bold capitalize">{document.doc_type.replaceAll("_", " ")}</span>
                  <span className="mt-1 block text-[10px] text-[#64748B]">{new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(document.captured_at))}</span>
                  {(document.doctor_name || document.clinic_location) && <span className="mt-1 block truncate text-[9px] text-[#64748B]">{[document.doctor_name, document.clinic_location].filter(Boolean).join(" · ")}</span>}
                </button>
              ))}
            </div>
          ) : (
            <p className="mt-3 rounded-2xl bg-[#F8FBFE] p-3 text-xs text-[#64748B]">No documents uploaded yet.</p>
          )}
        </section>

        </div>
      </div>

      <DocumentUploadSheet
        eventId={event.id}
        open={uploadOpen}
        hideTrigger
        onClose={() => setUploadOpen(false)}
        defaultDoctorName={event.primary_doctor_name}
        defaultClinicLocation={event.primary_clinic_location}
      />
      <DocumentDetailModal document={selectedDocument} onClose={() => setSelectedDocument(null)} />
    </main>
  );
}
