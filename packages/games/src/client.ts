import { type ClientGame, defineClientGame } from "@gaggle/game-kit/client";
import { meta as playground } from "./playground/shared.ts";
import { Playground } from "./playground/ui.tsx";
import { meta as ticTacToe } from "./tic-tac-toe/shared.ts";
import { TicTacToe } from "./tic-tac-toe/ui.tsx";

/** Every playable game, in the order the host sees them. */
export const clientGames: readonly ClientGame[] = [
  defineClientGame(ticTacToe, TicTacToe),
  defineClientGame(playground, Playground),
];
