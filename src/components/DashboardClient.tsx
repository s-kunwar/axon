"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Activity, CalendarDays, Pill, ShieldCheck } from "lucide-react";
import ConditionCard from "@/components/ConditionCard";
import NewEventModal from "@/components/NewEventModal";
import PatientProfileSheet from "@/components/PatientProfileSheet";
import { DEMO_USER_NAME, LOCAL_DATA_MODE } from "@/lib/demo-config";
import {
  asGraph,
  createEvent,
  loadClinicSnapshot,
  savePatientProfile,
  type ClinicSnapshot,
} from "@/lib/data-store";
import { formatReviewCountdown } from "@/lib/schemas";
import type { PatientProfileInput } from "@/lib/schemas";

function isActive(event: ClinicSnapshot["events"][number]) {
  return event.status === "meds_ongoing" || event.status === "revisit_scheduled";
}

export default function DashboardClient() {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<ClinicSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setSnapshot(await loadClinicSnapshot());
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Your health timelines could not be loaded.");
    }
  }, []);

  useEffect(() => {
    let active = true;
    loadClinicSnapshot().then((result) => {
      if (!active) return;
      setSnapshot(result);
      setError(null);
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : "Your health timelines could not be loaded.");
    });
    return () => { active = false; };
  }, []);

  const activeEvents = useMemo(() => (snapshot?.events ?? []).filter(isActive), [snapshot]);
  const activeMedicationCount = useMemo(
    () => (snapshot?.episodes ?? []).reduce((count, episode) => (
      count + asGraph(episode.reasoning_graph).medications.filter((medication) => medication.status === "taking_now").length
    ), 0),
    [snapshot],
  );
  const upcomingReview = useMemo(() => activeEvents
    .filter((event) => event.next_review_date)
    .sort((a, b) => new Date(a.next_review_date!).getTime() - new Date(b.next_review_date!).getTime())[0] ?? null, [activeEvents]);
  const reviewLabel = upcomingReview
    ? formatReviewCountdown(upcomingReview.next_review_date, upcomingReview.revisit_in_days) ?? "Scheduled"
    : "None scheduled";
  const firstName = LOCAL_DATA_MODE
    ? DEMO_USER_NAME.split(" ")[0]
    : snapshot?.profile?.full_name?.split(" ")[0] || "there";

  async function saveProfile(input: PatientProfileInput) {
    const result = await savePatientProfile(input);
    if (result.ok) await refresh();
    return result;
  }

  return (
    <main className="min-h-dvh w-full bg-[#EEF5FC] px-4 py-6 text-[#0F172A] sm:px-6 lg:px-10 lg:py-9">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-medium text-[#64748B]">Good to see you, {firstName}</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em] text-[#0F172A] sm:text-4xl">Health Timelines</h1>
          </div>
          <NewEventModal
            fixedTrigger={false}
            createEvent={async (input) => {
              const result = await createEvent(input);
              if (result.ok) router.push(`/event/${result.id}`);
              return result;
            }}
          />
        </header>

        <section className="mt-5 flex flex-col gap-3 rounded-[22px] border border-[#DCE8F5] bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5" aria-label="Patient safety baseline">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[#EEF5FC] text-[#397BB8]"><ShieldCheck size={19} /></span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#0F172A]">Patient Safety Baseline</p>
              <p className="mt-1 text-xs leading-5 text-[#64748B]">
                Age {snapshot?.profile?.age ?? "not recorded"} · {snapshot?.profile?.biological_sex ?? "Sex not recorded"} · Known allergies: {snapshot?.profile?.drug_allergies?.length ? snapshot.profile.drug_allergies.join(", ") : "None recorded"}
              </p>
            </div>
          </div>
          <PatientProfileSheet
            key={JSON.stringify(snapshot?.profile ?? null)}
            profile={snapshot?.profile ?? null}
            fullName={snapshot?.profile?.full_name ?? (LOCAL_DATA_MODE ? DEMO_USER_NAME : null)}
            saveProfile={saveProfile}
            triggerClassName="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-full border border-[#DCE8F5] bg-[#F8FBFE] px-4 text-xs font-semibold text-[#397BB8] transition hover:bg-[#EEF5FC]"
          />
        </section>

        <section className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3" aria-label="Health summary">
          <article className="rounded-[22px] border border-[#DCE8F5] bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#64748B]">Active Conditions</p>
              <Activity size={18} className="text-[#397BB8]" />
            </div>
            <p className="mt-3 text-3xl font-bold tracking-[-0.03em]">{activeEvents.length}</p>
            <p className="mt-1 text-xs text-[#64748B]">Ongoing treatment or scheduled review</p>
          </article>
          <article className="rounded-[22px] border border-[#DCE8F5] bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#64748B]">Active Medications</p>
              <Pill size={18} className="text-[#397BB8]" />
            </div>
            <p className="mt-3 text-3xl font-bold tracking-[-0.03em]">{activeMedicationCount}</p>
            <p className="mt-1 text-xs text-[#64748B]">Marked as currently taking</p>
          </article>
          <article className="rounded-[22px] border border-[#DCE8F5] bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#64748B]">Upcoming Reviews</p>
              <CalendarDays size={18} className="text-[#397BB8]" />
            </div>
            <p className="mt-3 truncate text-xl font-bold tracking-[-0.03em]">{reviewLabel}</p>
            <p className="mt-1 truncate text-xs text-[#64748B]">{upcomingReview?.title ?? "No review is scheduled"}</p>
          </article>
        </section>

        <section className="mt-8" aria-label="Health events">
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold tracking-[-0.02em]">Your conditions</h2>
              <p className="mt-1 text-xs text-[#64748B]">Visits, treatment plans, documents, and follow-ups in one timeline.</p>
            </div>
            {snapshot && <span className="text-xs font-medium text-[#64748B]">{snapshot.events.length} {snapshot.events.length === 1 ? "timeline" : "timelines"}</span>}
          </div>
          {error && <div className="mb-4 rounded-2xl border border-[#FECACA] bg-white p-4 text-sm text-[#991B1B]" role="alert">{error}</div>}
          {!snapshot && !error ? (
            <div className="rounded-[24px] border border-[#DCE8F5] bg-white p-6 text-center text-sm text-[#64748B]">Loading your health timelines…</div>
          ) : snapshot?.events.length === 0 ? (
            <div className="rounded-[24px] border border-[#DCE8F5] bg-white p-6 text-center">
              <p className="text-sm leading-6 text-[#475569]">No health events yet. Create a timeline before your next visit to keep diagnoses, prescriptions, and follow-up plans together.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {snapshot?.events.map((event) => <ConditionCard key={event.id} event={event} />)}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
