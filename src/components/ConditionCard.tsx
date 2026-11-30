import { ArrowUpRight, CalendarDays, MapPin } from "lucide-react";
import type { HealthEvent } from "@/types/clinical";
import { formatEventStatus, formatReviewCountdown } from "@/lib/schemas";
import OrganicSquircleCard from "@/components/ui/OrganicSquircleCard";
import MedicalIllustration3D, { type MedicalIllustrationVariant } from "@/components/ui/MedicalIllustration3D";

export default function ConditionCard({ event }: { event: HealthEvent }) {
  const status = formatEventStatus(event.status);
  const reviewCountdown = formatReviewCountdown(event.next_review_date, event.revisit_in_days);
  const search = `${event.specialty ?? ""} ${event.title}`.toLowerCase();
  const illustration: MedicalIllustrationVariant = /ophthal|eye/.test(search)
    ? "ophthalmology"
    : /pharma|medicat|prescription/.test(search)
      ? "pharmacy-capsule"
      : /lab|report|diagnostic/.test(search)
        ? "clinical-report"
        : "doctor-handoff";
  const badgeClass = event.status === "revisit_scheduled"
    ? "bg-[#FEF3C7] text-[#92400E]"
    : event.status === "resolved"
      ? "bg-[#DCFCE7] text-[#166534]"
      : "bg-[#E0F2FE] text-[#0369A1]";
  const date = new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(event.last_visit_at));

  return (
    <OrganicSquircleCard
      href={`/event/${event.id}`}
      className="flex h-full flex-col justify-between rounded-[24px] border border-[#DCE8F5] bg-white p-5 shadow-sm transition-all hover:border-[#6CA4DE] hover:shadow-[0_12px_32px_rgba(108,164,222,0.14)] active:scale-[0.99] sm:p-6"
    >
      <div>
        <div className="flex items-center justify-between gap-3">
          <span className="relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-2xl bg-[#EEF5FC] text-[#4A89CC]">
            <MedicalIllustration3D variant={illustration} className="relative h-12 w-12" />
          </span>
          <span className={`rounded-full px-2.5 py-1.5 text-[10px] font-semibold ${badgeClass}`}>{status.label}</span>
        </div>
        <div className="mt-5">
          {event.specialty && <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#397BB8]">{event.specialty}</p>}
          <h2 className="mt-1 text-xl font-semibold tracking-[-0.02em] text-[#0F172A]">{event.title}</h2>
          <p className="mt-3 text-xs font-medium text-[#64748B]">Last visit: {date}</p>
          {(event.primary_doctor_name || event.primary_clinic_location) && (
            <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[#475569]">
              <MapPin size={13} className="shrink-0 text-[#4A89CC]" />
              {[event.primary_doctor_name, event.primary_clinic_location].filter(Boolean).join(" · ")}
            </p>
          )}
          {event.symptom_onset_label && <p className="mt-1 text-xs text-[#64748B]">Symptoms started: {event.symptom_onset_label}</p>}
        </div>
      </div>
      <div className="mt-5 flex min-h-9 items-center justify-between gap-2 border-t border-[#E8EFF6] pt-3">
        {reviewCountdown ? (
          <p className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-1 text-[10px] font-semibold text-[#92400E]"><CalendarDays size={12} />{reviewCountdown}</p>
        ) : <span className="text-[10px] text-[#94A3B8]">Health timeline</span>}
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#397BB8]">Open Timeline <ArrowUpRight size={14} /></span>
      </div>
    </OrganicSquircleCard>
  );
}
