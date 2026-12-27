import type { GameMeta, PlayerId } from "@gaggle/game-kit";
import { z } from "zod";

export const meta: GameMeta = {
  id: "tic-tac-toe",
  name: "Tic-Tac-Toe",
  description: "Two players race to get three in a row.",
  minPlayers: 2,
  maxPlayers: 2,
};

/** Cells are numbered 0 to 8, left to right and then top to bottom. */
export const actionSchema = z.object({ cell: z.number().int().min(0).max(8) });
export type Action = z.infer<typeof actionSchema>;

export type Mark = "X" | "O";

export type Result =
  | { type: "win"; winner: PlayerId; cells: readonly number[] }
  | { type: "forfeit"; winner: PlayerId }
  | { type: "draw" };

export interface View {
  board: readonly (Mark | null)[];
  marks: Readonly<Record<Mark, PlayerId>>;
  /** Whose turn it is, or null once the game is over. */
  turn: Mark | null;
  result: Result | null;
}
