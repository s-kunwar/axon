import Link from "next/link";
import { ArrowUpRight, HeartPulse, LockKeyhole, Stethoscope } from "lucide-react";
import GoogleSignInButton from "@/components/GoogleSignInButton";
import LandingProductPreview from "@/components/LandingProductPreview";
import { DEMO_MODE } from "@/lib/demo-config";

const productSteps = [
  {
    number: "01",
    title: "Passive In-Consult Capture",
    description: "Capture Hinglish or English visits with real-time tracking for diagnosis, alternatives, medication rationale, recovery, and red flags.",
    icon: HeartPulse,
  },
  {
    number: "02",
    title: "Dual-Lens Translation",
    description: "Give patients a jargon decoder and clinicians a concise, evidence-linked clinical view.",
    icon: LockKeyhole,
  },
  {
    number: "03",
    title: "Grounded Doctor Handoff",
    description: "Share a 60-second handoff with voice or text history Q&A, then keep plan changes visible in the timeline.",
    icon: Stethoscope,
  },
];

export default async function LandingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;

  return (
    <main className="min-h-dvh overflow-hidden bg-[#EEF5FC] text-[#0F172A]">
      <div className="bg-gradient-to-b from-[#6CA4DE] via-[#7EB1E5] to-[#EEF5FC]">
        <header className="sticky top-0 z-30 border-b border-white/15 bg-[#6CA4DE]/80 px-5 backdrop-blur-xl">
          <nav className="mx-auto flex min-h-[72px] max-w-7xl items-center justify-between gap-4" aria-label="Main navigation">
            <Link href="/" className="flex shrink-0 items-center gap-2.5 text-white">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-white/15"><HeartPulse size={22} className="text-[#E2F87B]" /></span>
              <span className="text-xl font-bold tracking-[-0.03em]">Axon</span>
              {DEMO_MODE && <span className="hidden rounded-full border border-white/25 bg-white/10 px-2.5 py-1 text-[10px] font-medium text-white/90 sm:inline-flex">Interactive Sandbox</span>}
            </Link>
            <div className="hidden items-center gap-7 text-sm font-medium text-white/90 md:flex">
              <a href="#how-it-works" className="transition hover:text-white">How It Works</a>
              <a href="#clinical-handoff" className="transition hover:text-white">Clinical Handoff</a>
              <a href="#privacy-offline" className="transition hover:text-white">Privacy &amp; Offline</a>
            </div>
            <GoogleSignInButton className="min-h-10 px-4 py-2 text-xs sm:text-sm" />
          </nav>
        </header>

        <section className="mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-12 sm:px-8 sm:pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:px-10 lg:pb-28 lg:pt-20">
          <div className="relative z-10">
            <span className="inline-flex rounded-full border border-white/25 bg-white/15 px-3 py-1.5 text-[10px] font-bold tracking-[0.11em] text-white backdrop-blur-md">CLINICAL MEMORY &amp; HANDOFF LEDGER</span>
            <h1 className="mt-6 max-w-2xl text-4xl font-semibold leading-[1.05] tracking-[-0.03em] text-white sm:text-5xl lg:text-[56px]">
              Every Doctor&apos;s Reasoning, Preserved.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-white/90 sm:text-lg">
              Turn 4-minute outpatient visits, Hinglish explanations, and handwritten prescriptions into a 60-second clinical brief for your next doctor.
            </p>
            {params.error === "auth_failed" && <p className="mt-3 text-sm font-medium text-white" role="alert">Sign-in could not be completed. Please try again.</p>}
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <GoogleSignInButton label="Explore Live Workspace" />
              <Link href="/event/11111111-1111-4111-8111-111111111111/handoff" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/40 bg-white/15 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/25">
                See Doctor Handoff View <ArrowUpRight size={16} />
              </Link>
            </div>
            <div className="mt-10 grid max-w-xl grid-cols-3 gap-3 border-t border-white/25 pt-5">
              {[["2–6 min", "OPD visit context"], ["60 sec", "Specialist handoff"], ["Local-first", "Private timeline"]].map(([value, label]) => (
                <div key={label}>
                  <p className="text-lg font-bold tracking-[-0.02em] text-white sm:text-xl">{value}</p>
                  <p className="mt-1 text-[10px] leading-4 text-white/75 sm:text-xs">{label}</p>
                </div>
              ))}
            </div>
          </div>
          <div id="clinical-handoff" className="relative py-10 lg:py-12">
            <LandingProductPreview />
          </div>
        </section>
      </div>

      <section id="how-it-works" className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-20">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#397BB8]">A more continuous care story</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#0F172A] sm:text-4xl">From a short visit to a useful next step.</h2>
        </div>
        <div className="mt-9 grid gap-4 md:grid-cols-3">
          {productSteps.map(({ number, title, description, icon: Icon }) => (
            <article key={number} className="rounded-[26px] border border-[#DCE8F5] bg-white p-6 shadow-sm sm:p-7">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[#6CA4DE]">{number}</span>
                <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#EEF5FC] text-[#397BB8]"><Icon size={19} /></span>
              </div>
              <h3 className="mt-5 text-lg font-semibold text-[#0F172A]">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-[#64748B]">{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="privacy-offline" className="px-5 pb-16 sm:px-8 lg:pb-20">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-6 rounded-[28px] border border-[#DCE8F5] bg-white p-6 sm:p-8 lg:flex-row lg:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#397BB8]">Built for continuity</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-[-0.03em]">A patient-owned timeline that travels with you.</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#64748B]">Keep visit notes and handoff details together, with local browser storage available when a network connection is not.</p>
          </div>
          <GoogleSignInButton label="Explore the workspace" className="shrink-0" />
        </div>
      </section>

      <footer className="border-t border-[#DCE8F5] bg-white px-5 py-6 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 text-xs text-[#64748B] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 font-semibold text-[#0F172A]"><HeartPulse size={17} className="text-[#397BB8]" /> Axon <span className="font-normal text-[#64748B]">· Local-first clinical memory</span></div>
          <a href="https://github.com/s-kunwar/axon/blob/main/LICENSE" className="inline-flex items-center gap-1 font-medium text-[#397BB8] hover:underline">MIT Open-Source <ArrowUpRight size={13} /></a>
        </div>
      </footer>
    </main>
  );
}
