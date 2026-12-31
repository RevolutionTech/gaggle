import { defineGame, type PlayerId } from "@gaggle/game-kit";
import {
  type Action,
  actionSchema,
  type Card,
  type Collected,
  destinations,
  type LastMove,
  meta,
  neighbours,
  type Pond,
  type Result,
  type Seat,
  type Shift,
  type Stone,
  scoreOf,
  shiftPond,
  shiftsOf,
  showing,
  stoneOn,
  THINGS,
  turnsOf,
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
  stateVersion: 2,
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

  act(state, action, player) {
    const seat = turnOf(state);
    if (state.players[seat] !== player) return null;
    const stone = state.pond.stones[action.stone];
    if (stone?.seat !== seat) return null;
    const shifted = action.shift && shifting(state.pond, stone, action.shift);
    if (action.shift && !shifted) return null;
    const pond = shifted ?? state.pond;
    const target = destinations(pond, stone).find((card) => card.id === action.card);
    if (!target) return null;

    const landed: Stone = { ...stone, card: target.id };
    const moved = { ...pond, stones: pond.stones.with(action.stone, landed) };
    const flipped = flipAround(moved, landed);

    const matches = destinations(flipped, landed).filter(
      (card) => showing(card) === showing(target),
    );
    const collected = matches.map((card): Collected => ({ id: card.id, thing: showing(card) }));

    const next: State = {
      ...state,
      pond: { ...flipped, cards: flipped.cards.filter((card) => !matches.includes(card)) },
      collected: state.collected.with(seat, [
        ...state.collected[seat],
        ...collected,
      ]) as unknown as State["collected"],
      moves: state.moves + 1,
      last: { seat, shifted, moved, flipped, collected },
    };
    const stuck = turnsOf(next.pond, turnOf(next)).length === 0;
    return stuck ? { ...next, result: resultOf(next) } : next;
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

/** Returns null if no card would slide that way, or it is not the stone's row or column. */
const shifting = (pond: Pond, stone: Stone, shift: Shift): Pond | null =>
  shiftsOf(pond, stone).some((s) => s.cell === shift.cell && s.direction === shift.direction)
    ? shiftPond(pond, shift)
    : null;

/**
 * Turns over the stone that has just moved. If its ripple side was up, everything beside it
 * turns over too. A card under another stone stays: that stone turns over instead.
 */
function flipAround(pond: Pond, from: Stone): Pond {
  const beside = new Set(from.ripple ? neighbours(pond, from.card).map((card) => card.id) : []);
  return {
    cards: pond.cards.map((card) =>
      beside.has(card.id) && !stoneOn(pond, card) ? { ...card, up: card.up === 0 ? 1 : 0 } : card,
    ),
    stones: pond.stones.map((stone) =>
      stone.card === from.card || beside.has(stone.card)
        ? { ...stone, ripple: !stone.ripple }
        : stone,
    ),
  };
}

function resultOf({ collected }: State): Result {
  const difference = scoreOf(collected[0]).total - scoreOf(collected[1]).total;
  if (difference === 0) return { type: "draw" };
  return { type: "win", winner: difference > 0 ? 0 : 1 };
}
