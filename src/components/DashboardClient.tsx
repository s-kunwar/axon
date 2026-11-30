"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Activity, LogOut, RotateCcw, Wifi } from "lucide-react";
import ConditionCard from "@/components/ConditionCard";
import NewEventModal from "@/components/NewEventModal";
import PatientProfileSheet from "@/components/PatientProfileSheet";
import MedicalIllustration3D from "@/components/ui/MedicalIllustration3D";
import { createClient } from "@/lib/supabase/client";
import { DEMO_USER_NAME, LOCAL_DATA_MODE } from "@/lib/demo-config";
import {
  createEvent,
  loadClinicSnapshot,
  resetDemoData,
  savePatientProfile,
  type ClinicSnapshot,
} from "@/lib/data-store";

export default function DashboardClient() {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<ClinicSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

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

  async function resetData() {
    setResetting(true);
    try {
      await resetDemoData();
      await refresh();
    } catch {
      setError("Demo data could not be reset. Please try again.");
    } finally {
      setResetting(false);
    }
  }

  async function signOut() {
    if (!LOCAL_DATA_MODE) await createClient().auth.signOut();
    router.push("/");
  }

  const firstName = LOCAL_DATA_MODE
    ? DEMO_USER_NAME
    : snapshot?.profile?.full_name?.split(" ")[0] || "there";

  return (
    <main className="flex min-h-dvh w-full flex-col bg-[#EEF5FC] text-[#0F172A]">
      <header className="relative overflow-hidden rounded-b-[32px] bg-gradient-to-b from-[#6CA4DE] to-[#84B5E6] px-5 pb-8 pt-6 text-white">
        <MedicalIllustration3D variant="clinical-report" className="pointer-events-none absolute -right-7 top-5 h-32 w-36 opacity-20" />
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold tracking-[-0.02em]">
            <Activity size={20} className="text-[#E2F87B]" />
            Axon
          </div>
          <div className="flex items-center gap-2">
            <span className="flex h-8 items-center gap-1.5 rounded-full border border-white/20 bg-white/20 px-2.5 text-[10px] font-semibold text-white backdrop-blur-md">
              <Wifi size={12} /> Offline Ready
            </span>
            {LOCAL_DATA_MODE && (
              <button
                type="button"
                onClick={() => void resetData()}
                disabled={resetting}
                className="flex h-8 items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-2.5 text-[10px] font-semibold text-white backdrop-blur-md transition hover:bg-white/25 disabled:opacity-60"
              >
                <RotateCcw size={12} /> {resetting ? "Resetting…" : "Reset Demo Data"}
              </button>
            )}
            {!LOCAL_DATA_MODE && (
              <button type="button" onClick={() => void signOut()} className="grid h-9 w-9 place-items-center rounded-full bg-white/20 text-white transition hover:bg-white/30" aria-label="Sign out">
                <LogOut size={16} />
              </button>
            )}
          </div>
        </div>
        <div className="relative z-10 mt-7">
          <h1 className="text-3xl font-medium leading-[1.08] tracking-[-0.02em]">Hi, {firstName}</h1>
          <p className="mt-2 text-sm text-white/85">Your Health Timelines</p>
          <PatientProfileSheet
            profile={snapshot?.profile ?? null}
            fullName={snapshot?.profile?.full_name ?? (LOCAL_DATA_MODE ? DEMO_USER_NAME : null)}
            saveProfile={savePatientProfile}
          />
        </div>
      </header>

      <section className="relative z-10 -mt-4 flex-1 space-y-3 px-4 pb-28 pt-2" aria-label="Health events">
        {error && (
          <div className="rounded-[26px] border border-[#FECACA] bg-white p-4 text-sm text-[#991B1B] shadow-sm" role="alert">
            {error}
          </div>
        )}
        {!snapshot && !error ? (
          <div className="rounded-[26px] border border-white bg-white p-5 text-center text-xs text-[#64748B] shadow-sm">
            Loading your health timelines…
          </div>
        ) : snapshot?.events.length === 0 ? (
          <div className="rounded-[26px] border border-white bg-white p-5 text-center shadow-[0_8px_24px_rgba(108,164,222,0.12)]">
            <p className="text-sm leading-6 text-[#475569]">
              No health events yet. Tap below before your next doctor visit to keep every diagnosis and prescription organized.
            </p>
          </div>
        ) : (
          snapshot?.events.map((event) => <ConditionCard key={event.id} event={event} />)
        )}
      </section>

      <NewEventModal
        createEvent={async (input) => {
          const result = await createEvent(input);
          if (result.ok) router.push(`/event/${result.id}`);
          return result;
        }}
      />
    </main>
  );
}
