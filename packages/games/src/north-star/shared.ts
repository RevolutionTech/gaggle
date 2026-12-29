import { type GameMeta, type PlayerId, playerTextSchema } from "@gaggle/game-kit";
import { z } from "zod";

export const meta: GameMeta = {
  id: "north-star",
  name: "North Star",
  description: "Navigate your way to the secret word, guided only by where your clues are placed.",
  genres: ["Party", "Cooperative", "Word Association"],
  minPlayers: 2,
  maxPlayers: 12,
};

export const MAX_GUESSES = 10;
export const GUESSES_PER_ROUND = 2;
export const HAND_SIZE = 4;
/** Pairs of "as" tokens. */
export const TOKEN_PAIRS = 4;
/** Places on each spectrum. An odd number, so that one is exactly in the middle. */
export const SLOTS = 13;
export const MAX_GUESS_LENGTH = 20;

export const DIFFICULTIES = ["Easy", "Medium", "Hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** Case, accents, hyphens and apostrophes do not matter when comparing guesses. */
export const guessKey = (word: string) =>
  word
    .normalize("NFKD")
    .replace(/[^\p{L}]/gu, "")
    .toLowerCase();

export const isSingleWord = (text: string) => /^\p{L}+(?:[-'’]+\p{L}+)*$/u.test(text);

const guessSchema = playerTextSchema(MAX_GUESS_LENGTH).refine(isSingleWord, "Not a single word");
const slot = z
  .number()
  .int()
  .min(0)
  .max(SLOTS - 1);
const guessPosition = z
  .number()
  .int()
  .min(0)
  .max(MAX_GUESSES - 1);
const adjective = z.string().max(20);

/** Slots count down from IS and MORE RELEVANT at 0. No two cards on a spectrum share one. */
const boardSchema = z.object({
  /** In the order they were played. */
  adjectives: z.array(z.object({ word: adjective, slot })).max(SLOTS),
  /** The slot of each guess, in the order they were made. */
  guesses: z.array(slot).max(MAX_GUESSES),
  /** Pairs of "as" tokens, each joining an adjective to a guess by its position. */
  links: z.array(z.object({ adjective, guess: guessPosition })).max(TOKEN_PAIRS),
});
export type Board = z.infer<typeof boardSchema>;

export const actionSchema = z.discriminatedUnion("type", [
  /** Volunteers to be the Guide. */
  z.object({ type: z.literal("guide") }),
  /** Stops being the Guide, before seeing a word. */
  z.object({ type: z.literal("stepDown") }),
  /** Draws the secret word. */
  z.object({ type: z.literal("difficulty"), difficulty: z.enum(DIFFICULTIES) }),
  /**
   * The Guide's whole turn: the board with the new cards on it and any adjustments, and the
   * adjectives left in hand to swap for new ones.
   */
  z.object({
    type: z.literal("arrange"),
    board: boardSchema,
    swap: z.array(adjective).max(HAND_SIZE),
  }),
  /** Puts a guess to the group, in place of any before it. */
  z.object({ type: z.literal("suggest"), word: guessSchema }),
  /** Makes the suggestion the group's guess. Names it, in case it has just been replaced. */
  z.object({ type: z.literal("lockIn"), word: z.string().max(MAX_GUESS_LENGTH) }),
]);
export type Action = z.infer<typeof actionSchema>;

/**
 * - `volunteer`: there is no Guide.
 * - `difficulty`: the Guide chooses how hard the word is.
 * - `clue`: the Guide plays adjectives.
 * - `guess`: everyone else agrees on a guess.
 * - `place`: the Guide places that guess.
 */
export type Phase = "volunteer" | "difficulty" | "clue" | "guess" | "place" | "over";

/** `stopped` when too few players are left. */
export type Result = "won" | "lost" | "stopped";

export interface View {
  phase: Phase;
  /** Everyone still playing, the Guide included. */
  players: readonly PlayerId[];
  guide: PlayerId | null;
  difficulty: Difficulty | null;
  board: Board;
  /** Every guess so far. The latest has no slot on the board until the Guide places it. */
  guesses: readonly string[];
  suggestion: { player: PlayerId; word: string } | null;
  result: Result | null;
  /** Null for everyone but the Guide until the game is over. */
  secretWord: string | null;
  /** Null for everyone but the Guide. */
  yourHand: readonly string[] | null;
}

/** How many adjectives the Guide plays next. The first round has two. */
export const cluesToPlay = (board: Board) => (board.adjectives.length === 0 ? 2 : 1);

/** Whether a guess, counting from 0, is the first since the Guide played an adjective. */
export const startsRound = (guess: number) => guess % GUESSES_PER_ROUND === 0;
