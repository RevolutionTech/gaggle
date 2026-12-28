import type { Game } from "@gaggle/game-kit";
import { playground } from "./playground/logic.ts";
import { ticTacToe } from "./tic-tac-toe/logic.ts";

/** Every playable game. Server only: the web build fails if it reaches this file. */
export const games: readonly Game[] = [ticTacToe, playground];
