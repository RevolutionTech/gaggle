import type { ReactNode } from "react";

const NAVY = "var(--color-navy)";

export function NorthStarIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" aria-hidden="true" className={className} fill="var(--color-yellow)">
      <path d="M255.9 19.77C241.5 109.6 229.4 163 196.2 196.2s-86.6 45.3-176.43 59.7C109.6 270.3 163 282.4 196.2 315.7c33.2 33.2 45.3 86.6 59.7 176.5c14.4-89.9 26.5-143.3 59.7-176.6c33.3-33.2 86.7-45.3 176.6-59.7c-89.9-14.4-143.3-26.5-176.5-59.7c-33.3-33.2-45.4-86.6-59.8-176.43M423 89c-45.8 33.1-81 56.9-112.4 70.2c5.1 9.4 11 17.4 17.8 24.2s14.8 12.7 24.3 17.9c13.4-31.4 37.2-66.6 70.3-112.3m-333.94.06C122.2 134.8 145.9 169.9 159.2 201.2c9.4-5.1 17.4-11 24.2-17.8s12.7-14.8 17.8-24.2c-31.3-13.3-66.4-37-112.14-70.14M352.7 310.5c-9.5 5.2-17.5 11.1-24.3 17.9s-12.7 14.8-17.9 24.3C342 366 377.2 389.8 423 423c-33.2-45.8-57-81-70.3-112.5m-193.5.1C145.9 342 122.1 377.2 89 423c45.7-33.1 80.9-56.9 112.3-70.3c-5.2-9.5-11.1-17.5-17.9-24.3s-14.8-12.7-24.2-17.8" />
    </svg>
  );
}

/** Objects in the night sky, each with its own outline so that pairs can be told apart. */
const TOKENS: readonly ReactNode[] = [
  // A planet with a ring.
  <g key="planet" transform="translate(5 5) scale(.92)">
    <path d="M5 12a7 7 0 1 0 14 0a7 7 0 1 0-14 0" fill="var(--color-coral)" />
    <path
      d="M18.816 13.58c2.292 2.138 3.546 4 3.092 4.9c-.745 1.46-5.783-.259-11.255-3.838c-5.47-3.579-9.304-7.664-8.56-9.123c.464-.91 2.926-.444 5.803.805"
      fill="none"
    />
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
