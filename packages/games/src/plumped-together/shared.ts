import type { GameMeta, PlayerId } from "@gaggle/game-kit";
import { z } from "zod";

export const meta: GameMeta = {
  id: "plumped-together",
  name: "Plumped Together",
  description: "Bring the object that best fits your category, then match everyone else's.",
  designer: "Lucas Connors",
  genres: ["Party", "Deduction"],
  minPlayers: 3,
  maxPlayers: 8,
};

export const ROUNDS = 3;
export const HAND_SIZE = 5;

const position = z.number().int().min(0);

export const actionSchema = z.discriminatedUnion("type", [
  /** Brings an object, by its position in the hand. */
  z.object({ type: z.literal("bring"), object: position }),
  /** Matches another player's object to a category. Takes the category off any other object. */
  z.object({ type: z.literal("match"), player: z.string().max(64), category: position }),
  /** Hands in the matches, once every object has one. */
  z.object({ type: z.literal("finish") }),
  /** Takes back `bring` or `finish` while others are still deciding. */
  z.object({ type: z.literal("edit") }),
  /** Reveals the next object, or goes on once all are revealed. Anyone may do this. */
  z.object({ type: z.literal("next") }),
]);
export type Action = z.infer<typeof actionSchema>;

export type Phase = "bring" | "match" | "reveal" | "over";

/** For each other player, the position of the category matched to their object. */
export type Matches = Readonly<Record<PlayerId, number>>;

/** What everyone can see once all the objects are on the blanket. */
export interface Table {
  objects: readonly { player: PlayerId; object: string }[];
  /** One for each object and a decoy, shuffled. */
  categories: readonly string[];
}

export interface Reveal {
  player: PlayerId;
  /** Which category their object was for. */
  category: number;
  guesses: readonly { player: PlayerId; category: number }[];
}

export interface View {
  phase: Phase;
  /** Counts from 1. */
  round: number;
  /** Everyone still playing, the highest score first. Counts only what has been revealed. */
  scores: readonly { player: PlayerId; points: number }[];
  /** Who has not finished bringing or matching. */
  waiting: readonly PlayerId[];
  /** Null when watching, and after the first phase. */
  yourHand: readonly string[] | null;
  /** The object you brought. Null until you do. */
  yourObject: string | null;
  yourCategory: string | null;
  /** Empty until you start matching. */
  yourMatches: Matches;
  table: Table | null;
  /** The objects revealed so far, in the order of the table. */
  reveals: readonly Reveal[];
  /** The position of the category nobody had. Null until all objects are revealed. */
  decoy: number | null;
  /** Too many players left to finish. */
  cutShort: boolean;
}
