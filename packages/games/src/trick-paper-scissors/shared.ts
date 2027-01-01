import type { GameMeta, PlayerId } from "@gaggle/game-kit";
import { z } from "zod";

export const meta: GameMeta = {
  id: "trick-paper-scissors",
  name: "Trick Paper Scissors",
  description: "Win tricks with rock, paper and scissors, but never the most.",
  designer: "Lucas Connors",
  genres: ["Trick-taking"],
  minPlayers: 3,
  maxPlayers: 5,
};

/**
 * How many cards everyone is dealt. Eleven is prime, so the players who took any tricks
 * cannot all tie for the most. Somebody scores unless one player takes every trick.
 */
export const TRICKS = 11;

export const SUITS = ["rock", "paper", "scissors", "star"] as const;
export type Suit = (typeof SUITS)[number];

/** The suit that trumps each suit when it is led. Stars are never trumped and never trump. */
export const TRUMPS: Readonly<Record<Suit, Suit | null>> = {
  rock: "paper",
  paper: "scissors",
  scissors: "rock",
  star: null,
};

/** The highest rank in each suit, which starts at 1. Makes exactly enough cards to deal. */
export const DECKS: Readonly<Record<number, { star: number; others: number }>> = {
  3: { star: 6, others: 9 },
  4: { star: 5, others: 13 },
  5: { star: 7, others: 16 },
};

const cardSchema = z.object({ suit: z.enum(SUITS), rank: z.number().int().min(1).max(16) });
export type Card = z.infer<typeof cardSchema>;

export const actionSchema = z.discriminatedUnion("type", [
  /** Chooses the card to pass to the next player. */
  z.object({ type: z.literal("pass"), card: cardSchema }),
  /** Takes back `pass` while others are still choosing. */
  z.object({ type: z.literal("edit") }),
  z.object({ type: z.literal("play"), card: cardSchema }),
  /** Deals the next round. Anyone may do this. */
  z.object({ type: z.literal("next") }),
]);
export type Action = z.infer<typeof actionSchema>;

export type Phase = "pass" | "play" | "score" | "over";

export interface Play {
  player: PlayerId;
  card: Card;
}

export interface Seat {
  player: PlayerId;
  /** From finished rounds, including this one once it is finished. */
  points: number;
  /** Tricks won this round. */
  tricks: number;
  /** Points from this round, or null until it is finished. */
  earned: number | null;
}

export interface View {
  phase: Phase;
  /** Counts from 1. */
  round: number;
  rounds: number;
  /** Everyone still playing, in turn order. Each passes a card to the next. */
  seats: readonly Seat[];
  /** Who leads the current trick. */
  leader: PlayerId;
  /** Whose turn it is to play a card. Null outside the play phase. */
  turn: PlayerId | null;
  /** Who has not chosen a card to pass. */
  waiting: readonly PlayerId[];
  /** Null when watching. */
  yourHand: readonly Card[] | null;
  /** The card you chose to pass. Still in your hand until everyone has chosen. */
  yourPass: Card | null;
  /** The card that was passed to you. Null until everyone has chosen. */
  yourGift: Card | null;
  /** Counts from 1. */
  trickNumber: number;
  trick: readonly Play[];
  /** The last finished trick of this round. */
  lastTrick: readonly Play[] | null;
  /** Someone who left during this round, so that it was dealt again. */
  redealtAfter: PlayerId | null;
  /** Too many players left to finish. */
  cutShort: boolean;
}

export const sameCard = (a: Card, b: Card) => a.suit === b.suit && a.rank === b.rank;

/** Players must follow the suit that was led if they can. */
export function mayPlay(hand: readonly Card[], trick: readonly Play[], card: Card): boolean {
  const led = trick[0]?.card.suit;
  return led === undefined || card.suit === led || !hand.some(({ suit }) => suit === led);
}

/** The highest trump, or else the highest card of the suit that was led. */
export function winningPlay(trick: readonly Play[]): Play | undefined {
  const led = trick[0]?.card.suit;
  if (led === undefined) return undefined;
  const best = (wanted: Suit | null) =>
    trick
      .filter(({ card }) => card.suit === wanted)
      .toSorted((a, b) => b.card.rank - a.card.rank)[0];
  return best(TRUMPS[led]) ?? best(led);
}
