import type { GameMeta, PlayerId } from "@gaggle/game-kit";
import { z } from "zod";

export const meta: GameMeta = {
  // From the game's original name. Saved rooms refer to it, so it stays.
  id: "skipping-rocks",
  name: "Skipping Stones",
  description: "Two geese skip stones across a pond to collect what floats in it.",
  genres: ["Abstract"],
  minPlayers: 2,
  maxPlayers: 2,
};

export const COLUMNS = 5;
export const ROWS = 4;

export const THINGS = ["frog", "lily pad", "flower", "log", "fish"] as const;
export type Thing = (typeof THINGS)[number];

/** Player 0 sits at the bottom of the pond and goes first. Player 1 sits at the top. */
export type Seat = 0 | 1;

export interface Card {
  id: number;
  sides: readonly [Thing, Thing];
  /** Which side is showing. */
  up: 0 | 1;
  /** Numbered left to right and then top to bottom, as player 0 sees the pond. */
  cell: number;
}

export interface Stone {
  seat: Seat;
  /** The id of the card it is on. */
  card: number;
  /** Whether the ripple side is showing, rather than the smooth one. */
  ripple: boolean;
}

export interface Pond {
  cards: readonly Card[];
  /** Always the same four, in the same order. */
  stones: readonly Stone[];
}

/** `stone` is a position in `Pond.stones`, and `card` the id of the card to move it to. */
export const actionSchema = z.object({
  stone: z.number().int().min(0).max(3),
  card: z
    .number()
    .int()
    .min(0)
    .max(COLUMNS * ROWS - 1),
});
export type Action = z.infer<typeof actionSchema>;

export interface Collected {
  id: number;
  thing: Thing;
}

/** As player 0 sees the pond. */
export type Direction = "up" | "down" | "left" | "right";

/** Enough to replay the last move one step at a time. */
export interface LastMove {
  seat: Seat;
  /** The pond once the stone had moved and turned over. */
  moved: Pond;
  /** The pond once the ripple had spread, or null if the stone landed smooth side up. */
  rippled: Pond | null;
  collected: readonly Collected[];
  /** Which way the pond closed up, or null if nothing was collected. */
  drift: Direction | null;
}

export type Result =
  { type: "win"; winner: Seat } | { type: "draw" } | { type: "forfeit"; winner: Seat };

export interface View {
  /** The players by seat. */
  players: readonly [PlayerId, PlayerId];
  pond: Pond;
  /** What each player has collected, by seat. */
  collected: readonly [readonly Collected[], readonly Collected[]];
  /** How many moves have been made. */
  moves: number;
  last: LastMove | null;
  /** Whose turn it is, or null once the game is over. */
  turn: Seat | null;
  result: Result | null;
}

export const showing = (card: Card): Thing => card.sides[card.up];

export const stoneOn = (pond: Pond, card: Card): Stone | undefined =>
  pond.stones.find((stone) => stone.card === card.id);

/** The cards directly above, below, left and right of a card. */
export function neighbours(pond: Pond, id: number): Card[] {
  const from = pond.cards.find((card) => card.id === id);
  if (!from) return [];
  return pond.cards.filter(({ cell }) => {
    const rows = Math.abs(Math.floor(cell / COLUMNS) - Math.floor(from.cell / COLUMNS));
    const columns = Math.abs((cell % COLUMNS) - (from.cell % COLUMNS));
    return rows + columns === 1;
  });
}

/** The cards that a stone may move to. */
export const destinations = (pond: Pond, stone: Stone): Card[] =>
  neighbours(pond, stone.card).filter((card) => !stoneOn(pond, card));

export function scoreOf(collected: readonly Collected[]) {
  const counts = THINGS.map((thing) => collected.filter((card) => card.thing === thing).length);
  const cards = collected.length;
  const bonus = Math.max(...counts);
  return { counts, cards, bonus, total: cards + bonus };
}
