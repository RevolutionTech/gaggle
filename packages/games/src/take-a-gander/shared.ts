import { type GameMeta, isSingleWord, type PlayerId, playerTextSchema } from "@gaggle/game-kit";
import { z } from "zod";

export const meta: GameMeta = {
  id: "take-a-gander",
  name: "Take a Gander",
  description: "Everyone can read the labels on your cartons but you. Work out what they say.",
  designer: "Lucas Connors",
  genres: ["Cooperative", "Word Guessing"],
  minPlayers: 3,
  maxPlayers: 12,
};

export const FRUITS = ["mango", "pineapple", "coconut", "dragonfruit"] as const;
export type Fruit = (typeof FRUITS)[number];

/** Each has a different fruit. */
export const CARTONS_EACH = 2;
/** Words in the final list that belong to nobody. */
export const EXTRA_WORDS = 15;
export const MAX_CLUE_LENGTH = 20;

/** Fewer players see fewer words, so each of them gives more clues. */
export function cluesEach(players: number): number {
  if (players <= 3) return 4;
  if (players <= 5) return 3;
  return players <= 9 ? 2 : 1;
}

export const sameWord = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const fruit = z.enum(FRUITS);
const cartonSchema = z.object({ player: z.string().max(64), fruit });
/** Names a carton. Nobody has two with the same fruit. */
export type CartonRef = z.infer<typeof cartonSchema>;

export const actionSchema = z.discriminatedUnion("type", [
  /** Gives a clue to one or more of the other players' cartons. */
  z.object({
    type: z.literal("clue"),
    word: playerTextSchema(MAX_CLUE_LENGTH).refine(isSingleWord, "Not a single word"),
    cartons: z
      .array(cartonSchema)
      .min(1)
      .max(meta.maxPlayers * CARTONS_EACH),
  }),
  /** Says which of your own cartons the clue is about, if any. */
  z.object({ type: z.literal("pick"), fruits: z.array(fruit).max(CARTONS_EACH) }),
  /** Says what is on your labels, in the order of your cartons. */
  z.object({ type: z.literal("guess"), words: z.array(z.string().max(40)).length(CARTONS_EACH) }),
  /** Takes back `pick` or `guess` while others are still deciding. */
  z.object({ type: z.literal("edit") }),
]);
export type Action = z.infer<typeof actionSchema>;

/**
 * - `clue`: anyone with a clue left may give it.
 * - `pick`: everyone but the clue's giver picks from their own cartons.
 * - `guess`: the clues have run out, and everyone guesses their words.
 */
export type Phase = "clue" | "pick" | "guess" | "over";

export interface Carton {
  fruit: Fruit;
  /** Null when the label faces away from the viewer. */
  word: string | null;
  /** What its owner guessed. Null until the game is over. */
  guess: string | null;
}

export interface Seat {
  player: PlayerId;
  cluesLeft: number;
  cartons: readonly Carton[];
}

/** Who picked a kind of fruit, and how many of them were right. */
export interface Tally {
  fruit: Fruit;
  pickers: readonly PlayerId[];
  right: number;
}

export interface Clue {
  giver: PlayerId;
  word: string;
  /** Only for the giver, until the game is over. */
  cartons: readonly CartonRef[] | null;
  /** Null while players are still picking. Leaves out fruit that nobody picked. */
  tallies: readonly Tally[] | null;
}

export interface View {
  phase: Phase;
  /** Everyone still playing. */
  seats: readonly Seat[];
  /** In the order they were given. While players pick, the last one is what they pick for. */
  clues: readonly Clue[];
  /** Who has yet to pick or guess. Empty in the other phases. */
  waiting: readonly PlayerId[];
  /** Null until you have picked for the current clue. */
  yourPicks: readonly Fruit[] | null;
  /** What your labels might say, once it is time to guess. */
  yourOptions: readonly string[] | null;
  yourGuess: readonly string[] | null;
  /** Too few players were left to finish. */
  cutShort: boolean;
}
