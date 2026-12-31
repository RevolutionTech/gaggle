import type { ReactNode } from "react";

const NAVY = "var(--color-navy)";

export function NorthStarIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="var(--color-yellow)">
      <path d="M12 0L14 10L24 12L14 14L12 24L10 14L0 12L10 10Z" />
      <path d="M5 5L12 9.5L19 5L14.5 12L19 19L12 14.5L5 19L9.5 12Z" />
    </svg>
  );
}

/** Objects in the night sky, each with its own outline so that pairs can be told apart. */
const TOKENS: readonly ReactNode[] = [
  // A planet with a ring.
  <g key="planet">
    <circle cx="16" cy="16" r="7" fill="var(--color-coral)" />
    <path d="M10 18.5C2 24 5 25 16 19.5S30 8 22 12.5" fill="none" />
  </g>,
  // A comet.
  <g key="comet">
    <path d="M7 16L25 6L17 25C13 28 5 22 7 16Z" fill="var(--color-teal)" />
    <circle cx="12" cy="20" r="5.5" fill="var(--color-yellow)" />
  </g>,
  // A satellite.
  <g key="satellite" transform="rotate(-35 16 16)">
    <path d="M4 12H11V20H4ZM21 12H28V20H21Z" fill="var(--color-teal)" />
    <path d="M11 16H21M16 11V7" />
    <path d="M13 11H19V21H13Z" fill="#ffffff" />
  </g>,
  // A black hole: light bent around it, and a disc of dust crossing in front.
  <g key="black-hole" transform="rotate(-20 16 16)">
    <circle cx="16" cy="16" r="9" fill="var(--color-yellow)" />
    <circle cx="16" cy="16" r="5.5" fill={NAVY} />
    <path d="M3 17Q16 14 29 17Q16 23 3 17Z" fill="var(--color-coral)" strokeWidth="1.5" />
  </g>,
];

/** One of a pair of "as" tokens. */
export function AsToken({ pair, className = "" }: { pair: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={className}
      stroke={NAVY}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="16" cy="16" r="15" fill="#ffffff" />
      {TOKENS[pair]}
    </svg>
  );
}

/** An eye, crossed out to hide something and open to show it. */
export function EyeIcon({ open, className = "" }: { open: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 12C6 3 18 3 22 12C18 21 6 21 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {!open && <path d="M4 3L20 21" />}
    </svg>
  );
}
