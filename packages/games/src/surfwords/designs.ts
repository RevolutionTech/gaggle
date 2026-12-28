import { BOARD_COUNT } from "./shared.ts";

const NAVY = "var(--color-navy)";
const YELLOW = "var(--color-yellow)";
const CORAL = "var(--color-coral)";
const TEAL = "var(--color-teal)";
const TEAL_DEEP = "var(--color-teal-deep)";
const WHITE = "#ffffff";

const stripes = (angle: number, a: string, b: string, width: number) =>
  `repeating-linear-gradient(${angle}deg, ${a} 0 ${width}px, ${b} ${width}px ${width * 2}px)`;

/** One CSS background per board. The patterns differ too, for anyone who cannot tell the colours apart. */
const DESIGNS: readonly string[] = [
  // Upright stripes
  stripes(90, CORAL, WHITE, 10),
  // Polka dots
  `radial-gradient(circle, ${WHITE} 4px, transparent 4.5px) 0 0 / 16px 16px ${TEAL}`,
  // Diagonal stripes
  stripes(45, YELLOW, NAVY, 9),
  // Checks
  `repeating-conic-gradient(${TEAL_DEEP} 0 25%, ${WHITE} 0 50%) 0 0 / 20px 20px`,
  // Sun rays
  `repeating-conic-gradient(from 0deg at 50% 100%, ${YELLOW} 0 9deg, ${CORAL} 9deg 18deg)`,
  // Hoops
  stripes(0, TEAL, NAVY, 8),
  // Scales, like small waves
  `radial-gradient(circle at 50% 100%, ${WHITE} 0 5px, ${TEAL_DEEP} 5.5px 9px, ${WHITE} 9.5px 12px, transparent 12.5px) 0 0 / 24px 12px ${TEAL_DEEP}`,
  // Grid
  `linear-gradient(${NAVY} 2px, transparent 2px) 0 0 / 14px 14px, linear-gradient(90deg, ${NAVY} 2px, transparent 2px) 0 0 / 14px 14px, ${YELLOW}`,
  // Diamonds
  `linear-gradient(45deg, ${WHITE} 25%, transparent 25% 75%, ${WHITE} 75%) 0 0 / 18px 18px, linear-gradient(-45deg, ${WHITE} 25%, transparent 25% 75%, ${WHITE} 75%) 0 0 / 18px 18px, ${CORAL}`,
  // Night sky
  `radial-gradient(circle, ${YELLOW} 2.5px, transparent 3px) 0 0 / 22px 22px, radial-gradient(circle, ${WHITE} 1.5px, transparent 2px) 11px 11px / 22px 22px, ${NAVY}`,
];

export const designOf = (board: number) => ({ background: DESIGNS[board % BOARD_COUNT] });
