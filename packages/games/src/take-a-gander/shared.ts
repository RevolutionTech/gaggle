import { type GameMeta, isSingleWord, type PlayerId, playerTextSchema } from "@gaggle/game-kit";
import { z } from "zod";

export const meta: GameMeta = {
  id: "take-a-gander",
  name: "Take a Gander",
  description: "Everyone can read the labels on your boxes but you. Work out what they say.",
  designer: "Lucas Connors",
  genres: ["Cooperative", "Word Guessing"],
  minPlayers: 3,
  maxPlayers: 12,
};

export const MATERIALS = ["cardboard", "wood", "metal", "plastic"] as const;
export type Material = (typeof MATERIALS)[number];

export const MAX_CLUE_LENGTH = 20;
export const MAX_GUESS_LENGTH = 20;
/** Wrong guesses that end the game. */
export const MAX_STRIKES = 3;

export interface Supplies {
  /** Each player's boxes, all of different materials. */
  boxesEach: number;
  /** Clues that only one player can give. */
  ownClues: number;
  /** Clues that anyone can give. Always at least a quarter of them all. */
  sharedClues: number;
}

/** By the number of players. Small groups get more boxes, so that there is enough to link. */
export const SUPPLIES: Readonly<Record<number, Supplies>> = {
  3: { boxesEach: 4, ownClues: 3, sharedClues: 3 },
  4: { boxesEach: 3, ownClues: 2, sharedClues: 4 },
  5: { boxesEach: 2, ownClues: 1, sharedClues: 5 },
  6: { boxesEach: 2, ownClues: 1, sharedClues: 5 },
  7: { boxesEach: 2, ownClues: 1, sharedClues: 6 },
  8: { boxesEach: 2, ownClues: 1, sharedClues: 7 },
  9: { boxesEach: 2, ownClues: 1, sharedClues: 6 },
  10: { boxesEach: 2, ownClues: 1, sharedClues: 5 },
  11: { boxesEach: 2, ownClues: 1, sharedClues: 4 },
  12: { boxesEach: 2, ownClues: 1, sharedClues: 4 },
};

export function suppliesFor(players: number): Supplies {
  const supplies = SUPPLIES[players];
  if (!supplies) throw new Error(`Cannot deal to ${players} players`);
  return supplies;
}

export const sameWord = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** What the owner of a box, or a spectator, is told about its word. */
export interface Hint {
  first: string;
  length: number;
}

export const hintOf = (word: string): Hint => ({
  first: word.charAt(0).toUpperCase(),
  length: word.length,
});

export const fitsHint = (word: string, { first, length }: Hint) =>
  word.length === length && word.charAt(0).toUpperCase() === first;

/** One try at the word on your own box. Everyone sees it. */
export interface Guess {
  player: PlayerId;
  material: Material;
  word: string;
  right: boolean;
  /** How many clues had been given. */
  cluesBefore: number;
}

/** The wrong guesses at the word that a box has now. A right guess ends that word. */
export function wrongWords(guesses: readonly Guess[], player: PlayerId, material: Material) {
  const ofBox = guesses.filter((guess) => guess.player === player && guess.material === material);
  return ofBox.slice(ofBox.findLastIndex((guess) => guess.right) + 1).map((guess) => guess.word);
}

const material = z.enum(MATERIALS);
const boxSchema = z.object({ player: z.string().max(64), material });
/** Names a box. Nobody has two with the same material. */
export type BoxRef = z.infer<typeof boxSchema>;

export const actionSchema = z.discriminatedUnion("type", [
  /** Gives a clue to one or more of the other players' boxes. */
  z.object({
    type: z.literal("clue"),
    word: playerTextSchema(MAX_CLUE_LENGTH).refine(isSingleWord, "Not a single word"),
    boxes: z
      .array(boxSchema)
      .min(1)
      .max(meta.maxPlayers * MATERIALS.length),
  }),
  /** Says which of your own boxes the clue is about, if any. */
  z.object({ type: z.literal("pick"), materials: z.array(material).max(MATERIALS.length) }),
  /** Says what is on the label of one of your own boxes. */
  z.object({ type: z.literal("guess"), material, word: playerTextSchema(MAX_GUESS_LENGTH) }),
  /** Says that you will not guess any more, once the clues have run out. */
  z.object({ type: z.literal("done") }),
  /** Takes back `pick` or `done` while others are still deciding. */
  z.object({ type: z.literal("edit") }),
]);
export type Action = z.infer<typeof actionSchema>;

/**
 * - `clue`: anyone with a clue left may give it.
 * - `pick`: everyone but the clue's giver picks from their own boxes.
 * - `guess`: the clues have run out, and everyone makes their last guesses.
 */
export type Phase = "clue" | "pick" | "guess" | "over";

export interface Box {
  material: Material;
  /** Null when the label faces away from the viewer. */
  word: string | null;
  /** Null when the viewer can read the word. */
  hint: Hint | null;
  /** Its owner guessed it, and it got no new word. */
  solved: boolean;
  /** How many clues had been given when this word arrived. Later ones are about it. */
  labelledAt: number;
}

export interface Seat {
  player: PlayerId;
  /** Clues that only this player can give. */
  ownClues: number;
  boxes: readonly Box[];
}

/** How many of a clue's boxes are made of one material. */
export interface Count {
  material: Material;
  count: number;
}

/** Counts boxes by material, leaving out materials that have none. */
export const countMaterials = (boxes: readonly BoxRef[]): Count[] =>
  MATERIALS.map((material) => ({
    material,
    count: boxes.filter((box) => box.material === material).length,
  })).filter(({ count }) => count > 0);

/** What came of one of a clue's materials. */
export interface Tally {
  material: Material;
  pickers: readonly PlayerId[];
  /** How many of the pickers' boxes the clue was about. */
  right: number;
  /** Players who could have picked this material but did not. */
  passers: readonly PlayerId[];
  /** How many of the passers' boxes the clue was about. */
  missed: number;
}

/** A box in a clue, with the word that it had then. */
export interface ClueBox extends BoxRef {
  word: string;
}

export interface Clue {
  giver: PlayerId;
  word: string;
  /** Everyone is told these along with the word. */
  counts: readonly Count[];
  /** Only for the giver, until the game is over. */
  boxes: readonly ClueBox[] | null;
  /** One for each material in the clue. Null while players are still picking. */
  tallies: readonly Tally[] | null;
}

export interface View {
  phase: Phase;
  /** Everyone still playing. */
  seats: readonly Seat[];
  /** Clues left that anyone can give. */
  sharedClues: number;
  /** In the order they were given. While players pick, the last one is what they pick for. */
  clues: readonly Clue[];
  /** One point for each right guess. */
  score: number;
  strikes: number;
  /** In the order they were made. */
  guesses: readonly Guess[];
  /** Who has yet to pick, or to finish guessing. Empty in the other phases. */
  waiting: readonly PlayerId[];
  /** Null until you have picked for the current clue. */
  yourPicks: readonly Material[] | null;
  /** Too few players were left to finish. */
  cutShort: boolean;
}
