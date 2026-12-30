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
        <g transform="scale(2)" strokeWidth="2">
          <path
            d="M11.264 2.205A4 4 0 0 0 6.42 4.211l-4 8a4 4 0 0 0 1.359 5.117l6 4a4 4 0 0 0 4.438 0l6-4a4 4 0 0 0 1.576-4.592l-2-6a4 4 0 0 0-2.53-2.53z"
            fill="#a9b4be"
          />
          <path d="M11.99 22L14 12l7.822 3.184M14 12L8.47 2.302" />
        </g>
      )}
      {suit === "paper" && (
        <g transform="scale(2)" strokeWidth="2">
          <path
            d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"
            fill="#ffffff"
          />
          <path d="M14 2v5a1 1 0 0 0 1 1h5M10 9H8m8 4H8m8 4H8" />
        </g>
      )}
      {suit === "scissors" && (
        <path
          fillRule="evenodd"
          d="M21 13a8.98 8.98 0 0 1-3.312 6.975S32.154 11 38 11c4.312 0 6.486 2.513 7.367 3.926c.305.489.036 1.084-.511 1.263C41.862 17.167 32.666 20.252 24 24c8.666 3.748 17.862 6.833 20.856 7.811c.547.179.816.774.511 1.263C44.486 34.487 42.312 37 38 37c-5.846 0-20.312-8.975-20.312-8.975a9 9 0 1 1-10.943-.332c1.187-.969 3.139-2.262 5.505-3.693c-2.366-1.431-4.318-2.724-5.506-3.693A9 9 0 1 1 21 13m-9 3a3 3 0 1 0 0-6a3 3 0 0 0 0 6m0 16a3 3 0 1 1 0 6a3 3 0 0 1 0-6"
          fill="var(--color-coral)"
        />
      )}
      {suit === "star" && (
        <path
          transform="scale(2)"
          strokeWidth="2"
          d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z"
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
