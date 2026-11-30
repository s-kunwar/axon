"use client";

import { FormEvent, KeyboardEvent, useState, useTransition } from "react";
import { LoaderCircle, Plus, ShieldAlert, X } from "lucide-react";
import { useRouter } from "next/navigation";
import type { BiologicalSex, PatientProfile } from "@/types/clinical";
import type { PatientProfileInput } from "@/lib/schemas";

const allergyChips = ["Penicillin", "Sulfa Drugs", "NSAIDs / Ibuprofen", "Aspirin", "Ciprofloxacin"];
const conditionChips = ["Asthma", "Diabetes", "Thyroid"];

function toggleTag(current: string[], tag: string) {
  return current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag];
}

export default function PatientProfileSheet({
  profile,
  fullName,
  saveProfile,
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
  triggerClassName,
}: {
  profile: PatientProfile | null;
  fullName: string | null;
  saveProfile: (input: PatientProfileInput) => Promise<{ ok: true } | { ok: false; error: string }>;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
  triggerClassName?: string;
}) {
  const router = useRouter();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  function setOpen(next: boolean) {
    if (controlledOpen === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  }
  const [age, setAge] = useState(profile?.age?.toString() ?? "");
  const [biologicalSex, setBiologicalSex] = useState<BiologicalSex | "">(profile?.biological_sex ?? "");
  const [allergies, setAllergies] = useState(profile?.drug_allergies ?? []);
  const [conditions, setConditions] = useState(profile?.chronic_conditions ?? []);
  const [newAllergy, setNewAllergy] = useState("");
  const [newCondition, setNewCondition] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const allergySummary = allergies.length ? `Allergies: ${allergies.join(", ")}` : "Allergies: None";
  const safetyLabel = [age !== "" ? `Age ${age}` : null, allergySummary].filter(Boolean).join(" • ");

  function addTag(
    event: KeyboardEvent<HTMLInputElement>,
    value: string,
    setValue: (next: string) => void,
    current: string[],
    setCurrent: (next: string[]) => void,
  ) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const tag = value.trim();
    if (tag && !current.some((item) => item.toLowerCase() === tag.toLowerCase())) {
      setCurrent([...current, tag]);
    }
    setValue("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const result = await saveProfile({
          full_name: fullName,
          age: age === "" ? null : Number(age),
          biological_sex: biologicalSex || null,
          drug_allergies: allergies,
          chronic_conditions: conditions,
        });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setOpen(false);
        router.refresh();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : "Patient profile could not be saved.");
      }
    });
  }

  return (
    <>
      {!hideTrigger && <button
        type="button"
        onClick={() => setOpen(true)}
        className={triggerClassName ?? `mt-4 flex max-w-full items-center gap-2 rounded-full border px-3 py-2 text-left text-[11px] font-semibold backdrop-blur-md ${
          allergies.length
            ? "border-[#F6D782]/60 bg-[#FEF3C7] text-[#7C4A03]"
            : "border-white/30 bg-white/20 text-white"
        }`}
        aria-label={`${safetyLabel}. Tap to edit patient profile.`}
      >
        {allergies.length ? <ShieldAlert size={14} className="shrink-0" /> : <span className="h-2 w-2 shrink-0 rounded-full bg-[#E2F87B]" />}
        <span className="truncate">{safetyLabel} · Tap to edit</span>
      </button>}

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#0F172A]/35 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="patient-profile-title">
          <div className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[32px] bg-white shadow-2xl">
            <header className="flex shrink-0 items-center justify-between border-b border-[#D7E4F1] px-5 py-4">
              <div>
                <h2 id="patient-profile-title" className="text-lg font-semibold">Patient Safety Profile</h2>
                <p className="mt-0.5 text-xs text-[#64748B]">Keep allergies and baseline details current.</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="grid h-10 w-10 place-items-center rounded-full bg-[#EEF5FC]" aria-label="Close profile">
                <X size={19} />
              </button>
            </header>

            <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
              <div className="flex-1 space-y-5 overflow-y-auto p-5">
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-sm font-semibold">
                    Age
                    <input
                      type="number"
                      min="0"
                      max="130"
                      value={age}
                      onChange={(event) => setAge(event.target.value)}
                      className="mt-2 h-12 w-full rounded-xl border border-[#D7E4F1] bg-[#F8FBFE] px-3 text-sm font-normal outline-none focus:border-[#6CA4DE]"
                    />
                  </label>
                  <label className="text-sm font-semibold">
                    Biological sex
                    <select
                      value={biologicalSex}
                      onChange={(event) => setBiologicalSex(event.target.value as BiologicalSex | "")}
                      className="mt-2 h-12 w-full rounded-xl border border-[#D7E4F1] bg-[#F8FBFE] px-3 text-xs font-normal outline-none focus:border-[#6CA4DE]"
                    >
                      <option value="">Not specified</option>
                      <option>Female</option>
                      <option>Male</option>
                      <option>Other</option>
                      <option>Prefer not to say</option>
                    </select>
                  </label>
                </div>

                <section>
                  <h3 className="text-sm font-semibold">Known Drug Allergies</h3>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      aria-pressed={allergies.length === 0}
                      onClick={() => setAllergies([])}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium ${allergies.length === 0 ? "bg-[#DCFCE7] text-[#166534]" : "bg-[#EEF5FC] text-[#475569]"}`}
                    >
                      No Known Allergies
                    </button>
                    {allergyChips.map((item) => (
                      <button key={item} type="button" aria-pressed={allergies.includes(item)} onClick={() => setAllergies(toggleTag(allergies, item))} className={`rounded-full px-3 py-1.5 text-xs font-medium ${allergies.includes(item) ? "bg-[#FEF3C7] text-[#92400E]" : "bg-[#EEF5FC] text-[#475569]"}`}>
                        {item}
                      </button>
                    ))}
                  </div>
                  <label className="mt-3 flex h-11 items-center gap-2 rounded-xl border border-[#D7E4F1] bg-[#F8FBFE] px-3">
                    <input
                      value={newAllergy}
                      onChange={(event) => setNewAllergy(event.target.value)}
                      onKeyDown={(event) => addTag(event, newAllergy, setNewAllergy, allergies, setAllergies)}
                      placeholder="Add another allergy, then press Enter"
                      className="min-w-0 flex-1 bg-transparent text-xs outline-none"
                      aria-label="Add another drug allergy"
                    />
                    <Plus size={16} className="text-[#4A89CC]" />
                  </label>
                  {allergies.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {allergies.map((item) => (
                        <button key={item} type="button" onClick={() => setAllergies(allergies.filter((tag) => tag !== item))} className="flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-medium text-[#7C4A03]">
                          {item}<X size={12} />
                        </button>
                      ))}
                    </div>
                  )}
                </section>

                <section>
                  <h3 className="text-sm font-semibold">Ongoing Chronic Conditions <span className="font-normal text-[#64748B]">(optional)</span></h3>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" aria-pressed={conditions.length === 0} onClick={() => setConditions([])} className={`rounded-full px-3 py-1.5 text-xs font-medium ${conditions.length === 0 ? "bg-[#DCFCE7] text-[#166534]" : "bg-[#EEF5FC] text-[#475569]"}`}>
                      None
                    </button>
                    {conditionChips.map((item) => (
                      <button key={item} type="button" aria-pressed={conditions.includes(item)} onClick={() => setConditions(toggleTag(conditions, item))} className={`rounded-full px-3 py-1.5 text-xs font-medium ${conditions.includes(item) ? "bg-[#E0F2FE] text-[#0369A1]" : "bg-[#EEF5FC] text-[#475569]"}`}>
                        {item}
                      </button>
                    ))}
                  </div>
                  <label className="mt-3 flex h-11 items-center gap-2 rounded-xl border border-[#D7E4F1] bg-[#F8FBFE] px-3">
                    <input
                      value={newCondition}
                      onChange={(event) => setNewCondition(event.target.value)}
                      onKeyDown={(event) => addTag(event, newCondition, setNewCondition, conditions, setConditions)}
                      placeholder="Add another condition, then press Enter"
                      className="min-w-0 flex-1 bg-transparent text-xs outline-none"
                      aria-label="Add another chronic condition"
                    />
                    <Plus size={16} className="text-[#4A89CC]" />
                  </label>
                  {conditions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {conditions.map((item) => (
                        <button key={item} type="button" onClick={() => setConditions(conditions.filter((tag) => tag !== item))} className="flex items-center gap-1 rounded-full bg-[#E0F2FE] px-2.5 py-1 text-[11px] font-medium text-[#0369A1]">
                          {item}<X size={12} />
                        </button>
                      ))}
                    </div>
                  )}
                </section>
                {error && <p className="text-sm text-[#991B1B]" role="alert">{error}</p>}
              </div>
              <footer className="shrink-0 border-t border-[#D7E4F1] bg-white p-4">
                <button type="submit" disabled={isPending} className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#E2F87B] text-sm font-semibold text-[#0F172A] disabled:opacity-70">
                  {isPending && <LoaderCircle size={17} className="animate-spin" />}
                  Save Patient Profile
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
