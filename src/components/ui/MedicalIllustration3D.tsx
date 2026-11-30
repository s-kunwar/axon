"use client";

import { useId } from "react";

export type MedicalIllustrationVariant =
  | "landing-hero"
  | "ophthalmology"
  | "pharmacy-capsule"
  | "clinical-report"
  | "doctor-handoff";

export default function MedicalIllustration3D({
  variant,
  className = "",
}: {
  variant: MedicalIllustrationVariant;
  className?: string;
}) {
  const id = `medical-${useId().replace(/:/g, "")}`;

  return (
    <svg
      aria-hidden="true"
      width={360}
      height={280}
      viewBox="0 0 360 280"
      fill="none"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={`${id}-porcelain`} x1="72" y1="30" x2="284" y2="250" gradientUnits="userSpaceOnUse">
          <stop stopColor="white" />
          <stop offset=".48" stopColor="#F4F9FF" />
          <stop offset="1" stopColor="#B9D7F2" />
        </linearGradient>
        <linearGradient id={`${id}-chrome`} x1="94" y1="70" x2="271" y2="210" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset=".22" stopColor="#A8C7E4" />
          <stop offset=".48" stopColor="#FFFFFF" />
          <stop offset=".72" stopColor="#739AC2" />
          <stop offset="1" stopColor="#EAF5FF" />
        </linearGradient>
        <linearGradient id={`${id}-lime`} x1="128" y1="64" x2="233" y2="218" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F5FFB9" />
          <stop offset=".5" stopColor="#E2F87B" />
          <stop offset="1" stopColor="#B4D945" />
        </linearGradient>
        <linearGradient id={`${id}-blue`} x1="94" y1="48" x2="262" y2="238" gradientUnits="userSpaceOnUse">
          <stop stopColor="#D8ECFF" />
          <stop offset=".56" stopColor="#8BB9E5" />
          <stop offset="1" stopColor="#5589C0" />
        </linearGradient>
        <radialGradient id={`${id}-shine`} cx="0" cy="0" r="1" gradientTransform="matrix(102 98 -111 115 119 56)" gradientUnits="userSpaceOnUse">
          <stop stopColor="white" stopOpacity=".96" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <filter id={`${id}-shadow`} x="32" y="12" width="296" height="264" colorInterpolationFilters="sRGB" filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="11" />
        </filter>
        <filter id={`${id}-gloss`} x="20" y="10" width="320" height="270" colorInterpolationFilters="sRGB" filterUnits="userSpaceOnUse">
          <feGaussianBlur in="SourceAlpha" stdDeviation="2.5" />
          <feOffset dy="5" />
          <feComponentTransfer>
            <feFuncA type="linear" slope=".16" />
          </feComponentTransfer>
          <feMerge>
            <feMergeNode />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <ellipse cx="180" cy="237" rx="100" ry="15" fill="#315B83" fillOpacity=".2" filter={`url(#${id}-shadow)`} />
      <g filter={`url(#${id}-gloss)`}>
        {variant === "landing-hero" && (
          <g>
            <path d="M180 25 273 61v65c0 65-38 105-93 139-55-34-93-74-93-139V61l93-36Z" fill={`url(#${id}-porcelain)`} stroke="white" strokeWidth="4" />
            <path d="M180 36 262 68v57c0 56-31 91-82 123-51-32-82-67-82-123V68l82-32Z" fill={`url(#${id}-blue)`} fillOpacity=".32" />
            <path d="M180 25 273 61v65c0 65-38 105-93 139-55-34-93-74-93-139V61l93-36Z" fill={`url(#${id}-shine)`} />
            <path d="M160 73h40v45h45v40h-45v45h-40v-45h-45v-40h45V73Z" fill={`url(#${id}-chrome)`} stroke="white" strokeWidth="3" />
            <g transform="rotate(-37 214 177)">
              <rect x="194" y="158" width="83" height="32" rx="16" fill={`url(#${id}-lime)`} stroke="white" strokeWidth="3" />
              <path d="M235 159v30" stroke="#71932A" strokeOpacity=".48" strokeWidth="2" />
              <path d="M202 166c9-6 19-7 29-5" stroke="white" strokeOpacity=".9" strokeWidth="3" strokeLinecap="round" />
            </g>
            <g stroke="white" strokeOpacity=".54" strokeWidth="1.2">
              <path d="m89 65 91 41 93-45M82 95l98 26 99-26M82 126l98-5 99 5M91 159l89-38 89 38M113 193l67-72 67 72M126 222l54-101 54 101M125 48l55 58 55-58" />
              <path d="m111 63 14 159m44-115 11 163m47-163-11 163m43-207-14 159" />
              <path d="m125 106 74-33 74 33m-188 53 95-38 94 38m-161 34 67-72 68 72" />
            </g>
          </g>
        )}

        {variant === "ophthalmology" && (
          <g>
            <path d="M54 141c29-50 71-76 126-76s97 26 126 76c-29 50-71 76-126 76s-97-26-126-76Z" fill={`url(#${id}-porcelain)`} stroke="white" strokeWidth="4" />
            <path d="M61 141c27-42 66-63 119-63s92 21 119 63c-27 42-66 63-119 63s-92-21-119-63Z" fill={`url(#${id}-shine)`} />
            <ellipse cx="180" cy="141" rx="58" ry="59" fill={`url(#${id}-chrome)`} stroke="white" strokeWidth="3" />
            <circle cx="180" cy="141" r="39" fill={`url(#${id}-blue)`} stroke="white" strokeWidth="3" />
            <circle cx="180" cy="141" r="21" fill={`url(#${id}-chrome)`} />
            <circle cx="180" cy="141" r="11" fill="#193D65" />
            <ellipse cx="168" cy="127" rx="9" ry="5" transform="rotate(-38 168 127)" fill="white" fillOpacity=".86" />
            <g stroke="white" strokeOpacity=".55" strokeWidth="1.2">
              <path d="m56 141 66-49 58 49 58-49 68 49m-250 0 66 49 58-49 58 49 68-49M83 108l26 66m28-88 12 110m62-110-12 110m62-88-26 66" />
              <path d="m122 92 19 98m78-98-19 98M91 123l61 18 28-49 29 49 61-18" />
            </g>
          </g>
        )}

        {variant === "pharmacy-capsule" && (
          <g transform="rotate(-34 180 140)">
            <rect x="93" y="92" width="174" height="96" rx="48" fill={`url(#${id}-chrome)`} stroke="white" strokeWidth="4" />
            <path d="M180 94h39a46 46 0 0 1 0 92h-39V94Z" fill={`url(#${id}-lime)`} />
            <path d="M180 94v92" stroke="white" strokeWidth="4" />
            <path d="M110 121c13-19 37-29 60-27" stroke="white" strokeOpacity=".92" strokeWidth="7" strokeLinecap="round" />
            <path d="M190 102h25a38 38 0 0 1 0 76h-25" stroke="#9BBC40" strokeOpacity=".45" strokeWidth="2" />
            <g stroke="white" strokeOpacity=".55" strokeWidth="1.2">
              <path d="m102 111 78 30 80-30m-167 29 87 1 87-1m-78-47v94m-35-88 35 41 35-41m-64 78 29-37 30 37" />
            </g>
          </g>
        )}

        {variant === "clinical-report" && (
          <g transform="rotate(-5 180 142)">
            <path d="m106 45 148 18v168l-148-18V45Z" fill={`url(#${id}-porcelain)`} stroke="white" strokeWidth="4" />
            <path d="m119 64 122 15v126l-122-15V64Z" fill={`url(#${id}-blue)`} fillOpacity=".22" />
            <rect x="155" y="36" width="51" height="23" rx="11.5" fill={`url(#${id}-chrome)`} stroke="white" strokeWidth="3" />
            <path d="M132 100h68m-68 16h43m-43 16h56" stroke="#7198BF" strokeOpacity=".75" strokeWidth="4" strokeLinecap="round" />
            <path d="M132 168h99" stroke="#A6C8E8" strokeWidth="2" />
            <path d="m132 168 18-1 9-17 13 34 16-45 12 37 10-13 21 1" stroke="#4F8DC7" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="158" cy="150" r="5" fill={`url(#${id}-lime)`} />
            <circle cx="188" cy="139" r="5" fill={`url(#${id}-lime)`} />
            <g stroke="white" strokeOpacity=".52" strokeWidth="1.2">
              <path d="m107 79 147 17m-147 24 147 16m-147 24 147 16m-147 24 147 16m-123-170 11 168m38-165 8 168m37-164 4 168" />
              <path d="m129 142 30 10 29-30 30 26 24-11" />
            </g>
          </g>
        )}

        {variant === "doctor-handoff" && (
          <g>
            <path d="M119 52v76c0 34 22 58 53 58s53-24 53-58V52" stroke={`url(#${id}-chrome)`} strokeWidth="21" strokeLinecap="round" />
            <path d="M119 52v76c0 34 22 58 53 58s53-24 53-58V52" stroke="white" strokeOpacity=".8" strokeWidth="3" strokeLinecap="round" />
            <rect x="101" y="35" width="36" height="43" rx="18" fill={`url(#${id}-porcelain)`} stroke="white" strokeWidth="3" />
            <rect x="207" y="35" width="36" height="43" rx="18" fill={`url(#${id}-porcelain)`} stroke="white" strokeWidth="3" />
            <path d="M225 141v24c0 34 15 50 42 50" stroke={`url(#${id}-chrome)`} strokeWidth="17" strokeLinecap="round" />
            <circle cx="269" cy="215" r="27" fill={`url(#${id}-lime)`} stroke="white" strokeWidth="4" />
            <circle cx="269" cy="215" r="13" fill={`url(#${id}-chrome)`} stroke="white" strokeWidth="2" />
            <g stroke="white" strokeOpacity=".54" strokeWidth="1.2">
              <path d="m119 52 53 30 53-30m-106 37 53 25 53-25m-106 37 53 17 53-17m-95 48 42-31 42 31m-48-136 6 136m45-136-6 136M225 165l44 50m-28-28 56 1m-37-23 32 45" />
            </g>
          </g>
        )}
      </g>
    </svg>
  );
}
