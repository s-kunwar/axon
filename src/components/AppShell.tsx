"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  ChevronRight,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  RotateCcw,
  ShieldCheck,
  Wifi,
  WifiOff,
} from "lucide-react";
import PatientProfileSheet from "@/components/PatientProfileSheet";
import { DEMO_MODE, DEMO_USER_NAME, LOCAL_DATA_MODE } from "@/lib/demo-config";
import {
  loadClinicSnapshot,
  resetDemoData,
  savePatientProfile,
  type ClinicSnapshot,
} from "@/lib/data-store";
import { createClient } from "@/lib/supabase/client";
import type { HealthEvent } from "@/types/clinical";

function isActiveCondition(event: HealthEvent) {
  return event.status === "meds_ongoing" || event.status === "revisit_scheduled";
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<ClinicSnapshot | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [online, setOnline] = useState(true);
  const [resetting, setResetting] = useState(false);
  const [utilityError, setUtilityError] = useState<string | null>(null);
  const isLanding = pathname === "/";
  const isImmersive = pathname.includes("/record") || pathname.includes("/handoff");

  const refreshSnapshot = useCallback(async () => {
    try {
      setSnapshot(await loadClinicSnapshot());
      setUtilityError(null);
    } catch (error) {
      setUtilityError(error instanceof Error ? error.message : "Workspace details could not be loaded.");
    }
  }, []);

  useEffect(() => {
    if (pathname === "/") return;
    let active = true;
    loadClinicSnapshot().then((result) => {
      if (active) setSnapshot(result);
    }).catch((error: unknown) => {
      if (active) setUtilityError(error instanceof Error ? error.message : "Workspace details could not be loaded.");
    });
    const updateOnline = () => setOnline(navigator.onLine);
    const onlineCheck = window.setTimeout(updateOnline, 0);
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      active = false;
      window.clearTimeout(onlineCheck);
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, [pathname]);

  async function resetWorkspace() {
    setResetting(true);
    setUtilityError(null);
    try {
      await resetDemoData();
      await refreshSnapshot();
    } catch (error) {
      setUtilityError(error instanceof Error ? error.message : "The sample workspace could not be reset.");
    } finally {
      setResetting(false);
    }
  }

  async function signOut() {
    try {
      const { error } = await createClient().auth.signOut();
      if (error) throw error;
      router.push("/");
    } catch (error) {
      setUtilityError(error instanceof Error ? error.message : "Sign out could not be completed.");
    }
  }

  async function saveProfile(input: Parameters<typeof savePatientProfile>[0]) {
    const result = await savePatientProfile(input);
    if (result.ok) await refreshSnapshot();
    return result;
  }

  if (isLanding) return <>{children}</>;

  const activeEvents = (snapshot?.events ?? []).filter(isActiveCondition);
  const initials = (snapshot?.profile?.full_name ?? DEMO_USER_NAME)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <div className="min-h-dvh bg-[#EEF5FC] lg:flex">
      <aside className="sticky top-0 hidden h-dvh w-[17rem] shrink-0 flex-col justify-between border-r border-[#DCE8F5] bg-white p-5 lg:flex">
        <div>
          <Link href="/dashboard" className="flex items-center gap-3" aria-label="Axon workspace home">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#EAF3FB] text-[#397BB8]">
              <Activity size={23} />
            </span>
            <span className="min-w-0">
              <span className="block text-xl font-bold tracking-[-0.03em] text-[#0F172A]">Axon</span>
              {DEMO_MODE && (
                <span className="mt-0.5 inline-flex items-center gap-1.5 text-[10px] font-medium text-[#64748B]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#4A89CC]" />
                  Interactive Sandbox
                </span>
              )}
            </span>
          </Link>

          <nav className="mt-9 space-y-1" aria-label="Primary navigation">
            <Link href="/dashboard" className="flex min-h-11 items-center gap-3 rounded-xl bg-[#EEF5FC] px-3 text-sm font-semibold text-[#397BB8]">
              <LayoutDashboard size={17} /> Health Timelines
            </Link>
            <button type="button" onClick={() => setProfileOpen(true)} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-[#475569] transition hover:bg-[#F5F9FD]">
              <ShieldCheck size={17} /> Patient Safety Profile
            </button>
          </nav>

          {activeEvents.length > 0 && (
            <div className="mt-8">
              <p className="px-3 text-[10px] font-bold uppercase tracking-[0.12em] text-[#94A3B8]">Active conditions</p>
              <nav className="mt-2 space-y-1" aria-label="Active conditions">
                {activeEvents.slice(0, 5).map((event) => (
                  <Link key={event.id} href={`/event/${event.id}`} className="flex min-h-10 items-center justify-between gap-2 rounded-xl px-3 text-xs font-medium text-[#475569] transition hover:bg-[#F5F9FD] hover:text-[#397BB8]">
                    <span className="truncate">{event.title}</span>
                    <ChevronRight size={14} className="shrink-0 text-[#94A3B8]" />
                  </Link>
                ))}
              </nav>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <div className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-[11px] font-semibold ${online ? "bg-[#ECFDF3] text-[#167A4A]" : "bg-[#EFF6FF] text-[#397BB8]"}`} role="status">
            {online ? <Wifi size={14} /> : <WifiOff size={14} />}
            {online ? "Online · Local data available offline" : "Offline · Local data available"}
          </div>
          {utilityError && <p className="px-1 text-[11px] leading-4 text-[#991B1B]" role="alert">{utilityError}</p>}
          {LOCAL_DATA_MODE && (
            <button type="button" onClick={() => void resetWorkspace()} disabled={resetting} className="flex min-h-10 w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-medium text-[#64748B] transition hover:bg-[#F5F9FD] hover:text-[#0F172A] disabled:opacity-50">
              <RotateCcw size={14} /> {resetting ? "Resetting workspace…" : "Reset Sample Workspace"}
            </button>
          )}
          {!LOCAL_DATA_MODE && (
            <button type="button" onClick={() => void signOut()} className="flex min-h-10 w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-medium text-[#64748B] transition hover:bg-[#F5F9FD] hover:text-[#0F172A]">
              <LogOut size={14} /> Sign Out
            </button>
          )}
          <div className="flex items-center gap-3 border-t border-[#E8EFF6] pt-4">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-[#EAF3FB] text-xs font-bold text-[#397BB8]">{initials || "A"}</span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#0F172A]">{snapshot?.profile?.full_name ?? DEMO_USER_NAME}</p>
              <p className="text-[10px] text-[#64748B]">{LOCAL_DATA_MODE ? "Personal workspace" : "Signed in"}</p>
            </div>
          </div>
        </div>
      </aside>

      <div className="min-h-dvh min-w-0 flex-1 lg:ml-0">
        {!isImmersive && (
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#DCE8F5] bg-[#EEF5FC]/90 px-4 backdrop-blur-xl lg:hidden">
            <Link href="/dashboard" className="flex items-center gap-2 text-sm font-bold tracking-[-0.02em] text-[#0F172A]">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-white text-[#397BB8] shadow-sm"><Activity size={17} /></span>
              Axon
            </Link>
            {DEMO_MODE && <span className="rounded-full border border-[#DCE8F5] bg-white px-2.5 py-1 text-[10px] font-semibold text-[#64748B]">Interactive Sandbox</span>}
          </header>
        )}
        <div className={`mx-auto w-full max-w-[100rem] min-w-0 ${isImmersive ? "" : "pb-24 lg:pb-0"}`}>
          {children}
        </div>
        {!isImmersive && (
          <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-2 border-t border-[#DCE8F5] bg-white/95 px-5 py-2.5 backdrop-blur-xl lg:hidden" aria-label="Mobile navigation">
            <Link href="/dashboard" className={`flex min-h-11 flex-col items-center justify-center gap-1 text-[10px] font-semibold ${pathname === "/dashboard" ? "text-[#397BB8]" : "text-[#64748B]"}`}>
              <LayoutDashboard size={17} /> Workspace
            </Link>
            <button type="button" onClick={() => setProfileOpen(true)} className="flex min-h-11 flex-col items-center justify-center gap-1 text-[10px] font-semibold text-[#64748B]">
              <HeartPulse size={17} /> Safety Profile
            </button>
          </nav>
        )}
      </div>

      <PatientProfileSheet
        key={JSON.stringify(snapshot?.profile ?? null)}
        profile={snapshot?.profile ?? null}
        fullName={snapshot?.profile?.full_name ?? (LOCAL_DATA_MODE ? DEMO_USER_NAME : null)}
        saveProfile={saveProfile}
        open={profileOpen}
        onOpenChange={setProfileOpen}
        hideTrigger
      />
    </div>
  );
}
