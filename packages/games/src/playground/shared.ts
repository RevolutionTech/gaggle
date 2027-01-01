import {
  type Answers,
  type Drawing,
  drawingSchema,
  type GameMeta,
  type PlayerId,
  playerTextSchema,
} from "@gaggle/game-kit";
import { z } from "zod";

/** Not a finished game: it exists to try out every part of the game kit on real phones. */
export const meta: GameMeta = {
  id: "playground",
  name: "Playground",
  description: "Draw a secret word, make up fake titles, then spot the real one.",
  genres: [],
  minPlayers: 2,
  maxPlayers: 12,
  visible: false,
};

export const MAX_TITLE_LENGTH = 40;

export const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("drawing"), drawing: drawingSchema }),
  z.object({ type: z.literal("title"), title: playerTextSchema(MAX_TITLE_LENGTH) }),
  z.object({ type: z.literal("vote"), option: z.number().int().min(0) }),
  z.object({ type: z.literal("continue") }),
]);
export type Action = z.infer<typeof actionSchema>;

export type Phase = "draw" | "write" | "vote" | "reveal" | "over";

export interface View {
  phase: Phase;
  round: number;
  rounds: number;
  /** Two teams, including anyone who has since left. */
  teams: readonly (readonly PlayerId[])[];
  scores: readonly number[];
  artist: PlayerId;
  /** Only the artist knows this before the reveal. */
  word: string | null;
  /** Null until the artist has finished. Before that it is streamed. */
  drawing: Drawing | null;
  /** Whose answer is still missing in this phase. */
  waiting: readonly PlayerId[];
  /** The titles to vote on, in the same order for everyone. */
  options: readonly string[] | null;
  /** Your own title, which you may not vote for. */
  yourOption: number | null;
  yourVote: number | null;
  reveal: {
    realOption: number;
    /** Who made up each title. Null for the real one and for the game's own fakes. */
    authors: readonly (PlayerId | null)[];
    votes: Answers<number>;
  } | null;
}
