"use client";

import { FormEvent, useState } from "react";
import { LoaderCircle, Plus, X } from "lucide-react";
import type { EventStatus } from "@/types/clinical";

type CreateEventAction = (input: {
  title: string;
  specialty?: string;
  primaryDoctorName?: string;
  primaryClinicLocation?: string;
  symptomOnsetDate?: string;
  symptomOnsetLabel?: string;
  priorSelfMedication?: string;
  status: EventStatus;
  nextReviewInDays?: number;
  nextReviewDate?: string;
}) => Promise<{ ok: true; id: string } | { ok: false; error: string }>;

const suggestions = ["Right Eye Infection", "Left Ankle Sprain", "Migraine", "Skin Rash"];
const specialties = ["General Physician", "Ophthalmology", "ENT", "Orthopedics"];
const onsetOptions = [
  { label: "Today", days: 0 },
  { label: "2–3 days ago", days: 2 },
  { label: "1 week ago", days: 7 },
  { label: "1+ month ago", days: 30 },
];
const statuses: { value: EventStatus; label: string }[] = [
  { value: "meds_ongoing", label: "Meds Going On" },
  { value: "revisit_scheduled", label: "Revisit Scheduled" },
  { value: "resolved", label: "Resolved" },
];

function localDateValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateAfterDays(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localDateValue(date);
}

export default function NewEventModal({
  createEvent,
  fixedTrigger = true,
}: {
  createEvent: CreateEventAction;
  fixedTrigger?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [doctorName, setDoctorName] = useState("");
  const [clinicLocation, setClinicLocation] = useState("");
  const [symptomOnsetDate, setSymptomOnsetDate] = useState("");
  const [symptomOnsetLabel, setSymptomOnsetLabel] = useState("");
  const [priorSelfMedication, setPriorSelfMedication] = useState("");
  const [status, setStatus] = useState<EventStatus>("meds_ongoing");
  const [nextReviewInDays, setNextReviewInDays] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reviewDate = nextReviewInDays === "" ? "" : dateAfterDays(Number(nextReviewInDays));

  function chooseOnset(label: string, days: number) {
    const date = new Date();
    date.setDate(date.getDate() - days);
    setSymptomOnsetDate(localDateValue(date));
    setSymptomOnsetLabel(label);
  }

  function setCustomOnset(value: string) {
    setSymptomOnsetDate(value);
    setSymptomOnsetLabel(value ? `Since ${new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${value}T00:00:00`))}` : "");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const result = await createEvent({
        title,
        specialty: specialty || undefined,
        primaryDoctorName: doctorName || undefined,
        primaryClinicLocation: clinicLocation || undefined,
        symptomOnsetDate: symptomOnsetDate || undefined,
        symptomOnsetLabel: symptomOnsetLabel || undefined,
        priorSelfMedication: priorSelfMedication || undefined,
        status,
        nextReviewInDays: nextReviewInDays === "" ? undefined : Number(nextReviewInDays),
        nextReviewDate: reviewDate || undefined,
      });
      if (!result.ok) setError(result.error);
    } catch {
      setError("Could not create this health event. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className={fixedTrigger ? "fixed bottom-0 left-1/2 z-20 w-full max-w-md -translate-x-1/2 px-5 py-4" : "w-full"}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          id="new-health-event"
          className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[#E2F87B] px-5 text-sm font-semibold text-[#0F172A] shadow-sm transition hover:bg-[#D4EE5E] active:scale-[0.99] ${fixedTrigger ? "h-14 gap-3 px-6 text-[15px] shadow-lg" : ""}`}
        >
          <span className="grid h-8 w-8 place-items-center rounded-full bg-[#0F172A] text-[#E2F87B]">
            <Plus size={19} />
          </span>
          New Health Event
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#0F172A]/30 sm:items-center" role="dialog" aria-modal="true">
          <div className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[32px] border border-white bg-white shadow-xl">
            <header className="flex shrink-0 items-center justify-between border-b border-[#D7E4F1] px-5 py-4">
              <h2 className="text-xl font-bold">New Health Event</h2>
              <button type="button" onClick={() => setOpen(false)} className="grid h-10 w-10 place-items-center rounded-full bg-[#EEF5FC] text-[#475569]" aria-label="Close">
                <X size={20} />
              </button>
            </header>

            <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
              <div className="flex-1 space-y-5 overflow-y-auto p-5">
              <label className="block text-sm font-bold">
                Condition / Symptom Name
                <input
                  required
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Right Eye Infection"
                  className="mt-2 h-12 w-full rounded-xl border border-[#D7E4F1] bg-[#F8FBFE] px-3.5 text-[15px] font-normal outline-none focus:border-[#6CA4DE]"
                />
                {reviewDate && (
                  <span className="mt-1 block text-xs font-medium text-[#397BB8]">
                    Review date: {new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${reviewDate}T00:00:00`))}
                  </span>
                )}
              </label>
              <div className="-mt-2 flex flex-wrap gap-2">
                {suggestions.map((suggestion) => (
                  <button key={suggestion} type="button" onClick={() => setTitle(suggestion)} className="rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#475569]">
                    {suggestion}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm font-bold">
                  Doctor&apos;s Name <span className="font-normal text-[#64748B]">(optional)</span>
                  <input
                    value={doctorName}
                    onChange={(event) => setDoctorName(event.target.value)}
                    placeholder="Dr. Priya Nair"
                    className="mt-2 h-12 w-full rounded-xl border border-[#D7E4F1] bg-[#F8FBFE] px-3 text-sm font-normal outline-none focus:border-[#6CA4DE]"
                  />
                </label>
                <label className="block text-sm font-bold">
                  Clinic / Hospital <span className="font-normal text-[#64748B]">(optional)</span>
                  <input
                    value={clinicLocation}
                    onChange={(event) => setClinicLocation(event.target.value)}
                    placeholder="Clinic name"
                    className="mt-2 h-12 w-full rounded-xl border border-[#D7E4F1] bg-[#F8FBFE] px-3 text-sm font-normal outline-none focus:border-[#6CA4DE]"
                  />
                </label>
              </div>

              <label className="block text-sm font-bold">
                Specialty <span className="font-normal text-[#64748B]">(optional)</span>
                <input
                  value={specialty}
                  onChange={(event) => setSpecialty(event.target.value)}
                  placeholder="Ophthalmology"
                  className="mt-2 h-12 w-full rounded-xl border border-[#D7E4F1] bg-[#F8FBFE] px-3.5 text-[15px] font-normal outline-none focus:border-[#6CA4DE]"
                />
              </label>
              <div className="-mt-2 flex flex-wrap gap-2">
                {specialties.map((item) => (
                  <button key={item} type="button" onClick={() => setSpecialty(item)} className="rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#475569]">
                    {item}
                  </button>
                ))}
              </div>

              <fieldset>
                <legend className="mb-2 text-sm font-bold">When Did Symptoms Start?</legend>
                <div className="flex flex-wrap gap-2">
                  {onsetOptions.map((option) => (
                    <button
                      key={option.label}
                      type="button"
                      aria-pressed={symptomOnsetLabel === option.label}
                      onClick={() => chooseOnset(option.label, option.days)}
                      className={`rounded-full px-3 py-2 text-xs font-medium ${symptomOnsetLabel === option.label ? "bg-[#E0F2FE] text-[#0369A1]" : "bg-[#EEF5FC] text-[#475569]"}`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <label className="mt-3 block text-xs font-semibold text-[#475569]">
                  Or choose a date
                  <input
                    type="date"
                    value={symptomOnsetDate}
                    onChange={(event) => setCustomOnset(event.target.value)}
                    className="mt-2 h-11 w-full rounded-xl border border-[#D7E4F1] bg-[#F8FBFE] px-3 text-sm font-normal outline-none focus:border-[#6CA4DE]"
                  />
                </label>
              </fieldset>

              <label className="block text-sm font-bold">
                Any Medicines Already Taken Before This Visit?
                <textarea
                  value={priorSelfMedication}
                  onChange={(event) => setPriorSelfMedication(event.target.value)}
                  rows={2}
                  placeholder="Used OTC eye drops for 1 day, or None"
                  className="mt-2 w-full resize-y rounded-xl border border-[#D7E4F1] bg-[#F8FBFE] px-3.5 py-3 text-sm font-normal outline-none focus:border-[#6CA4DE]"
                />
              </label>

              <fieldset>
                <legend className="mb-2 text-sm font-bold">Current Status</legend>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#EEF5FC] p-1">
                  {statuses.map(({ value, label }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setStatus(value)}
                      className={`min-h-11 rounded-lg px-1 text-[10px] font-bold ${status === value ? "bg-white text-[#4A89CC] shadow-sm" : "text-[#475569]"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <label className="block text-sm font-bold">
                Next review in days <span className="font-normal text-[#64748B]">(optional)</span>
                <input
                  type="number"
                  min="0"
                  max="365"
                  value={nextReviewInDays}
                  onChange={(event) => setNextReviewInDays(event.target.value)}
                  placeholder="e.g. 5"
                  className="mt-2 h-12 w-full rounded-xl border border-[#D7E4F1] bg-[#F8FBFE] px-3.5 text-[15px] font-normal outline-none focus:border-[#6CA4DE]"
                />
              </label>
              </div>
              {error && <p className="shrink-0 px-5 pb-2 text-sm font-medium text-[#B91C1C]" role="alert">{error}</p>}
              <footer className="shrink-0 border-t border-[#D7E4F1] bg-white p-4">
              <button
                type="submit"
                disabled={submitting}
                className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#E2F87B] text-[15px] font-semibold text-[#0F172A] disabled:opacity-70"
              >
                {submitting && <LoaderCircle className="animate-spin" size={18} />}
                Create Health Event
              </button>
              </footer>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
