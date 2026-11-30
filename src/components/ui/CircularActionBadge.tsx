"use client";

import { ArrowUpRight, LoaderCircle } from "lucide-react";
import { useId } from "react";

export default function CircularActionBadge({
  onClick,
  loading = false,
  label = "CONTINUE WITH GOOGLE • CONTINUE WITH GOOGLE •",
  ariaLabel = "Continue with Google",
}: {
  onClick: () => void;
  loading?: boolean;
  label?: string;
  ariaLabel?: string;
}) {
  const pathId = `circular-action-${useId().replace(/:/g, "")}`;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      aria-label={ariaLabel}
      className="group relative grid h-24 w-24 place-items-center rounded-full bg-[#E2F87B] text-[#0F172A] shadow-lg transition duration-200 hover:bg-[#D4EE5E] hover:shadow-xl active:scale-95 disabled:cursor-wait disabled:opacity-80"
    >
      <svg width={100} height={100} viewBox="0 0 100 100" className="absolute inset-0 h-full w-full origin-center animate-[spin_24s_linear_infinite]" aria-hidden="true">
        <defs>
          <path
            id={pathId}
            d="M 50,50 m -38,0 a 38,38 0 1,1 76,0 a 38,38 0 1,1 -76,0"
          />
        </defs>
        <text
          fill="currentColor"
          fontSize="7.2"
          fontWeight="700"
          letterSpacing="1.25"
        >
          <textPath href={`#${pathId}`} textLength="238" lengthAdjust="spacing">
            {label}
          </textPath>
        </text>
      </svg>
      {loading ? (
        <LoaderCircle size={25} className="animate-spin" aria-hidden="true" />
      ) : (
        <ArrowUpRight
          size={27}
          strokeWidth={1.7}
          className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
          aria-hidden="true"
        />
      )}
    </button>
  );
}
