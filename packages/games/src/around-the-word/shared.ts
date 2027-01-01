import type { GameMeta, PlayerId } from "@gaggle/game-kit";
import { z } from "zod";

export const meta: GameMeta = {
  id: "around-the-word",
  name: "Around the Word",
  description: "Spell words that hop between countries, and fill your passport with stamps.",
  designer: "Lucas Connors",
  genres: ["Spelling", "Puzzle"],
  minPlayers: 2,
  maxPlayers: 6,
};

export const LETTERS = "abcdefghijklmnopqrstuvwxyz";
/** One lower case letter. */
export type Letter = string;

export const TURN_SECONDS = 90;
/** After a word is turned down, the player has at least this long to spell another. */
export const RETRY_SECONDS = 10;
/** How long each letter of a word takes to replay. */
export const STEP_MS = 800;
/** No word in the list is longer. */
export const MAX_WORD = 30;

export const CLAIMED_POINTS = 1;
export const LOCKED_POINTS = 3;
export const STAMP_POINTS = 1;

const wordSchema = z
  .string()
  .max(MAX_WORD)
  .regex(/^[a-z]+$/);

export const actionSchema = z.discriminatedUnion("type", [
  /** Shows everyone the letters, and starts the clock. */
  z.object({ type: z.literal("ready") }),
  /** Spells a word. `timeUp` means that the phone handed it in because time ran out. */
  z.object({ type: z.literal("spell"), word: wordSchema, timeUp: z.boolean() }),
  /** Asks the others to accept the word that turned out not to be in the word list. */
  z.object({ type: z.literal("propose") }),
  /** Takes back a word instead of asking, or while the others are voting on it. */
  z.object({ type: z.literal("withdraw") }),
  z.object({ type: z.literal("vote"), accept: z.boolean() }),
]);
export type Action = z.infer<typeof actionSchema>;

export interface Tile {
  letter: Letter;
  /**
   * The position in `View.countries` of the country it is in. Player n lives in country n,
   * and the last country is the one in the middle, where nobody lives.
   */
  home: number;
  /** Still usable in words, but nobody can take it. */
  locked: boolean;
}

/**
 * What happened at one letter of a word:
 * - `claim`: crossed into the country, and took the tile
 * - `lock`: crossed into the country, and already had the tile
 * - `blocked`: crossed into the country, but the tile was locked before
 * - `stay`: was in the country already
 */
export type Effect = "claim" | "lock" | "blocked" | "stay";

export interface Step {
  letter: Letter;
  /** The country the tile was in. */
  home: number;
  effect: Effect;
}

/** A page of a passport: a tile, and the country it was in at the time. */
export interface Stamp {
  letter: Letter;
  home: number;
}

/** Enough to replay the last turn one letter at a time. */
export interface LastTurn {
  seat: number;
  /** Null if the player ran out of time. */
  word: string | null;
  /** The tiles before the word was spelled. Empty if there was none. */
  before: readonly Tile[];
  steps: readonly Step[];
  /** The word that the others turned down after time ran out, if there was one. */
  refused: string | null;
}

export interface Result {
  /** Several if they tie. */
  winners: readonly number[];
  /** Whether everyone else left. */
  forfeit: boolean;
}

/** A word that is not in the word list, which counts if every other player accepts it. */
export interface Proposal {
  word: string;
  /** The seats of the players who have accepted it so far. */
  accepted: readonly number[];
  /** Time ran out, so the turn ends if the word is turned down. */
  late: boolean;
}

/**
 * The letters are in sight, and the clock runs, only during `spell`:
 * - `ready`: waiting for the current player to start
 * - `spell`: spelling a word
 * - `confirm`: time ran out on a word that is not in the word list, and the player has yet to say
 *   whether to ask the others about it
 * - `vote`: the others are deciding on a word
 */
export type Stage = "ready" | "spell" | "confirm" | "vote";

export interface View {
  /** In turn order. A player's position here is their seat. */
  players: readonly PlayerId[];
  /** One per player, and then the one in the middle. */
  countries: readonly string[];
  /** All 26, from A to Z. Null while they are hidden. */
  tiles: readonly Tile[] | null;
  /** Each player's points, by seat. */
  scores: readonly number[];
  /** Each player's passport, by seat. */
  stamps: readonly (readonly Stamp[])[];
  /** The seats of players who have left. */
  left: readonly number[];
  /** How many turns have been taken. */
  turns: number;
  /** Whose turn it is, or null once the game is over. */
  turn: number | null;
  stage: Stage;
  proposal: Proposal | null;
  last: LastTurn | null;
  /** The current player's word that is not in the word list. Null for everyone else. */
  unlisted: string | null;
  /** The current player's latest word that the others did not accept. */
  rejected: string | null;
  /** Someone has run out of tiles, so the game ends when everyone has had this round's turn. */
  lastRound: boolean;
  result: Result | null;
}

/**
 * Follows a word from tile to tile. Tiles stay where they are until the word is finished, so
 * the route never changes under the player. Crossing to the same tile twice claims it and
 * then locks it.
 */
export function travel(tiles: readonly Tile[], seat: number, word: string): Step[] {
  let at: number | null = null;
  const taken = new Map<Letter, Effect>();
  return [...word].map((letter) => {
    const tile = tiles.find((t) => t.letter === letter);
    if (!tile) throw new Error("No such tile");
    const { home } = tile;
    if (home === at) return { letter, home, effect: "stay" };
    at = home;
    const before = taken.get(letter);
    if (tile.locked || before === "lock") return { letter, home, effect: "blocked" };
    const effect = home === seat || before === "claim" ? "lock" : "claim";
    taken.set(letter, effect);
    return { letter, home, effect };
  });
}

/** How much each step adds to the score of the player who takes it. */
export const POINTS: Record<Effect, number> = {
  claim: CLAIMED_POINTS + STAMP_POINTS,
  lock: LOCKED_POINTS - CLAIMED_POINTS + STAMP_POINTS,
  blocked: 0,
  stay: 0,
};

export const pointsFor = (steps: readonly Step[]): number =>
  steps.reduce((sum, { effect }) => sum + POINTS[effect], 0);

/** The steps that put a stamp in the passport. */
export const stamped = (steps: readonly Step[]): Step[] =>
  steps.filter(({ effect }) => effect === "claim" || effect === "lock");

/** Moves the tiles once a word is finished. */
export function settle(tiles: readonly Tile[], seat: number, steps: readonly Step[]): Tile[] {
  const visits = stamped(steps);
  return tiles.map((tile) => {
    const effects = visits.filter((s) => s.letter === tile.letter).map((s) => s.effect);
    if (effects.length === 0) return tile;
    return { ...tile, home: seat, locked: effects.includes("lock") };
  });
}

/** `stamps` is how many the player has in their passport. */
export function scoreOf(tiles: readonly Tile[], seat: number, stamps: number) {
  const own = tiles.filter((tile) => tile.home === seat);
  const locked = own.filter((tile) => tile.locked).length;
  const claimed = own.length - locked;
  const total = claimed * CLAIMED_POINTS + locked * LOCKED_POINTS + stamps * STAMP_POINTS;
  return { claimed, locked, total };
}
