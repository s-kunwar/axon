import { Activity, LogOut, Wifi } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import type { HealthEvent, PatientProfile } from "@/types/clinical";
import ConditionCard from "@/components/ConditionCard";
import NewEventModal from "@/components/NewEventModal";
import PatientProfileSheet from "@/components/PatientProfileSheet";
import MedicalIllustration3D from "@/components/ui/MedicalIllustration3D";
import { createHealthEvent, upsertPatientProfile } from "./actions";
import { signOut } from "./sign-out-action";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const firstName =
    userData.user?.user_metadata?.full_name?.toString().split(" ")[0] ??
    userData.user?.email?.split("@")[0] ??
    "there";

  const profileQuery = userData.user
    ? supabase.from("patient_profiles").select("*").eq("user_id", userData.user.id).maybeSingle()
    : Promise.resolve({ data: null, error: null });
  const [{ data: events, error }, { data: profileData, error: profileError }] = await Promise.all([
    supabase.from("health_events").select("*").order("last_visit_at", { ascending: false }),
    profileQuery,
  ]);

  const healthEvents = (events ?? []) as HealthEvent[];
  const profile = (profileData ?? null) as PatientProfile | null;

  return (
    <main className="flex min-h-dvh w-full flex-col bg-[#EEF5FC] text-[#0F172A]">
      <header className="relative overflow-hidden rounded-b-[32px] bg-gradient-to-b from-[#6CA4DE] to-[#84B5E6] px-5 pb-8 pt-6 text-white">
        <MedicalIllustration3D variant="clinical-report" className="pointer-events-none absolute -right-7 top-5 h-32 w-36 opacity-20" />
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold tracking-[-0.02em]">
            <Activity size={20} className="text-[#E2F87B]" />
            Axon
          </div>
          <div className="flex items-center gap-2">
            <span className="flex h-8 items-center gap-1.5 rounded-full border border-white/20 bg-white/20 px-2.5 text-[10px] font-semibold text-white backdrop-blur-md">
              <Wifi size={12} /> Offline Ready
            </span>
            <form action={signOut}>
              <button type="submit" className="grid h-9 w-9 place-items-center rounded-full bg-white/20 text-white transition hover:bg-white/30" aria-label="Sign out">
                <LogOut size={16} />
              </button>
            </form>
          </div>
        </div>
        <div className="relative z-10 mt-7">
          <h1 className="text-3xl font-medium tracking-[-0.02em] leading-[1.08]">Hi, {firstName}</h1>
          <p className="mt-2 text-sm text-white/85">Your Health Timelines</p>
          <PatientProfileSheet
            profile={profile}
            fullName={profile?.full_name ?? userData.user?.user_metadata?.full_name?.toString() ?? null}
            saveProfile={upsertPatientProfile}
          />
        </div>
      </header>

      <section className="relative z-10 -mt-4 flex-1 space-y-3 px-4 pb-28 pt-2" aria-label="Health events">
        {profileError && (
          <div className="rounded-[26px] border border-[#FECACA] bg-white p-4 text-sm text-[#991B1B] shadow-sm" role="alert">
            Patient safety details could not be loaded: {profileError.message}
          </div>
        )}
        {error ? (
          <div className="rounded-[26px] border border-white bg-white p-4 text-sm text-[#991B1B] shadow-[0_8px_24px_rgba(108,164,222,0.12)]" role="alert">
            Your health events could not be loaded. Please refresh and try again.
          </div>
        ) : healthEvents.length === 0 ? (
          <div className="rounded-[26px] border border-white bg-white p-5 text-center shadow-[0_8px_24px_rgba(108,164,222,0.12)]">
            <p className="text-sm leading-6 text-[#475569]">
              No health events yet. Tap below before your next doctor visit to keep every diagnosis and prescription organized.
            </p>
          </div>
        ) : (
          healthEvents.map((event) => <ConditionCard key={event.id} event={event} />)
        )}
      </section>

      <NewEventModal createEvent={createHealthEvent} />
    </main>
  );
}
