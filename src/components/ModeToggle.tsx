"use client";

export type SummaryMode = "doctor" | "plain";

export default function ModeToggle({
  value,
  onChange,
}: {
  value: SummaryMode;
  onChange: (mode: SummaryMode) => void;
}) {
  return (
    <div className="grid grid-cols-2 rounded-2xl bg-[#EAF2FA] p-1" role="group" aria-label="Summary view">
      {([
        ["doctor", "Doctor Brief (60s)"],
        ["plain", "My Plain Summary"],
      ] as const).map(([mode, label]) => (
        <button
          key={mode}
          type="button"
          aria-pressed={value === mode}
          onClick={() => onChange(mode)}
          className={`min-h-11 rounded-xl px-3 text-xs font-semibold transition ${
            value === mode ? "bg-white text-[#0F172A] shadow-sm" : "text-[#64748B]"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
