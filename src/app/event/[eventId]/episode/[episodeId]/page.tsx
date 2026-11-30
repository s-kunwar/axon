import EpisodeWorkspaceClient from "./EpisodeWorkspaceClient";

export default async function EpisodePage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string; episodeId: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const [{ eventId, episodeId }, { t }] = await Promise.all([params, searchParams]);

  // [PROD_AUTH_START] Route protection is restored in src/lib/supabase/middleware.ts.
  // const supabase = await createClient();
  // const { data: episode } = await supabase
  //   .from("clinical_episodes")
  //   .select("id")
  //   .eq("id", episodeId)
  //   .eq("event_id", eventId)
  //   .single();
  // if (!episode) redirect(`/event/${eventId}`);
  // [PROD_AUTH_END]

  return (
    <EpisodeWorkspaceClient
      eventId={eventId}
      episodeId={episodeId}
      initialSeekSeconds={t && Number.isFinite(Number(t)) ? Math.max(0, Number(t)) : null}
    />
  );
}
