import { CalendarDays, ChevronRight, MapPin } from "lucide-react";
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
      className="block rounded-[26px] border border-white p-5 shadow-[0_8px_24px_rgba(108,164,222,0.12)] transition active:scale-[0.99]"
    >
      <div className="flex items-start gap-3.5">
        <span className="relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-2xl bg-[#EEF5FC] text-[#4A89CC]">
          <MedicalIllustration3D variant={illustration} className="relative h-12 w-12" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="truncate text-lg font-semibold tracking-[-0.02em] text-[#0F172A]">{event.title}</h2>
              {event.specialty && (
                <span className="mt-1 inline-block rounded-full bg-[#EEF5FC] px-2.5 py-1 text-[10px] font-semibold text-[#4A89CC]">
                  {event.specialty}
                </span>
              )}
            </div>
            <ChevronRight className="mt-1 shrink-0 text-[#8AA9C8]" size={20} />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#64748B]">Last visit: {date}</p>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ${badgeClass}`}>
              {status.label}
            </span>
          </div>
          {(event.primary_doctor_name || event.primary_clinic_location) && (
            <p className="mt-2 flex items-center gap-1 text-[11px] font-medium text-[#475569]">
              <MapPin size={12} className="shrink-0 text-[#4A89CC]" />
              {[event.primary_doctor_name, event.primary_clinic_location].filter(Boolean).join(" · ")}
            </p>
          )}
          {event.symptom_onset_label && (
            <p className="mt-1 text-[11px] text-[#64748B]">Symptoms started: {event.symptom_onset_label}</p>
          )}
          {reviewCountdown && (
            <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-1 text-[10px] font-semibold text-[#92400E]">
              <CalendarDays size={12} />
              {reviewCountdown}
            </p>
          )}
        </div>
      </div>
    </OrganicSquircleCard>
  );
}
