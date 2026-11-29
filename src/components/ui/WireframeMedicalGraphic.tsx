import type { ReactNode } from "react";

export type WireframeMedicalVariant =
  | "hero-shield"
  | "stethoscope"
  | "eye-care"
  | "prescription"
  | "waveform";

const illustrations: Record<WireframeMedicalVariant, ReactNode> = {
  "hero-shield": (
    <>
      <path d="M160 35 230 62v57c0 52-28 91-70 116-42-25-70-64-70-116V62l70-27Z" fill="white" fillOpacity=".13" />
      <path d="M160 35 230 62v57c0 52-28 91-70 116-42-25-70-64-70-116V62l70-27Z" />
      <path d="m122 132 25 25 52-58M90 88l70 25 70-25M90 119l70 9 70-9M102 164l58-36 58 36M117 195l43-67 43 67M125 54l35 59 35-59M127 213l33-85 33 85" />
      <circle cx="160" cy="128" r="44" />
      <path d="M146 129h28m-14-14v28" strokeWidth="2" />
    </>
  ),
  stethoscope: (
    <>
      <path d="M92 52v57c0 39 22 61 48 61s48-22 48-61V52" fill="white" fillOpacity=".1" />
      <path d="M92 52v57c0 39 22 61 48 61s48-22 48-61V52m0 88c0 38 20 57 43 57v18" />
      <circle cx="92" cy="48" r="14" fill="white" fillOpacity=".2" />
      <circle cx="188" cy="48" r="14" fill="white" fillOpacity=".2" />
      <circle cx="231" cy="235" r="20" fill="white" fillOpacity=".16" />
      <circle cx="231" cy="235" r="11" />
      <path d="M92 48 140 74l48-26M92 82l48 25 48-25M92 116l48 18 48-18M104 149l36-15 36 15m-48-76 6 61m24-61-6 61M150 161l42 19 39-41m-6 22 20 9-14 17" />
    </>
  ),
  "eye-care": (
    <>
      <path d="M48 132c29-42 66-63 112-63s83 21 112 63c-29 42-66 63-112 63s-83-21-112-63Z" fill="white" fillOpacity=".12" />
      <path d="M48 132c29-42 66-63 112-63s83 21 112 63c-29 42-66 63-112 63s-83-21-112-63Z" />
      <circle cx="160" cy="132" r="45" fill="white" fillOpacity=".12" />
      <circle cx="160" cy="132" r="45" />
      <circle cx="160" cy="132" r="23" />
      <circle cx="160" cy="132" r="9" fill="white" fillOpacity=".5" />
      <path d="m54 132 61-44 45 44 45-44 61 44m-212 0 61 44 45-44 45 44 61-44M86 96l18 72m30-93 9 115m34-115-9 115m40-93-18 72" />
    </>
  ),
  prescription: (
    <>
      <path d="m91 42 138 18-21 172-138-18L91 42Z" fill="white" fillOpacity=".14" />
      <path d="m91 42 138 18-21 172-138-18L91 42Z" />
      <path d="m105 77 103 13m-106 10 54 7m-57 18 92 12m-95 10 66 9m-70 18 88 12m-91 10 49 7" />
      <path d="m107 49 23 173m18-168 19 173m19-168 15 173m17-168 10 120M84 91l137 18m-141 28 134 16m-138 28 130 17" />
      <path d="m172 121 18 2-2 18m-22 19 27 4m-34 18 18 3" strokeWidth="2" />
    </>
  ),
  waveform: (
    <>
      <path d="M35 143h44l19-45 30 88 30-113 28 91 19-44h80" fill="white" fillOpacity=".1" />
      <path d="M35 143h44l19-45 30 88 30-113 28 91 19-44h80" strokeWidth="3" />
      <path d="M35 143h245M98 98l30 88m30-113 30 91m28-44 19 44m-170-21 32-45m49 20 30-32m38 32 21-30" />
      <circle cx="128" cy="143" r="66" />
      <circle cx="158" cy="132" r="91" />
    </>
  ),
};

export default function WireframeMedicalGraphic({
  variant,
  className = "",
}: {
  variant: WireframeMedicalVariant;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 320 270"
      fill="none"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <g
        stroke="currentColor"
        strokeOpacity=".28"
        strokeWidth="1"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {illustrations[variant]}
      </g>
    </svg>
  );
}
