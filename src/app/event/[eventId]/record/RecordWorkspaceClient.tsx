"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import RecordConsultationClient from "./RecordConsultationClient";
import { loadEventSnapshot } from "@/lib/data-store";

export default function RecordWorkspaceClient({ eventId }: { eventId: string }) {
  const [snapshot, setSnapshot] = useState<NonNullable<Awaited<ReturnType<typeof loadEventSnapshot>>> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadEventSnapshot(eventId).then((result) => {
      if (!active) return;
      if (!result) {
        setError("This health event could not be found.");
        return;
      }
      setSnapshot(result);
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : "This health event could not be loaded.");
    });
    return () => { active = false; };
  }, [eventId]);

  if (error) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#EEF5FC] px-6 text-center">
        <p className="text-sm text-[#991B1B]">{error}</p>
        <Link href="/dashboard" className="rounded-full bg-[#E2F87B] px-5 py-3 text-xs font-semibold text-[#0F172A]">
          Back to health timelines
        </Link>
      </main>
    );
  }

  if (!snapshot) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#EEF5FC] text-xs text-[#64748B]">
        Preparing your consultation…
      </main>
    );
  }

  return (
    <RecordConsultationClient
      eventId={eventId}
      eventTitle={snapshot.event.title}
      specialty={snapshot.event.specialty}
      initialDoctorName={snapshot.event.primary_doctor_name}
      initialClinicLocation={snapshot.event.primary_clinic_location}
    />
  );
}
