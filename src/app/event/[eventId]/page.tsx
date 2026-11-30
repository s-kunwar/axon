import EventWorkspaceClient from "@/components/EventWorkspaceClient";

export default async function EventPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ upload?: string }>;
}) {
  const [{ eventId }, { upload }] = await Promise.all([params, searchParams]);

  // [PROD_AUTH_START] Route protection is restored in src/lib/supabase/middleware.ts.
  // const supabase = await createClient();
  // const { data: { user } } = await supabase.auth.getUser();
  // if (!user) redirect("/");
  // [PROD_AUTH_END]

  return <EventWorkspaceClient eventId={eventId} initialUploadOpen={upload === "true"} />;
}
