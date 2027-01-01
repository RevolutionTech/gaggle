import { cleanText, type GameMeta, type PlayerId, playerTextSchema } from "@gaggle/game-kit";
import { z } from "zod";

export const meta: GameMeta = {
  id: "surfwords",
  name: "Surfwords",
  description: "Sort words onto boards together, then all try to name each board the same way.",
  designer: "Lucas Connors",
  genres: ["Party", "Cooperative", "Word Association"],
  minPlayers: 2,
  maxPlayers: 12,
};

export const BOARD_COUNT = 6;
export const DISPLAY_SIZE = 10;
/** Guessing starts once every board has this many words. */
export const MIN_WORDS = 2;
export const MAX_GUESS_LENGTH = 30;

/** Boards open one at a time: the first empty one, and all those before it. */
export function isOpen(boards: readonly (readonly string[])[], board: number): boolean {
  return boards.slice(0, board).every((words) => words.length > 0);
}

/** Counts the words placed so far. */
export const moveNumber = (boards: readonly (readonly string[])[]) => boards.flat().length;

/** A guess is the name that a player gives a board. */
export const guessSchema = playerTextSchema(MAX_GUESS_LENGTH);
/** Like a guess, but may still be blank or use a word from its board. */
const draftSchema = z
  .string()
  .max(MAX_GUESS_LENGTH * 4)
  .transform(cleanText)
  .refine((text) => text.length <= MAX_GUESS_LENGTH, "Too long");

export const actionSchema = z.discriminatedUnion("type", [
  /** Moves a word, by its position in the display, onto a board. */
  z.object({
    type: z.literal("place"),
    /** The `moveNumber` this was made at, so that a late or repeated tap does not count. */
    move: z.number().int().min(0),
    word: z.number().int().min(0),
    board: z
      .number()
      .int()
      .min(0)
      .max(BOARD_COUNT - 1),
  }),
  /** Keeps unfinished guesses, one per board. Allowed while words are still being placed. */
  z.object({ type: z.literal("save"), guesses: z.array(draftSchema).length(BOARD_COUNT) }),
  z.object({ type: z.literal("finish"), guesses: z.array(guessSchema).length(BOARD_COUNT) }),
  /** Takes back `finish` while others are still guessing. */
  z.object({ type: z.literal("edit") }),
]);
export type Action = z.infer<typeof actionSchema>;

export type Phase = "place" | "guess" | "over";

export interface BoardResult {
  /** Players whose guesses match are in one group. The largest group comes first. */
  groups: readonly (readonly { player: PlayerId; guess: string }[])[];
  points: number;
}

export interface Result {
  boards: readonly BoardResult[];
  score: number;
  maxScore: number;
}

export interface View {
  phase: Phase;
  /** The words to choose from. Empty after the first phase. */
  display: readonly string[];
  boards: readonly (readonly string[])[];
  /** Whose turn it is to place a word, or null after the first phase. */
  turn: PlayerId | null;
  lastMove: { player: PlayerId; word: string; board: number } | null;
  /** Who has not finished guessing. */
  waiting: readonly PlayerId[];
  /** Your own guesses so far, one per board. Null when watching. */
  yourGuesses: readonly string[] | null;
  /** Null until the end, and when too many players left to finish. */
  result: Result | null;
}
