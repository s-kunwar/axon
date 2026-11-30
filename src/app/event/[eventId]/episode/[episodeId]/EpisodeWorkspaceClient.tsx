"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import EpisodeDetailClient from "./EpisodeDetailClient";
import { loadEventSnapshot } from "@/lib/data-store";

export default function EpisodeWorkspaceClient({
  eventId,
  episodeId,
  initialSeekSeconds,
}: {
  eventId: string;
  episodeId: string;
  initialSeekSeconds: number | null;
}) {
  const [snapshot, setSnapshot] = useState<NonNullable<Awaited<ReturnType<typeof loadEventSnapshot>>> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadEventSnapshot(eventId).then((result) => {
      if (!active) return;
      if (!result?.episodes.some((episode) => episode.id === episodeId)) {
        setError("This consultation could not be found.");
        return;
      }
      setSnapshot(result);
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : "This consultation could not be loaded.");
    });
    return () => { active = false; };
  }, [eventId, episodeId]);

  if (error) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#EEF5FC] px-6 text-center">
        <p className="text-sm text-[#991B1B]">{error}</p>
        <Link href={`/event/${eventId}`} className="rounded-full bg-[#E2F87B] px-5 py-3 text-xs font-semibold text-[#0F172A]">
          Back to health event
        </Link>
      </main>
    );
  }

  if (!snapshot) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#EEF5FC] text-xs text-[#64748B]">
        Loading this consultation…
      </main>
    );
  }

  const episode = snapshot.episodes.find((item) => item.id === episodeId);
  if (!episode) return null;

  return (
    <EpisodeDetailClient
      eventId={eventId}
      episodeId={episodeId}
      eventTitle={snapshot.event.title}
      specialty={snapshot.event.specialty}
      nextReviewDate={snapshot.event.next_review_date}
      initialSeekSeconds={initialSeekSeconds}
      seedSegments={asSegments(episode.reasoning_graph.transcript_segments)}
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

function asSegments(value: unknown): { start_sec: number; end_sec: number; text: string }[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is { start_sec: number; end_sec: number; text: string } => {
    if (typeof item !== "object" || item === null) return false;
    const record = item as Record<string, unknown>;
    return typeof record.start_sec === "number" && typeof record.end_sec === "number" && typeof record.text === "string";
  });
}
