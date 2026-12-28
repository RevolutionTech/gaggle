import { type ClientGame, defineClientGame } from "@gaggle/game-kit/client";
import { AroundTheWordHelp } from "./around-the-word/help.tsx";
import { meta as aroundTheWord } from "./around-the-word/shared.ts";
import aroundTheWordSplash from "./around-the-word/splash.svg";
import { AroundTheWord } from "./around-the-word/ui.tsx";
import { PlaygroundHelp } from "./playground/help.tsx";
import { meta as playground } from "./playground/shared.ts";
import playgroundSplash from "./playground/splash.svg";
import { Playground } from "./playground/ui.tsx";
import { SkippingRocksHelp } from "./skipping-rocks/help.tsx";
import { meta as skippingRocks } from "./skipping-rocks/shared.ts";
import skippingRocksSplash from "./skipping-rocks/splash.svg";
import { SkippingRocks } from "./skipping-rocks/ui.tsx";
import { SurfwordsHelp } from "./surfwords/help.tsx";
import { meta as surfwords } from "./surfwords/shared.ts";
import surfwordsSplash from "./surfwords/splash.svg";
import { Surfwords } from "./surfwords/ui.tsx";

/** Every playable game, in the order the host sees them. */
export const clientGames: readonly ClientGame[] = [
  defineClientGame(surfwords, surfwordsSplash, Surfwords, SurfwordsHelp),
  defineClientGame(skippingRocks, skippingRocksSplash, SkippingRocks, SkippingRocksHelp),
  defineClientGame(aroundTheWord, aroundTheWordSplash, AroundTheWord, AroundTheWordHelp),
  defineClientGame(playground, playgroundSplash, Playground, PlaygroundHelp),
];
