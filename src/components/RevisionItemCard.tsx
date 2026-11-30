import Link from "next/link";
import { ArrowUpRight, Clock3 } from "lucide-react";

export interface RevisionItem {
  id: string;
  target_type: "diagnosis" | "medication";
  previous_value: string;
  new_value: string;
  revision_reason: string;
  revised_by: string;
  audio_timestamp_sec: number | null;
  source_episode_id: string | null;
  created_at: string;
}

export default function RevisionItemCard({
  revision,
  eventId,
  handoff = false,
}: {
  revision: RevisionItem;
  eventId: string;
  handoff?: boolean;
}) {
  const timestamp = revision.audio_timestamp_sec === null
    ? null
    : `[${Math.floor(revision.audio_timestamp_sec / 60).toString().padStart(2, "0")}:${Math.floor(revision.audio_timestamp_sec % 60).toString().padStart(2, "0")}]`;

  return (
    <article className={`rounded-2xl border p-4 ${handoff ? "border-[#F6D782] bg-[#FFFBEB]" : "border-[#E6EEF6] bg-[#F8FBFE]"}`}>
      <div className="flex items-start justify-between gap-3">
        <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${handoff ? "bg-[#FEF3C7] text-[#92400E]" : "bg-[#EEF5FC] capitalize text-[#397BB8]"}`}>
          {handoff ? "Revised with reason" : `${revision.target_type} updated`}
        </span>
        <time className="shrink-0 text-[10px] text-[#64748B]">
          {new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(revision.created_at))}
        </time>
      </div>
      <p className="mt-3 text-xs leading-5 text-[#475569]">
        <span className="font-semibold text-[#0F172A]">Before:</span> {revision.previous_value}
      </p>
      <p className="mt-1 text-xs leading-5 text-[#475569]">
        <span className="font-semibold text-[#0F172A]">Now:</span> {revision.new_value}
      </p>
      <p className="mt-2 text-[11px] leading-5 text-[#64748B]">{revision.revision_reason}</p>
      <div className="mt-3 flex items-center justify-between gap-3 text-[10px] text-[#64748B]">
        <span>Updated by {revision.revised_by}</span>
        {revision.source_episode_id ? (
          <Link
            href={`/event/${eventId}/episode/${revision.source_episode_id}${timestamp ? `?t=${revision.audio_timestamp_sec}` : ""}`}
            className="inline-flex items-center gap-1 font-semibold text-[#397BB8]"
          >
            <Clock3 size={12} />
            {timestamp ?? "Visit"}
            <ArrowUpRight size={12} />
          </Link>
        ) : timestamp ? (
          <span className="inline-flex items-center gap-1 font-semibold text-[#397BB8]">
            <Clock3 size={12} />{timestamp}
          </span>
        ) : null}
      </div>
    </article>
  );
}
