"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import CircularActionBadge from "@/components/ui/CircularActionBadge";

export default function GoogleSignInButton() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn() {
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? window.location.origin;
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${siteUrl}/auth/callback` },
      });
      if (authError) setError(authError.message);
    } catch {
      setError("Unable to start Google sign-in.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-center">
      <CircularActionBadge
        onClick={() => void signIn()}
        loading={loading}
        ariaLabel="Continue with Google"
        label="SIGN IN WITH GOOGLE • SIGN IN WITH GOOGLE •"
      />
      <p className="mt-3 text-xs font-medium text-white/90">Tap to continue with Google</p>
      {error && <p className="mt-2 text-center text-sm text-[#B91C1C]" role="alert">{error}</p>}
    </div>
  );
}
