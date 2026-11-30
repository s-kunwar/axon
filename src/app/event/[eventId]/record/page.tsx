import RecordWorkspaceClient from "./RecordWorkspaceClient";

export default async function RecordPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;

  // [PROD_AUTH_START] Route protection is restored in src/lib/supabase/middleware.ts.
  // const supabase = await createClient();
  // const { data: event } = await supabase
  //   .from("health_events")
  //   .select("id")
  //   .eq("id", eventId)
  //   .single();
  // if (!event) redirect("/dashboard");
  // [PROD_AUTH_END]

  return <RecordWorkspaceClient eventId={eventId} />;
}
