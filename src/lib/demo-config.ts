/**
 * Set DEMO_MODE = false and uncomment the [PROD_AUTH] blocks in middleware.ts, page.tsx, GoogleSignInButton.tsx, and API routes to restore live Supabase Google authentication.
 */
export const DEMO_MODE = true;

export const hasSupabaseEnv = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim(),
);

export const LOCAL_DATA_MODE = DEMO_MODE || !hasSupabaseEnv;

export const DEMO_USER_ID = "00000000-0000-0000-0000-00000000d3m0";

export const DEMO_USER_NAME = "Suraj";
