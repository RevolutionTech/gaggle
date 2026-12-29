import type { Lot } from "./shared.ts";

const TINTS: Record<Lot["kind"], string> = {
  brooch: "bg-teal/30",
  ring: "bg-yellow/40",
  necklace: "bg-navy/15",
  tiara: "bg-coral/30",
  fake: "bg-white",
};

export const tintOf = ({ kind }: Lot) => TINTS[kind];

const FAKE_NAMES = {
  glass: "Glass gem",
  stolen: "Stolen goods",
  counterfeit: "Counterfeit cash",
} as const;

export function lotName(lot: Lot): string {
  switch (lot.kind) {
    case "brooch":
      return `Brooch worth ${lot.points}`;
    case "ring":
      return "Ring";
    case "necklace":
      return "Necklace";
    case "tiara":
      return "Tiara";
    case "fake":
      return FAKE_NAMES[lot.fake];
  }
}

export function LotIcon({ lot, className = "" }: { lot: Lot; className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="var(--color-navy)"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {lot.kind === "brooch" && (
        <>
          <path
            d="M24 3L30 10L39 9L38 18L45 24L38 30L39 39L30 38L24 45L18 38L9 39L10 30L3 24L10 18L9 9L18 10Z"
            fill="var(--color-yellow)"
          />
          <circle cx="24" cy="24" r="11" fill="var(--color-teal)" />
          {/* A brooch's points are set into its stone. */}
          <text
            x="24"
            y="30"
            textAnchor="middle"
            fontSize="17"
            fontWeight="800"
            stroke="none"
            fill="var(--color-navy)"
          >
            {lot.points}
          </text>
        </>
      )}
      {lot.kind === "ring" && (
        <>
          <circle cx="24" cy="31" r="12" strokeWidth="9" />
          <circle cx="24" cy="31" r="12" stroke="var(--color-yellow)" strokeWidth="4" />
          <path d="M17 3H31L37 10L24 22L11 10Z" fill="var(--color-teal)" />
          <path d="M11 10H37M19 10L24 21L29 10" strokeWidth="2" />
        </>
      )}
      {lot.kind === "necklace" && (
        <>
          <path d="M7 4C7 20 14 29 24 29S41 20 41 4" strokeWidth="7" />
          <path d="M7 4C7 20 14 29 24 29S41 20 41 4" stroke="var(--color-yellow)" strokeWidth="2" />
          <path d="M24 26C30 34 32 36 32 39A8 7 0 0 1 16 39C16 36 18 34 24 26Z" fill="#ed6977" />
        </>
      )}
      {lot.kind === "tiara" && (
        <>
          <path
            d="M4 38L3 17L14 25L24 8L34 25L45 17L44 38Q24 31 4 38Z"
            fill="var(--color-yellow)"
          />
          <circle cx="24" cy="8" r="4" fill="var(--color-coral)" />
          <circle cx="4" cy="16" r="3" fill="var(--color-teal)" />
          <circle cx="44" cy="16" r="3" fill="var(--color-teal)" />
          <path d="M24 20L28 25L24 30L20 25Z" fill="var(--color-coral)" />
        </>
      )}
      {lot.kind === "fake" && lot.fake === "glass" && (
        <>
          <path d="M13 8H35L45 20L24 43L3 20Z" fill="#dce0e4" />
          <path d="M3 20H45M27 8L21 18L28 26L22 33L25 41" />
        </>
      )}
      {lot.kind === "fake" && lot.fake === "stolen" && (
        <>
          <path d="M19 14C5 22 3 44 12 44H36C45 44 43 22 29 14L33 5L24 8L15 5Z" fill="#a9b4be" />
          <path d="M18 14H30M19 25L29 36M29 25L19 36" />
        </>
      )}
      {lot.kind === "fake" && lot.fake === "counterfeit" && (
        <>
          <rect x="3" y="12" width="42" height="25" rx="3" fill="#ffffff" />
          <circle cx="24" cy="24.5" r="7" fill="var(--color-teal)" />
          <path d="M7 42L41 7" stroke="var(--color-coral-deep)" strokeWidth="4" />
        </>
      )}
    </svg>
  );
}
