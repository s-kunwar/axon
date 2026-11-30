"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
// [PROD_AUTH] import { createClient } from "@/lib/supabase/client";
import CircularActionBadge from "@/components/ui/CircularActionBadge";
import { LOCAL_DATA_MODE } from "@/lib/demo-config";

export default function GoogleSignInButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function launchDemo() {
    setLoading(true);
    setError(null);
    // [PROD_AUTH] Restore live Supabase Google authentication by uncommenting:
    // const supabase = createClient();
    // const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? window.location.origin;
    // const { error: authError } = await supabase.auth.signInWithOAuth({
    //   provider: "google",
    //   options: { redirectTo: `${siteUrl}/auth/callback` },
    // });
    // if (authError) setError(authError.message);
    // return;
    try {
      if (!LOCAL_DATA_MODE) throw new Error("Enable the [PROD_AUTH] block to use Google sign-in.");
      router.push("/dashboard");
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : "Unable to start the demo.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-center">
      <CircularActionBadge
        onClick={() => void launchDemo()}
        loading={loading}
        ariaLabel="Launch live demo"
        label="LAUNCH LIVE DEMO • LAUNCH LIVE DEMO •"
      />
      <p className="mt-3 text-xs font-medium text-white/90">Tap to launch the live demo</p>
      {error && <p className="mt-2 text-center text-sm text-[#B91C1C]" role="alert">{error}</p>}
    </div>
  );
}
