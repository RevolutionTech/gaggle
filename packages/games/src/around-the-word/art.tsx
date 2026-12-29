import type { ReactNode } from "react";
import type { Kind } from "./countries.ts";

const NAVY = "#18304a";

/** Drawn on a 48 × 48 grid, in the ink of the stamp. */
const PATHS: Record<Kind, string> = {
  landmark: "M24 5V11M20 11H28L30 24H18ZM18 24L11 43M30 24L37 43M15 32H33M8 43H40",
  museum: "M6 18L24 7L42 18ZM10 40H38M6 44H42M12 18V40M20 18V40M28 18V40M36 18V40",
  temple: "M24 4V10M12 24Q12 12 24 10Q36 12 36 24ZM10 24H38V43H10ZM20 43V34Q24 28 28 34V43",
  castle: "M7 43V13H12V18H17V13H22V22H26V13H31V18H36V13H41V43ZM20 43V34Q24 29 28 34V43",
  mountain: "M4 41L19 12L28 29L33 21L44 41ZM14 22L19 25L23 20",
  water:
    "M5 24Q10 17 15 24T25 24T35 24T45 24M5 33Q10 26 15 33T25 33T35 33T45 33M10 15A6 6 0 0 1 22 15",
  bridge: "M4 34H44M14 42V10M34 42V10M4 30Q12 26 14 12Q24 38 34 12Q36 26 44 30",
  nature: "M24 44V26M24 34L31 28M24 28C10 30 9 16 17 15C17 5 31 5 31 15C39 16 38 30 24 28Z",
  city: "M6 43V22H17V43M17 43V9H31V43M31 43V18H42V43M4 43H44M22 16H26M22 24H26M22 32H26M11 29H12M36 26H37M36 34H37",
};

export function KindIcon({ kind, className = "" }: { kind: Kind; className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[kind]} />
    </svg>
  );
}

export function PassportCover({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 48" aria-hidden="true" className={className} fill="none" strokeWidth="2.5">
      <rect x="2" y="2" width="32" height="44" rx="5" fill="#ed6977" stroke={NAVY} />
      <g stroke="#fff">
        <circle cx="18" cy="20" r="9" />
        <path d="M9 20H27M18 11Q10 20 18 29Q26 20 18 11M10 38H26" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export function Lock({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={className}>
      <path d="M6 9V6.5a4 4 0 0 1 8 0V9" fill="none" stroke={NAVY} strokeWidth="2.5" />
      <rect x="3" y="9" width="14" height="9" rx="2" fill={NAVY} />
    </svg>
  );
}

const UNION_JACK = (
  <>
    <path d="M0 0L15 10M15 0L0 10" stroke="#fff" strokeWidth="2.4" />
    <path d="M0 0L15 10M15 0L0 10" stroke="#c8102e" strokeWidth="1" />
    <path d="M7.5 0V10M0 5H15" stroke="#fff" strokeWidth="3.4" />
    <path d="M7.5 0V10M0 5H15" stroke="#c8102e" strokeWidth="2" />
  </>
);

/** Three bands of equal size. */
const bands = (upright: boolean, ...colours: [string, string, string]) =>
  colours.map((colour, i) => (
    <rect
      key={colour}
      x={upright ? i * 10 : 0}
      y={upright ? 0 : (i * 20) / 3}
      width={upright ? 10 : 30}
      height={upright ? 20 : 20 / 3}
      fill={colour}
    />
  ));

/** Simplified for their size, on a 30 × 20 grid. */
const FLAGS: Record<string, ReactNode> = {
  Australia: (
    <>
      <rect width="30" height="20" fill="#012169" />
      {UNION_JACK}
      <g fill="#fff">
        <circle cx="7.5" cy="15" r="2" />
        <circle cx="23" cy="3.5" r="1.2" />
        <circle cx="19" cy="9" r="1.2" />
        <circle cx="27" cy="8" r="1.2" />
        <circle cx="23" cy="16.5" r="1.2" />
      </g>
    </>
  ),
  Canada: (
    <>
      <rect width="30" height="20" fill="#fff" />
      <path
        d="M0 0H7.5V20H0ZM22.5 0H30V20H22.5ZM15 3L16.5 6L18.2 5.200L17.6 9L20.5 7.500L20 9.500L21.5 10L18 13L18.3 14.200L15.4 13.800V17H14.600V13.800L11.7 14.200L12 13L8.5 10L10 9.500L9.5 7.500L12.4 9L11.8 5.200L13.5 6Z"
        fill="#d80621"
      />
    </>
  ),
  Egypt: (
    <>
      {bands(false, "#ce1126", "#fff", "#000")}
      <path
        d="M15 7L16 8.500L18 8V11.500L16 12.500L15 13.200L14 12.500L12 11.500V8L14 8.500Z"
        fill="#c09300"
      />
    </>
  ),
  France: bands(true, "#0055a4", "#fff", "#ef4135"),
  India: (
    <>
      {bands(false, "#ff9933", "#fff", "#138808")}
      <g fill="none" stroke="#000080" strokeWidth="0.6">
        <circle cx="15" cy="10" r="2.5" />
        <path d="M15 7.500V12.500M12.5 10H17.500M13.2 8.200L16.8 11.800M16.8 8.200L13.2 11.8" />
      </g>
    </>
  ),
  Italy: bands(true, "#009246", "#fff", "#ce2b37"),
  Japan: (
    <>
      <rect width="30" height="20" fill="#fff" />
      <circle cx="15" cy="10" r="6" fill="#bc002d" />
    </>
  ),
  Mexico: (
    <>
      {bands(true, "#006847", "#fff", "#ce1126")}
      <path d="M12 11Q15 15 18 11" fill="none" stroke="#006847" strokeWidth="1.2" />
      <path d="M12.5 9L15 6L17.5 8.500L15.5 11.500H14Z" fill="#8f4620" />
    </>
  ),
};

/** Decorative, because the country's name is always beside it. */
export function Flag({ country, className = "" }: { country: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 30 20"
      aria-hidden="true"
      className={`rounded-sm outline-2 outline-navy ${className}`}
    >
      {FLAGS[country]}
    </svg>
  );
}
