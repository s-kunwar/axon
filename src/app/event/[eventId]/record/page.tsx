import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import RecordConsultationClient from "./RecordConsultationClient";

export default async function RecordPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  const supabase = await createClient();
  const { data: event } = await supabase
    .from("health_events")
    .select("id,title,specialty,primary_doctor_name,primary_clinic_location")
    .eq("id", eventId)
    .single();

  if (!event) redirect("/dashboard");
  return (
    <RecordConsultationClient
      eventId={eventId}
      eventTitle={event.title}
      specialty={event.specialty}
      initialDoctorName={event.primary_doctor_name}
      initialClinicLocation={event.primary_clinic_location}
    />
  );
}
