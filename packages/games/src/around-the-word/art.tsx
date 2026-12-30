import type { Kind } from "./countries.ts";
import australia from "./flags/australia.svg";
import canada from "./flags/canada.svg";
import egypt from "./flags/egypt.svg";
import france from "./flags/france.svg";
import india from "./flags/india.svg";
import italy from "./flags/italy.svg";
import japan from "./flags/japan.svg";
import mexico from "./flags/mexico.svg";

const NAVY = "#18304a";

interface Drawing {
  /** The width and height of the grid it is drawn on. */
  grid: number;
  /** The width of its lines. Null for a filled shape. */
  line: number | null;
  path: string;
}

/** In the ink of the stamp. `credits.ts` says where most of these come from. */
const DRAWINGS: Record<Kind, Drawing> = {
  landmark: {
    grid: 24,
    line: 2,
    path: "M11 4c0 4.889-2.292 12.111-5 17m7-17c0 4.889 2.292 12.111 5 17M3 21h18M8 14h8m-7-4h6m-5-6h4m-2-2v1.778M10 21s.27-1.406.667-2c.333-.5.666-1 1.333-1s1 .5 1.333 1c.448.672.667 2 .667 2",
  },
  museum: {
    grid: 24,
    line: 2,
    path: "M10 18v-7m1.119-8.795a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949zM14 18v-7m4 7v-7M3 22h18M6 18v-7",
  },
  temple: {
    grid: 48,
    line: 3,
    path: "M24 4V10M12 24Q12 12 24 10Q36 12 36 24ZM10 24H38V43H10ZM20 43V34Q24 28 28 34V43",
  },
  castle: {
    grid: 24,
    line: 2,
    path: "M10 5V3m4 2V3m1 18v-3a3 3 0 0 0-6 0v3m9-18v8m0-6H6m16 6H2M22 9v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9m4-6v8",
  },
  mountain: { grid: 48, line: 3, path: "M4 41L19 12L28 29L33 21L44 41ZM14 22L19 25L23 20" },
  water: {
    grid: 24,
    line: 2,
    path: "M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2c2.5 0 2.5-2 5-2c1.3 0 1.9.5 2.5 1M2 12c.6.5 1.2 1 2.5 1c2.5 0 2.5-2 5-2c2.6 0 2.4 2 5 2c2.5 0 2.5-2 5-2c1.3 0 1.9.5 2.5 1M2 18c.6.5 1.2 1 2.5 1c2.5 0 2.5-2 5-2c2.6 0 2.4 2 5 2c2.5 0 2.5-2 5-2c1.3 0 1.9.5 2.5 1",
  },
  bridge: {
    grid: 256,
    line: null,
    path: "M232 160h-32v-58.66a71.9 71.9 0 0 0 29 21.42a8 8 0 0 0 6-14.83A55.78 55.78 0 0 1 200 56a8 8 0 0 0-16 0a56 56 0 0 1-112 0a8 8 0 0 0-16 0a55.78 55.78 0 0 1-35 51.93a8 8 0 0 0 6 14.83a71.9 71.9 0 0 0 29-21.42V160H24a8 8 0 0 0 0 16h32v24a8 8 0 0 0 16 0v-24h112v24a8 8 0 0 0 16 0v-24h32a8 8 0 0 0 0-16m-88-33.8V160h-32v-33.8a72 72 0 0 0 32 0m-72-25a72.5 72.5 0 0 0 24 19.27V160H72Zm88 58.8v-39.52a72.5 72.5 0 0 0 24-19.27V160Z",
  },
  nature: {
    grid: 256,
    line: null,
    path: "M198.1 62.59a76 76 0 0 0-140.2 0A71.71 71.71 0 0 0 16 127.8C15.9 166 48 199 86.14 200a72.1 72.1 0 0 0 33.86-7.53V232a8 8 0 0 0 16 0v-39.53a72.2 72.2 0 0 0 32 7.53h1.82c38.18-1 70.29-34 70.18-72.2a71.71 71.71 0 0 0-41.9-65.21M169.45 184A56.08 56.08 0 0 1 136 174v-41l43.58-21.78a8 8 0 1 0-7.16-14.32L136 115.06V88a8 8 0 0 0-16 0v51.06l-36.42-18.22a8 8 0 1 0-7.16 14.32L120 156.94v17a56 56 0 0 1-33.45 10c-29.65-.71-54.63-26.42-54.55-56.1A55.77 55.77 0 0 1 67.11 76a8 8 0 0 0 4.53-4.67a60 60 0 0 1 112.72 0a8 8 0 0 0 4.53 4.67A55.79 55.79 0 0 1 224 127.84c.08 29.68-24.9 55.39-54.55 56.16",
  },
  city: {
    grid: 256,
    line: null,
    path: "M240 208h-8V88a8 8 0 0 0-8-8h-64a8 8 0 0 0-8 8v40h-48V40a8 8 0 0 0-8-8H32a8 8 0 0 0-8 8v168h-8a8 8 0 0 0 0 16h224a8 8 0 0 0 0-16M168 96h48v112h-48Zm-16 48v64h-48v-64ZM40 48h48v160H40Zm32 24v16a8 8 0 0 1-16 0V72a8 8 0 0 1 16 0m0 48v16a8 8 0 0 1-16 0v-16a8 8 0 0 1 16 0m0 48v16a8 8 0 0 1-16 0v-16a8 8 0 0 1 16 0m48 16v-16a8 8 0 0 1 16 0v16a8 8 0 0 1-16 0m64 0v-16a8 8 0 0 1 16 0v16a8 8 0 0 1-16 0m0-48v-16a8 8 0 0 1 16 0v16a8 8 0 0 1-16 0",
  },
};

export function KindIcon({ kind, className = "" }: { kind: Kind; className?: string }) {
  const { grid, line, path } = DRAWINGS[kind];
  return (
    <svg
      viewBox={`0 0 ${grid} ${grid}`}
      aria-hidden="true"
      className={className}
      fill={line === null ? "currentColor" : "none"}
      stroke={line === null ? "none" : "currentColor"}
      strokeWidth={line ?? 0}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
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

const FLAGS: Record<string, string> = {
  Australia: australia,
  Canada: canada,
  Egypt: egypt,
  France: france,
  India: india,
  Italy: italy,
  Japan: japan,
  Mexico: mexico,
};

/** Decorative, because the country's name is always beside it. */
export function Flag({ country, className = "" }: { country: string; className?: string }) {
  return (
    <img
      src={FLAGS[country]}
      alt=""
      width={20}
      height={15}
      className={`w-auto rounded-sm outline-2 outline-navy ${className}`}
    />
  );
}
