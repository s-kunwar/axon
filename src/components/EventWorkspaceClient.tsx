"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import EventHubClient from "@/components/EventHubClient";
import { loadEventSnapshot, type ClinicSnapshot } from "@/lib/data-store";
import type { EventDocument, TimelineRevision } from "@/types/clinical";

type EventSnapshot = {
  profile: ClinicSnapshot["profile"];
  event: ClinicSnapshot["events"][number];
  episodes: ClinicSnapshot["episodes"];
  documents: EventDocument[];
  revisions: TimelineRevision[];
};

export default function EventWorkspaceClient({
  eventId,
  initialUploadOpen = false,
}: {
  eventId: string;
  initialUploadOpen?: boolean;
}) {
  const [snapshot, setSnapshot] = useState<EventSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadEventSnapshot(eventId).then((result) => {
      if (!active) return;
      setSnapshot(result);
      setError(null);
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
        Loading this health event…
      </main>
    );
  }

  return (
    <EventHubClient
      key={eventId}
      profile={snapshot.profile}
      initialEvent={snapshot.event}
      initialEpisodes={snapshot.episodes}
      documents={snapshot.documents}
      revisions={snapshot.revisions}
      initialUploadOpen={initialUploadOpen}
    />
  );
}
