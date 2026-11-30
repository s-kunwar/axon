import { FileText, HeartPulse, Mic, Stethoscope } from "lucide-react";
import OrganicSquircleCard from "@/components/ui/OrganicSquircleCard";
import MedicalIllustration3D from "@/components/ui/MedicalIllustration3D";
import GoogleSignInButton from "@/components/GoogleSignInButton";
import { DEMO_MODE } from "@/lib/demo-config";

export default async function LandingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;

  return (
    <main className="relative flex min-h-dvh w-full flex-col overflow-hidden bg-gradient-to-b from-[#6CA4DE] via-[#7AB0E4] to-[#8ABAE8] px-6 pb-7 text-white">
      <header className="relative z-10 flex items-center justify-between pt-7">
        <div className="flex items-center gap-2.5">
          <HeartPulse size={25} strokeWidth={1.7} className="text-[#E2F87B]" aria-hidden="true" />
          <span className="text-lg font-semibold tracking-[-0.03em]">Axon</span>
        </div>
        <span className="flex w-5 flex-col gap-[5px]" aria-hidden="true">
          <span className="h-[1.5px] w-5 rounded-full bg-white/80" />
          <span className="ml-auto h-[1.5px] w-3 rounded-full bg-white/80" />
        </span>
      </header>

      {DEMO_MODE && (
        <div className="relative z-10 mt-3 flex justify-center">
          <span className="rounded-full border border-white/35 bg-white/15 px-3 py-1.5 text-[10px] font-semibold tracking-[0.02em] text-white backdrop-blur-md">
            Judge Demo Mode
          </span>
        </div>
      )}

      <section className="relative mt-8 text-center">
        <h1 className="relative z-10 mx-auto max-w-[360px] text-[40px] font-medium leading-[1.06] tracking-[-0.03em]">
          Your Doctor&apos;s Reasoning, Remembered
        </h1>
        <div className="relative -mt-5 h-[245px] text-white">
          <MedicalIllustration3D
            variant="landing-hero"
            className="absolute inset-0 h-full w-full animate-[float_7s_ease-in-out_infinite] drop-shadow-[0_20px_28px_rgba(27,71,122,0.12)]"
          />
          <span className="absolute left-1/2 top-[48%] grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/35 bg-white/10 text-[#E2F87B] backdrop-blur-sm">
            <HeartPulse size={31} strokeWidth={1.5} />
          </span>
        </div>
        <p className="mx-auto -mt-1 max-w-[330px] text-[14px] leading-6 text-white/85">
          Capture verbal explanations, decode prescriptions, and brief your next doctor in 60 seconds.
        </p>
      </section>

      <section className="mt-7 grid grid-cols-2 gap-3" aria-label="Privacy and care process">
        <OrganicSquircleCard className="min-h-[124px] border border-white/50 p-4">
          <p className="text-2xl font-bold tracking-[-0.03em] text-[#6CA4DE]">100%</p>
          <p className="mt-1 text-[12px] font-medium leading-[1.35] text-[#475569]">
            Encrypted &amp; Offline Ready
          </p>
          <span className="mt-3 block h-1 w-10 rounded-full bg-[#E2F87B]" />
        </OrganicSquircleCard>
        <OrganicSquircleCard className="min-h-[124px] border border-white/50 p-4">
          <div className="flex items-center">
            {[Mic, FileText, Stethoscope].map((Icon, index) => (
              <span
                key={index}
                className={`grid h-8 w-8 place-items-center rounded-full border-2 border-white bg-[#EEF5FC] text-[#4A89CC] ${index ? "-ml-2" : ""}`}
              >
                <Icon size={14} />
              </span>
            ))}
          </div>
          <p className="mt-2 text-sm font-bold text-[#6CA4DE]">3-Step</p>
          <p className="text-[11px] font-medium leading-[1.35] text-[#475569]">Zero-Jargon Care Loop</p>
        </OrganicSquircleCard>
      </section>

      <div className="mt-auto flex flex-col items-center pt-7">
        {params.error === "auth_failed" && (
          <p className="mb-3 text-center text-sm font-medium text-white" role="alert">
            Sign-in could not be completed. Please try again.
          </p>
        )}
        {/* // [PROD_AUTH] Restore above the demo handler in GoogleSignInButton.tsx.
            // const supabase = createClient();
            // const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? window.location.origin;
            // await supabase.auth.signInWithOAuth({
            //   provider: "google",
            //   options: { redirectTo: `${siteUrl}/auth/callback` },
            // }); */}
        <GoogleSignInButton />
      </div>
      <span className="sr-only">Your health history, clearly understood and ready to share.</span>
    </main>
  );
}
