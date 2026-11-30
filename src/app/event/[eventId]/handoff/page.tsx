import DoctorHandoffClient from "@/components/DoctorHandoffClient";

export default async function HandoffPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;

  // [PROD_AUTH_START] Route protection is restored in src/lib/supabase/middleware.ts.
  // const supabase = await createClient();
  // const { data: { user } } = await supabase.auth.getUser();
  // if (!user) redirect("/");
  // [PROD_AUTH_END]

  return <DoctorHandoffClient eventId={eventId} />;
}
