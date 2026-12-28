import { type ClientGame, defineClientGame } from "@gaggle/game-kit/client";
import { PlaygroundHelp } from "./playground/help.tsx";
import { meta as playground } from "./playground/shared.ts";
import playgroundSplash from "./playground/splash.svg";
import { Playground } from "./playground/ui.tsx";
import { SurfwordsHelp } from "./surfwords/help.tsx";
import { meta as surfwords } from "./surfwords/shared.ts";
import surfwordsSplash from "./surfwords/splash.svg";
import { Surfwords } from "./surfwords/ui.tsx";
import { meta as ticTacToe } from "./tic-tac-toe/shared.ts";
import ticTacToeSplash from "./tic-tac-toe/splash.svg";
import { TicTacToe } from "./tic-tac-toe/ui.tsx";

/** Every playable game, in the order the host sees them. */
export const clientGames: readonly ClientGame[] = [
  defineClientGame(surfwords, surfwordsSplash, Surfwords, SurfwordsHelp),
  defineClientGame(ticTacToe, ticTacToeSplash, TicTacToe),
  defineClientGame(playground, playgroundSplash, Playground, PlaygroundHelp),
];
