"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, LoaderCircle } from "lucide-react";
import { DEMO_MODE } from "@/lib/demo-config";
import { createClient } from "@/lib/supabase/client";

export default function GoogleSignInButton({
  label = "Open Workspace",
  className = "",
}: {
  label?: string;
  className?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openWorkspace() {
    setLoading(true);
    setError(null);
    try {
      if (DEMO_MODE) {
        router.push("/dashboard");
        return;
      }

      const supabase = createClient();
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? window.location.origin;
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${siteUrl}/auth/callback` },
      });
      if (authError) throw authError;
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : "The workspace could not be opened.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-start">
      <button
        type="button"
        onClick={() => void openWorkspace()}
        disabled={loading}
        className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#E2F87B] px-5 py-2.5 text-sm font-semibold text-[#0F172A] shadow-sm transition hover:bg-[#D4EE5E] disabled:cursor-wait disabled:opacity-70 ${className}`}
      >
        {loading ? <LoaderCircle size={17} className="animate-spin" /> : <>{label}<ArrowUpRight size={17} /></>}
      </button>
      {error && <p className="mt-2 text-sm text-[#991B1B]" role="alert">{error}</p>}
    </div>
  );
}
