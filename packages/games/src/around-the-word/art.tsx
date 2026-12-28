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
