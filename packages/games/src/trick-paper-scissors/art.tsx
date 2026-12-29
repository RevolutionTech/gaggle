import type { Card, Suit } from "./shared.ts";

const NAVY = "var(--color-navy)";

const TINTS: Record<Suit, string> = {
  rock: "bg-navy/15",
  paper: "bg-teal/30",
  scissors: "bg-coral/30",
  star: "bg-yellow/50",
};

export const SUIT_NAMES: Record<Suit, string> = {
  rock: "Rock",
  paper: "Paper",
  scissors: "Scissors",
  star: "Stars",
};

export const cardName = ({ suit, rank }: Card) =>
  `${suit === "star" ? "Star" : SUIT_NAMES[suit]} ${rank}`;

export function SuitIcon({ suit, className = "" }: { suit: Suit; className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke={NAVY}
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {suit === "rock" && (
        <>
          <path d="M5 34L10 18L23 8L38 14L44 31L37 41H12Z" fill="#a9b4be" />
          <path d="M10 18L22 22L38 14M22 22L25 41" />
        </>
      )}
      {suit === "paper" && (
        <>
          <path d="M9 4H29L39 14V44H9Z" fill="#ffffff" />
          <path d="M29 4V14H39M16 23H32M16 30H32M16 37H26" />
        </>
      )}
      {suit === "scissors" && (
        <>
          <path d="M15 32L32 4M33 32L16 4" strokeWidth="5" />
          <circle cx="12" cy="37" r="7" fill="var(--color-coral)" />
          <circle cx="36" cy="37" r="7" fill="var(--color-coral)" />
        </>
      )}
      {suit === "star" && (
        <path
          d="M24 4L30 18L45 19L33 29L37 44L24 36L11 44L15 29L3 19L18 18Z"
          fill="var(--color-yellow)"
        />
      )}
    </svg>
  );
}

/** The front of a card. Fills the width it is given. */
export function CardFace({ card }: { card: Card }) {
  return (
    <span className="block w-full overflow-hidden rounded-lg border-2 border-navy bg-white">
      <span className={`flex flex-col items-center py-1 ${TINTS[card.suit]}`}>
        <span className="font-extrabold text-xl leading-tight">{card.rank}</span>
        <SuitIcon suit={card.suit} className="size-7" />
      </span>
    </span>
  );
}
