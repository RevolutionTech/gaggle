import { defineGame, type PlayerId } from "@gaggle/game-kit";
import {
  type Action,
  actionSchema,
  type Card,
  COLUMNS,
  type Collected,
  type Direction,
  destinations,
  type LastMove,
  meta,
  neighbours,
  type Pond,
  type Result,
  ROWS,
  type Seat,
  type Stone,
  scoreOf,
  showing,
  stoneOn,
  THINGS,
  type View,
} from "./shared.ts";

export interface State {
  players: readonly [PlayerId, PlayerId];
  pond: Pond;
  collected: readonly [readonly Collected[], readonly Collected[]];
  moves: number;
  last: LastMove | null;
  result: Result | null;
}

const DIRECTIONS: readonly Direction[] = ["up", "down", "left", "right"];

/** Every pair of different things, twice. */
const DECK = THINGS.flatMap((a, i) =>
  THINGS.slice(i + 1).flatMap((b): [typeof a, typeof b][] => [
    [a, b],
    [a, b],
  ]),
);

/**
 * In the 2nd and 4th columns of each player's nearest row. Each player's left stone starts
 * smooth, and player 1 looks from the other side, so their left is on our right.
 */
const STONES: readonly Stone[] = [
  { seat: 0, card: 16, ripple: false },
  { seat: 0, card: 18, ripple: true },
  { seat: 1, card: 3, ripple: false },
  { seat: 1, card: 1, ripple: true },
];

export const skippingStones = defineGame<State, Action, View>({
  meta,
  stateVersion: 1,
  actionSchema,

  setup(players, { random }) {
    const [first, second] = random.shuffle(players);
    if (!first || !second) throw new Error("Skipping Stones needs two players");
    const cards = random
      .shuffle(DECK)
      .map((sides, cell): Card => ({ id: cell, sides, up: random.pick([0, 1]), cell }));
    return {
      players: [first, second],
      pond: { cards, stones: STONES },
      collected: [[], []],
      moves: 0,
      last: null,
      result: null,
    };
  },

  act(state, action, player, { random }) {
    const seat = turnOf(state);
    const stone = state.pond.stones[action.stone];
    if (state.players[seat] !== player || stone?.seat !== seat) return null;
    const target = destinations(state.pond, stone).find((card) => card.id === action.card);
    if (!target) return null;

    const landed: Stone = { ...stone, card: target.id, ripple: !stone.ripple };
    const moved = { ...state.pond, stones: state.pond.stones.with(action.stone, landed) };
    const rippled = landed.ripple ? spreadRipple(moved, landed) : null;
    const settled = rippled ?? moved;

    const matches = destinations(settled, landed).filter(
      (card) => showing(card) === showing(target),
    );
    const collected = matches.map((card): Collected => ({ id: card.id, thing: showing(card) }));
    const drift = matches.length > 0 ? random.pick(DIRECTIONS) : null;
    const left = settled.cards.filter((card) => !matches.includes(card));

    const next: State = {
      ...state,
      pond: { ...settled, cards: drift ? closeUp(left, drift) : left },
      collected: state.collected.with(seat, [
        ...state.collected[seat],
        ...collected,
      ]) as unknown as State["collected"],
      moves: state.moves + 1,
      last: { seat, moved, rippled, collected, drift },
    };
    return canMove(next.pond, turnOf(next)) ? next : { ...next, result: resultOf(next) };
  },

  // Nothing is secret, so everyone gets the same view.
  view: (state) => ({ ...state, turn: state.result ? null : turnOf(state) }),

  phaseKey: (state) => `move-${state.moves}`,

  awaiting: (state) => [state.players[turnOf(state)]],

  removePlayer(state, player) {
    return { ...state, result: { type: "forfeit", winner: state.players[0] === player ? 1 : 0 } };
  },

  isOver: (state) => state.result !== null,
});

const turnOf = (state: State): Seat => (state.moves % 2 === 0 ? 0 : 1);

const canMove = (pond: Pond, seat: Seat) =>
  pond.stones.some((stone) => stone.seat === seat && destinations(pond, stone).length > 0);

/** Turns over everything beside a stone. A card under another stone stays: that stone turns over. */
function spreadRipple(pond: Pond, from: Stone): Pond {
  const beside = new Set(neighbours(pond, from.card).map((card) => card.id));
  return {
    cards: pond.cards.map((card) =>
      beside.has(card.id) && !stoneOn(pond, card) ? { ...card, up: card.up === 0 ? 1 : 0 } : card,
    ),
    stones: pond.stones.map((stone) =>
      beside.has(stone.card) ? { ...stone, ripple: !stone.ripple } : stone,
    ),
  };
}

/** Slides every card as far as it goes in one direction. Stones ride along on their cards. */
function closeUp(cards: readonly Card[], direction: Direction): Card[] {
  const sideways = direction === "left" || direction === "right";
  const lineOf = ({ cell }: Card) => (sideways ? Math.floor(cell / COLUMNS) : cell % COLUMNS);
  const placeOf = ({ cell }: Card) => (sideways ? cell % COLUMNS : Math.floor(cell / COLUMNS));
  const lastPlace = (sideways ? COLUMNS : ROWS) - 1;
  const toEnd = direction === "right" || direction === "down";

  // A whole line can be gone. Close that gap too, or the pond would split into islands.
  const lines = [...new Set(cards.map(lineOf))].sort((a, b) => a - b);
  return cards.map((card) => {
    const ahead = cards.filter(
      (other) =>
        lineOf(other) === lineOf(card) &&
        (toEnd ? placeOf(other) > placeOf(card) : placeOf(other) < placeOf(card)),
    ).length;
    const place = toEnd ? lastPlace - ahead : ahead;
    const line = (lines[0] ?? 0) + lines.indexOf(lineOf(card));
    return { ...card, cell: sideways ? line * COLUMNS + place : place * COLUMNS + line };
  });
}

function resultOf({ collected }: State): Result {
  const difference = scoreOf(collected[0]).total - scoreOf(collected[1]).total;
  if (difference === 0) return { type: "draw" };
  return { type: "win", winner: difference > 0 ? 0 : 1 };
}
