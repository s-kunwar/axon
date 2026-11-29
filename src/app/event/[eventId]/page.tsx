import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import EventHubClient from "@/components/EventHubClient";
import type { EventDocumentRecord } from "@/components/DocumentDetailModal";
import type { RevisionItem } from "@/components/RevisionItemCard";
import type { EventStatus, VisitType } from "@/types/clinical";

export default async function EventPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ upload?: string }>;
}) {
  const [{ eventId }, { upload }] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const { data: event, error: eventError } = await supabase
    .from("health_events")
    .select("id,title,specialty,status,revisit_in_days,next_review_date,primary_doctor_name,primary_clinic_location,symptom_onset_label,handoff_summary")
    .eq("id", eventId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (eventError) throw new Error(`Could not load health event: ${eventError.message}`);
  if (!event) redirect("/dashboard");

  const [
    { data: episodeRows, error: episodesError },
    { data: documentRows, error: documentsError },
    { data: revisionRows, error: revisionsError },
  ] = await Promise.all([
    supabase.from("clinical_episodes")
      .select("id,visit_date,capture_mode,visit_type,doctor_name,clinic_location,reasoning_graph")
      .eq("event_id", eventId)
      .eq("user_id", user.id)
      .order("visit_date", { ascending: false }),
    supabase.from("event_documents")
      .select("id,event_id,episode_id,doc_type,storage_path,extracted_data,doctor_name,clinic_location,captured_at")
      .eq("event_id", eventId)
      .eq("user_id", user.id)
      .order("captured_at", { ascending: false }),
    supabase.from("timeline_revisions")
      .select("id,target_type,previous_value,new_value,revision_reason,revised_by,audio_timestamp_sec,source_episode_id,created_at")
      .eq("event_id", eventId)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
  ]);
  if (episodesError) throw new Error(`Could not load consultations: ${episodesError.message}`);
  if (documentsError) throw new Error(`Could not load documents: ${documentsError.message}`);
  if (revisionsError) throw new Error(`Could not load change history: ${revisionsError.message}`);

  return (
    <EventHubClient
      initialEvent={{
        id: event.id,
        title: event.title,
        specialty: event.specialty,
        status: event.status as EventStatus,
        revisit_in_days: event.revisit_in_days,
        next_review_date: event.next_review_date,
        primary_doctor_name: event.primary_doctor_name,
        primary_clinic_location: event.primary_clinic_location,
        symptom_onset_label: event.symptom_onset_label,
        handoff_summary: event.handoff_summary,
      }}
      initialEpisodes={(episodeRows ?? []).map((episode) => ({
        id: episode.id,
        visit_date: episode.visit_date,
        capture_mode: episode.capture_mode as "live_consented" | "post_visit_debrief",
        visit_type: episode.visit_type as VisitType,
        doctor_name: episode.doctor_name,
        clinic_location: episode.clinic_location,
        reasoning_graph: episode.reasoning_graph,
      }))}
      documents={(documentRows ?? []) as EventDocumentRecord[]}
      revisions={(revisionRows ?? []) as RevisionItem[]}
      initialUploadOpen={upload === "true"}
    />
  );
}
