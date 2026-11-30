import { NextResponse, type NextRequest } from "next/server";
import { DEMO_MODE } from "@/lib/demo-config";
const hasSupabaseEnv = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim(),
);
// [PROD_AUTH_START]
// import { createServerClient } from "@supabase/ssr";
// [PROD_AUTH_END]

export async function updateSession(request: NextRequest) {
  if (DEMO_MODE || !hasSupabaseEnv) {
    return NextResponse.next({ request });
  }

  // [PROD_AUTH_START]
  // let response = NextResponse.next({ request });
  //
  // const supabase = createServerClient(
  //   process.env.NEXT_PUBLIC_SUPABASE_URL!,
  //   process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  //   {
  //     cookies: {
  //       getAll() {
  //         return request.cookies.getAll();
  //       },
  //       setAll(cookiesToSet) {
  //         cookiesToSet.forEach(({ name, value }) =>
  //           request.cookies.set(name, value),
  //         );
  //         response = NextResponse.next({ request });
  //         cookiesToSet.forEach(({ name, value, options }) =>
  //           response.cookies.set(name, value, options),
  //         );
  //       },
  //     },
  //   },
  // );
  //
  // await supabase.auth.getSession();
  //
  // const {
  //   data: { user },
  // } = await supabase.auth.getUser();
  //
  // const pathname = request.nextUrl.pathname;
  // if (!user && (pathname === "/dashboard" || pathname.startsWith("/event/"))) {
  //   const url = request.nextUrl.clone();
  //   url.pathname = "/";
  //   url.search = "";
  //   return NextResponse.redirect(url);
  // }
  //
  // if (user && pathname === "/") {
  //   const url = request.nextUrl.clone();
  //   url.pathname = "/dashboard";
  //   url.search = "";
  //   return NextResponse.redirect(url);
  // }
  //
  // return response;
  // [PROD_AUTH_END]

  return NextResponse.next({ request });
}
