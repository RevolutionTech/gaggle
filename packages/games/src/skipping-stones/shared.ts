import type { GameMeta, PlayerId } from "@gaggle/game-kit";
import { z } from "zod";

export const meta: GameMeta = {
  id: "skipping-stones",
  name: "Skipping Stones",
  description: "Two geese skip stones across a pond to collect what floats in it.",
  genres: ["Abstract", "Puzzle"],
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

export const DIRECTIONS = ["up", "down", "left", "right"] as const;
/** As player 0 sees the pond. */
export type Direction = (typeof DIRECTIONS)[number];

const cellSchema = z
  .number()
  .int()
  .min(0)
  .max(COLUMNS * ROWS - 1);

/** Slides cards into an empty cell from one side, in the direction given. */
const shiftSchema = z.object({ cell: cellSchema, direction: z.enum(DIRECTIONS) });
export type Shift = z.infer<typeof shiftSchema>;

/**
 * A whole turn: a shift if the player wants one, and then a skip. `stone` is a position in
 * `Pond.stones`, and `card` the id of the card to move it to.
 */
export const actionSchema = z.object({
  shift: shiftSchema.nullable(),
  stone: z.number().int().min(0).max(3),
  card: cellSchema,
});
export type Action = z.infer<typeof actionSchema>;

export interface Collected {
  id: number;
  thing: Thing;
}

/** Enough to replay the last turn one step at a time. */
export interface LastMove {
  seat: Seat;
  /** The pond once a row or column had shifted, or null if the player did not shift one. */
  shifted: Pond | null;
  /** The pond once the stone had moved, before anything turned over. */
  moved: Pond;
  /** The pond once the stone had turned over, and what is around it too if it rippled. */
  flipped: Pond;
  collected: readonly Collected[];
}

export type Result =
  { type: "win"; winner: Seat } | { type: "draw" } | { type: "forfeit"; winner: Seat };

export interface View {
  /** The players by seat. */
  players: readonly [PlayerId, PlayerId];
  pond: Pond;
  /** What each player has collected, by seat. */
  collected: readonly [readonly Collected[], readonly Collected[]];
  /** How many turns have been taken. */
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

const STEPS: Record<Direction, readonly [row: number, column: number]> = {
  up: [-1, 0],
  down: [1, 0],
  left: [0, -1],
  right: [0, 1],
};

/** The cells from one towards the edge of the pond, nearest first and without itself. */
function cellsBeyond(cell: number, direction: Direction, backwards = false): number[] {
  const [rows, columns] = STEPS[direction];
  const sign = backwards ? -1 : 1;
  const cells: number[] = [];
  let row = Math.floor(cell / COLUMNS) + rows * sign;
  let column = (cell % COLUMNS) + columns * sign;
  while (row >= 0 && row < ROWS && column >= 0 && column < COLUMNS) {
    cells.push(row * COLUMNS + column);
    row += rows * sign;
    column += columns * sign;
  }
  return cells;
}

/** Every shift that would move a card: one for each side of an empty cell that has a card. */
export function shiftsOf(pond: Pond): Shift[] {
  const taken = new Set(pond.cards.map((card) => card.cell));
  return Array.from({ length: COLUMNS * ROWS }, (_, cell) => cell)
    .filter((cell) => !taken.has(cell))
    .flatMap((cell) =>
      DIRECTIONS.filter((direction) => {
        const [behind] = cellsBeyond(cell, direction, true);
        return behind !== undefined && taken.has(behind);
      }).map((direction) => ({ cell, direction })),
    );
}

/**
 * Slides every card behind the empty cell forwards, until they touch each other and the next
 * card ahead, or the edge of the pond. Stones ride along on their cards.
 */
export function shiftPond(pond: Pond, { cell, direction }: Shift): Pond {
  const at = new Map(pond.cards.map((card) => [card.cell, card]));
  const ahead = cellsBeyond(cell, direction);
  const blocked = ahead.findIndex((c) => at.has(c));
  const free = [cell, ...(blocked === -1 ? ahead : ahead.slice(0, blocked))].reverse();
  const behind = cellsBeyond(cell, direction, true);
  const places = [...free, ...behind];
  const moved = new Map(
    behind.flatMap((c) => at.get(c) ?? []).map((card, i) => [card.id, places[i] ?? card.cell]),
  );
  return {
    ...pond,
    cards: pond.cards.map((card) => ({ ...card, cell: moved.get(card.id) ?? card.cell })),
  };
}

/** Everything a player could do with their turn. */
export const turnsOf = (pond: Pond, seat: Seat): Action[] =>
  [null, ...shiftsOf(pond)].flatMap((shift) => {
    const shifted = shift ? shiftPond(pond, shift) : pond;
    return shifted.stones.flatMap((stone, i) =>
      stone.seat === seat
        ? destinations(shifted, stone).map((card) => ({ shift, stone: i, card: card.id }))
        : [],
    );
  });

export function scoreOf(collected: readonly Collected[]) {
  const counts = THINGS.map((thing) => collected.filter((card) => card.thing === thing).length);
  const cards = collected.length;
  const bonus = Math.max(...counts);
  return { counts, cards, bonus, total: cards + bonus };
}
