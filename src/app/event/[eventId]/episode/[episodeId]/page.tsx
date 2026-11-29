import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import EpisodeDetailClient from "./EpisodeDetailClient";

export default async function EpisodePage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string; episodeId: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const [{ eventId, episodeId }, { t }] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const { data: episode } = await supabase
    .from("clinical_episodes")
    .select("id,event_id,visit_date,capture_mode,visit_type,doctor_name,clinic_location,audio_storage_path,encrypted_transcript,reasoning_graph")
    .eq("id", episodeId)
    .eq("event_id", eventId)
    .single();

  if (!episode) redirect(`/event/${eventId}`);
  const { data: event } = await supabase
    .from("health_events")
    .select("title,specialty,next_review_date")
    .eq("id", eventId)
    .single();
  if (!event) redirect("/dashboard");

  return (
    <EpisodeDetailClient
      eventId={eventId}
      episodeId={episodeId}
      eventTitle={event.title}
      specialty={event.specialty}
      nextReviewDate={event.next_review_date}
      initialSeekSeconds={t && Number.isFinite(Number(t)) ? Math.max(0, Number(t)) : null}
      episode={{
        visit_date: episode.visit_date,
        capture_mode: episode.capture_mode,
        visit_type: episode.visit_type,
        doctor_name: episode.doctor_name,
        clinic_location: episode.clinic_location,
        audio_storage_path: episode.audio_storage_path,
        encrypted_transcript: episode.encrypted_transcript as { ciphertext: string; iv: string } | null,
        reasoning_graph: episode.reasoning_graph as Record<string, never>,
      }}
    />
  );
}
