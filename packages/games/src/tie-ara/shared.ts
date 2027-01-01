import type { GameMeta, PlayerId } from "@gaggle/game-kit";
import { z } from "zod";

export const meta: GameMeta = {
  id: "tie-ara",
  name: "Tie-ara",
  description: "Outbid everyone for the finest jewelry, but watch out for ties and fakes.",
  designer: "Lucas Connors",
  genres: ["Bidding", "Set Collection"],
  minPlayers: 3,
  maxPlayers: 5,
};

export const ROUNDS = 5;
export const LOTS_PER_ROUND = 4;

/** What everyone's bid cards are worth at the start. */
export const STARTING_BIDS = [2, 5, 9, 13, 16] as const;
/** Ties cannot push a bid card below this. One that ties at it is blocked for that lot. */
export const LOWEST_BID = 1;

/** One brooch for each of these, worth that many points. */
export const BROOCHES = [3, 4, 4, 5, 6, 6, 7] as const;
/** What a whole collection of each number of rings is worth, starting from none. */
export const RINGS = [0, 2, 5, 9, 14, 20] as const;
export const NECKLACES = [0, 1, 4, 9, 16, 25] as const;
export const TIARAS = 5;
export const MOST_TIARAS = 10;
export const SECOND_MOST_TIARAS = 5;
export const GLASS_POINTS = -5;

/**
 * Glass costs points. Whoever takes stolen goods gives up a piece they have won, or the next one
 * they win if they have none. Whoever takes counterfeit cash sits out the next lot that is not a
 * fake.
 */
export const FAKES = ["glass", "stolen", "counterfeit"] as const;

export type Lot =
  | { kind: "brooch"; points: number }
  | { kind: "ring" | "necklace" | "tiara" }
  | { kind: "fake"; fake: (typeof FAKES)[number] };

const position = z.number().int().min(0).max(99);
export const actionSchema = z.discriminatedUnion("type", [
  /** Bids one of your cards, by its position. */
  z.object({ type: z.literal("bid"), card: position }),
  /** Takes back `bid` while others are still choosing. */
  z.object({ type: z.literal("edit") }),
  /** Chooses a piece to give up for stolen goods, by its position. */
  z.object({ type: z.literal("lose"), index: position }),
]);
export type Action = z.infer<typeof actionSchema>;

/** During `piece`, whoever took stolen goods chooses what to give up. */
export type Phase = "bid" | "piece" | "over";

export interface BidCard {
  value: number;
  /** Used this round. It comes back in the next one. */
  spent: boolean;
  /** Tied at the lowest value, so it cannot be bid again on this lot. */
  blocked: boolean;
}

/** One set of bids, all revealed together. */
export interface Attempt {
  bids: readonly { player: PlayerId; value: number }[];
  /** Whoever tied to take the lot. Empty if one player took it. */
  tied: readonly PlayerId[];
}

/** How a lot ended. */
export interface Result {
  lot: Lot;
  attempts: readonly Attempt[];
  /** Null if every tied player ran out of cards to break the tie with. */
  taker: PlayerId | null;
  /** The piece that this lot's taker gave up for stolen goods, once that is known. */
  lost: Lot | null;
}

export interface Seat {
  player: PlayerId;
  /** What their jewelry is worth so far. */
  points: number;
  /** Positions never change, even when values do. */
  cards: readonly BidCard[];
  won: readonly Lot[];
}

export interface View {
  phase: Phase;
  /** Counts from 1. */
  round: number;
  /** Counts from 1 within the round. */
  lotNumber: number;
  /** What is up for auction, or null once the game is over. */
  lot: Lot | null;
  /** The lot after this one. Null if this is the last. */
  next: Lot | null;
  /** Tied bids so far on this lot. */
  attempts: readonly Attempt[];
  /** The lots that ended when bids were last revealed. Usually one, but none during a tie. */
  recent: readonly Result[];
  seats: readonly Seat[];
  /** Who may bid now. */
  bidders: readonly PlayerId[];
  /** Who took counterfeit cash and has yet to miss a lot for it. They still bid on fakes. */
  sittingOut: PlayerId | null;
  /** Who took stolen goods with no jewelry, and gives up the next piece they win. */
  owesPiece: PlayerId | null;
  /** Who has not bid yet. */
  waiting: readonly PlayerId[];
  /** Who is choosing what to lose. */
  chooser: PlayerId | null;
  /** The position of the card you bid. Nobody else is told until everyone has bid. */
  yourBid: number | null;
  /** Too many players left to finish. */
  cutShort: boolean;
}

export const countOf = (won: readonly Lot[], kind: Lot["kind"]) =>
  won.filter((lot) => lot.kind === kind).length;

/** Players who tie for a place all get its points. A tie for the most leaves no second place. */
export function tiaraPoints(count: number, others: readonly number[]): number {
  if (count === 0) return 0;
  const ahead = others.filter((other) => other > count).length;
  return ahead === 0 ? MOST_TIARAS : ahead === 1 ? SECOND_MOST_TIARAS : 0;
}

/** What one player's jewelry is worth, given everyone else's. */
export function scoreOf(won: readonly Lot[], others: readonly (readonly Lot[])[]): number {
  const flat = won.reduce(
    (sum, lot) =>
      sum +
      (lot.kind === "brooch"
        ? lot.points
        : lot.kind === "fake" && lot.fake === "glass"
          ? GLASS_POINTS
          : 0),
    0,
  );
  return (
    flat +
    (RINGS[countOf(won, "ring")] ?? 0) +
    (NECKLACES[countOf(won, "necklace")] ?? 0) +
    tiaraPoints(
      countOf(won, "tiara"),
      others.map((pieces) => countOf(pieces, "tiara")),
    )
  );
}
