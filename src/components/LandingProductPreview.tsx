"use client";

import { useState } from "react";
import MedicalIllustration3D from "@/components/ui/MedicalIllustration3D";

const doctorBrief = [
  "Right eye redness and discharge began two days before the first visit.",
  "Clinical exam supported bacterial conjunctivitis; no corneal involvement was noted.",
  "Vigamox 0.5% prescribed with hygiene guidance and follow-up precautions.",
];

export default function LandingProductPreview() {
  const [mode, setMode] = useState<"doctor" | "plain">("doctor");

  return (
    <div className="relative mx-auto w-full max-w-[600px]">
      <MedicalIllustration3D
        variant="landing-hero"
        className="pointer-events-none absolute -right-10 -top-20 h-52 w-52 opacity-90 drop-shadow-[0_20px_28px_rgba(27,71,122,0.12)] sm:-right-16 sm:-top-24 sm:h-64 sm:w-64"
      />
      <article className="relative z-10 rounded-[28px] border border-white bg-white/95 p-5 text-[#0F172A] shadow-[0_24px_60px_rgba(15,23,42,0.14)] backdrop-blur-xl sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#64748B]">Right eye · Ophthalmology</p>
            <h2 className="mt-1 text-lg font-bold tracking-[-0.02em]">Doctor Brief (60s)</h2>
          </div>
          <span className="rounded-full border border-[#F6D782] bg-[#FFFBEB] px-2.5 py-1 text-[10px] font-bold text-[#92400E]">Revised with reason</span>
        </div>
        <div className="mt-4 grid grid-cols-2 rounded-2xl bg-[#EAF2FA] p-1" role="group" aria-label="Preview summary">
          <button type="button" aria-pressed={mode === "doctor"} onClick={() => setMode("doctor")} className={`min-h-10 rounded-xl px-2 text-xs font-semibold ${mode === "doctor" ? "bg-white text-[#0F172A] shadow-sm" : "text-[#64748B]"}`}>Doctor Brief (60s)</button>
          <button type="button" aria-pressed={mode === "plain"} onClick={() => setMode("plain")} className={`min-h-10 rounded-xl px-2 text-xs font-semibold ${mode === "plain" ? "bg-white text-[#0F172A] shadow-sm" : "text-[#64748B]"}`}>My Plain Summary</button>
        </div>
        {mode === "doctor" ? (
          <ul className="mt-4 space-y-3">
            {doctorBrief.map((item, index) => (
              <li key={item} className="flex gap-2.5 text-sm leading-5 text-[#334155]">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#EAF3FB] text-[10px] font-bold text-[#397BB8]">{index + 1}</span>
                <span>{item} <span className="ml-1 inline-block rounded-full bg-[#EEF5FC] px-2 py-0.5 text-[9px] font-semibold text-[#397BB8]">[Visit 1 · 00:42]</span></span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-4 rounded-2xl bg-[#F8FBFE] p-4">
            <h3 className="text-sm font-bold">My Plain Summary</h3>
            <p className="mt-2 text-sm leading-6 text-[#475569]">The doctor thought the eye redness was caused by an infection and prescribed drops. Use the medicine as directed and seek care if your vision changes or pain gets worse.</p>
            <p className="mt-3 border-t border-[#E6EEF6] pt-3 text-xs leading-5 text-[#64748B]"><span className="font-semibold text-[#0F172A]">Conjunctivitis:</span> inflammation of the thin covering over the white of the eye.</p>
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E6EEF6] pt-4 text-xs">
          <span className="font-semibold text-[#475569]">Medication plan updated</span>
          <span className="rounded-full bg-[#EEF5FC] px-2.5 py-1 font-semibold text-[#397BB8]">[Visit 1 · 00:42]</span>
        </div>
      </article>
    </div>
  );
}
