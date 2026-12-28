import { cleanText, type GameMeta, type PlayerId, playerTextSchema } from "@gaggle/game-kit";
import { z } from "zod";

export const meta: GameMeta = {
  id: "surfwords",
  name: "Surfwords",
  description: "Sort words onto boards together, then all try to name each board the same way.",
  minPlayers: 2,
  maxPlayers: 12,
};

export const BOARD_COUNT = 10;
export const DISPLAY_SIZE = 10;
/** Guessing starts once every board has this many words. */
export const MIN_WORDS = 2;
export const MAX_GUESS_LENGTH = 30;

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
    word: z.number().int().min(0),
    board: z
      .number()
      .int()
      .min(0)
      .max(BOARD_COUNT - 1),
  }),
  /** Keeps unfinished guesses, one per board, in case the phone reloads. */
  z.object({ type: z.literal("save"), guesses: z.array(draftSchema).length(BOARD_COUNT) }),
  z.object({ type: z.literal("finish"), guesses: z.array(guessSchema).length(BOARD_COUNT) }),
  /** Takes back `finish` while others are still guessing. */
  z.object({ type: z.literal("edit") }),
]);
export type Action = z.infer<typeof actionSchema>;

/** Lower case without accents, for comparing words. */
export const simplify = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Finds a word from the board inside any word of the guess, such as "sun" in "sunflower". */
export function boardWordIn(guess: string, boardWords: readonly string[]): string | undefined {
  const parts = simplify(guess)
    .split(/\s+/)
    .map((part) => part.replace(/\p{P}/gu, ""));
  return boardWords.find((word) => parts.some((part) => part.includes(simplify(word))));
}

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
