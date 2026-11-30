import { NextResponse, type NextRequest } from "next/server";
import { DEMO_MODE } from "@/lib/demo-config";
const hasSupabaseEnv = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim(),
);
// [PROD_AUTH_START]
// import { updateSession } from "@/lib/supabase/middleware";
// [PROD_AUTH_END]

export async function proxy(request: NextRequest) {
  if (DEMO_MODE || !hasSupabaseEnv) {
    return NextResponse.next({ request });
  }

  // [PROD_AUTH_START]
  // const sessionResponse = await updateSession(request);
  // if (sessionResponse.status === 307 || sessionResponse.status === 308) {
  //   return sessionResponse;
  // }
  // return sessionResponse;
  // [PROD_AUTH_END]

  return NextResponse.next({ request });
}

export const config = {
  matcher: ["/", "/dashboard", "/event/:path*", "/api/:path*"],
};
