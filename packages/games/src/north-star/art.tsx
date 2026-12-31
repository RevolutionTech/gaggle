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
  <g key="comet" transform="translate(5 5) scale(.917)" fill="var(--color-teal)">
    <path d="m21 3l-5 9h5l-6.891 7.086A6.5 6.5 0 1 1 5.254 9.58L13 3l-1 5z" />
    <path d="M7 14.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0" />
  </g>,
  // A satellite.
  <g
    key="satellite"
    transform="translate(5 5) scale(.917)"
    strokeWidth="1.5"
    fill="var(--color-teal)"
  >
    <path d="M16.201 7.799a4.1 4.1 0 0 0 5.799 0L16.201 2a4.1 4.1 0 0 0 0 5.799M16 8l-1.5 1.5m.332 3.501c.602-.602.903-.903.903-1.277c0-.375-.3-.676-.903-1.278L13.555 9.17c-.602-.602-.903-.903-1.278-.903c-.374 0-.675.3-1.277.903l-4.206 4.206a2.71 2.71 0 1 0 3.832 3.832zm.637 3.855l1.387-1.387c.654-.654.981-.981 1.388-.981s.733.327 1.387.98l1.388 1.388c.654.654.981.981.981 1.388s-.327.733-.981 1.387L19.63 21.02c-.654.654-.98.981-1.387.981s-.734-.327-1.388-.981l-1.385-1.39c-.654-.654-.981-.98-.981-1.387s.327-.734.98-1.388M2.981 4.369L4.37 2.98c.653-.653.979-.98 1.386-.98s.734.327 1.388.981L8.53 4.37c.654.654.981.98.981 1.387s-.327.734-.98 1.388L7.143 8.53c-.654.654-.981.981-1.388.981s-.733-.327-1.387-.98L2.98 7.143C2.327 6.49 2 6.163 2 5.756s.327-.733.981-1.387M16 16l-2-2m-4-4L8 8" />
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
      {open ? (
        <>
          <path d="M2.062 12.348a1 1 0 0 1 0-.696a10.75 10.75 0 0 1 19.876 0a1 1 0 0 1 0 .696a10.75 10.75 0 0 1-19.876 0" />
          <circle cx="12" cy="12" r="3" />
        </>
      ) : (
        <>
          <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575a1 1 0 0 1 0 .696a10.8 10.8 0 0 1-1.444 2.49m-6.41-.679a3 3 0 0 1-4.242-4.242" />
          <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151a1 1 0 0 1 0-.696a10.75 10.75 0 0 1 4.446-5.143M2 2l20 20" />
        </>
      )}
    </svg>
  );
}
