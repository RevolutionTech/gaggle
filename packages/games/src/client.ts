import { type ClientGame, defineClientGame } from "@gaggle/game-kit/client";
import { credits as aroundTheWordCredits } from "./around-the-word/credits.ts";
import { AroundTheWordHelp } from "./around-the-word/help.tsx";
import { meta as aroundTheWord } from "./around-the-word/shared.ts";
import aroundTheWordSplash from "./around-the-word/splash.svg";
import { AroundTheWord } from "./around-the-word/ui.tsx";
import { credits as northStarCredits } from "./north-star/credits.ts";
import { NorthStarHelp } from "./north-star/help.tsx";
import { meta as northStar } from "./north-star/shared.ts";
import northStarSplash from "./north-star/splash.svg";
import { NorthStar } from "./north-star/ui.tsx";
import { PlaygroundHelp } from "./playground/help.tsx";
import { meta as playground } from "./playground/shared.ts";
import playgroundSplash from "./playground/splash.svg";
import { Playground } from "./playground/ui.tsx";
import { credits as plumpedTogetherCredits } from "./plumped-together/credits.ts";
import { PlumpedTogetherHelp } from "./plumped-together/help.tsx";
import { meta as plumpedTogether } from "./plumped-together/shared.ts";
import plumpedTogetherSplash from "./plumped-together/splash.svg";
import { PlumpedTogether } from "./plumped-together/ui.tsx";
import { credits as skippingStonesCredits } from "./skipping-stones/credits.ts";
import { SkippingStonesHelp } from "./skipping-stones/help.tsx";
import { meta as skippingStones } from "./skipping-stones/shared.ts";
import skippingStonesSplash from "./skipping-stones/splash.svg";
import { SkippingStones } from "./skipping-stones/ui.tsx";
import { credits as surfwordsCredits } from "./surfwords/credits.ts";
import { SurfwordsHelp } from "./surfwords/help.tsx";
import { meta as surfwords } from "./surfwords/shared.ts";
import surfwordsSplash from "./surfwords/splash.svg";
import { Surfwords } from "./surfwords/ui.tsx";
import { credits as takeAGanderCredits } from "./take-a-gander/credits.ts";
import { TakeAGanderHelp } from "./take-a-gander/help.tsx";
import { meta as takeAGander } from "./take-a-gander/shared.ts";
import takeAGanderSplash from "./take-a-gander/splash.svg";
import { TakeAGander } from "./take-a-gander/ui.tsx";
import { credits as tieAraCredits } from "./tie-ara/credits.ts";
import { TieAraHelp } from "./tie-ara/help.tsx";
import { meta as tieAra } from "./tie-ara/shared.ts";
import tieAraSplash from "./tie-ara/splash.svg";
import { TieAra } from "./tie-ara/ui.tsx";
import { credits as trickPaperScissorsCredits } from "./trick-paper-scissors/credits.ts";
import { TrickPaperScissorsHelp } from "./trick-paper-scissors/help.tsx";
import { meta as trickPaperScissors } from "./trick-paper-scissors/shared.ts";
import trickPaperScissorsSplash from "./trick-paper-scissors/splash.svg";
import { TrickPaperScissors } from "./trick-paper-scissors/ui.tsx";

/** Every playable game. */
export const clientGames: readonly ClientGame[] = [
  defineClientGame(surfwords, surfwordsSplash, Surfwords, SurfwordsHelp, surfwordsCredits),
  defineClientGame(
    skippingStones,
    skippingStonesSplash,
    SkippingStones,
    SkippingStonesHelp,
    skippingStonesCredits,
  ),
  defineClientGame(
    aroundTheWord,
    aroundTheWordSplash,
    AroundTheWord,
    AroundTheWordHelp,
    aroundTheWordCredits,
  ),
  defineClientGame(
    plumpedTogether,
    plumpedTogetherSplash,
    PlumpedTogether,
    PlumpedTogetherHelp,
    plumpedTogetherCredits,
  ),
  defineClientGame(
    trickPaperScissors,
    trickPaperScissorsSplash,
    TrickPaperScissors,
    TrickPaperScissorsHelp,
    trickPaperScissorsCredits,
  ),
  defineClientGame(northStar, northStarSplash, NorthStar, NorthStarHelp, northStarCredits),
  defineClientGame(tieAra, tieAraSplash, TieAra, TieAraHelp, tieAraCredits),
  defineClientGame(
    takeAGander,
    takeAGanderSplash,
    TakeAGander,
    TakeAGanderHelp,
    takeAGanderCredits,
  ),
  defineClientGame(playground, playgroundSplash, Playground, PlaygroundHelp),
];
