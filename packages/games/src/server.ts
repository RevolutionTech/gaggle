import type { Game } from "@gaggle/game-kit";
import { aroundTheWord } from "./around-the-word/logic.ts";
import { northStar } from "./north-star/logic.ts";
import { playground } from "./playground/logic.ts";
import { plumpedTogether } from "./plumped-together/logic.ts";
import { skippingStones } from "./skipping-stones/logic.ts";
import { surfwords } from "./surfwords/logic.ts";
import { takeAGander } from "./take-a-gander/logic.ts";
import { tieAra } from "./tie-ara/logic.ts";
import { trickPaperScissors } from "./trick-paper-scissors/logic.ts";

/** Every playable game. Server only: the web build fails if it reaches this file. */
export const games: readonly Game[] = [
  surfwords,
  skippingStones,
  aroundTheWord,
  plumpedTogether,
  trickPaperScissors,
  northStar,
  tieAra,
  takeAGander,
  playground,
];
