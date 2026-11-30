import { createBrowserClient } from "@supabase/ssr";

const hasSupabaseEnv = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim(),
);

export function createClient() {
  return createBrowserClient(
    hasSupabaseEnv ? process.env.NEXT_PUBLIC_SUPABASE_URL!.trim() : "https://placeholder.supabase.co",
    hasSupabaseEnv ? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!.trim() : "placeholder-anon-key",
  );
}
