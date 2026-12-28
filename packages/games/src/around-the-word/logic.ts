import { defineGame, type GameContext, type PlayerId } from "@gaggle/game-kit";
import { COUNTRIES } from "./countries.ts";
import {
  type Action,
  actionSchema,
  LETTERS,
  meta,
  STEP_MS,
  scoreOf,
  settle,
  stamped,
  TURN_SECONDS,
  travel,
  type View,
} from "./shared.ts";
import { isWord } from "./words.ts";

export interface State extends Omit<View, "turn"> {
  /** The seat of the current player. */
  seat: number;
  /** How many turns in a row have run out of time. */
  idle: number;
  deadline: number | null;
}

/**
 * How many tiles each player starts with, in turn order, by the number of players. The rest go
 * in the middle, which must get at least one. Going first is a big advantage, so later players
 * get more. These came closest to even in simulated games between equally good players. With
 * five or six, hands alone cannot make up for all of it.
 */
export const HANDS: Readonly<Record<number, readonly number[]>> = {
  2: [8, 15],
  3: [3, 7, 11],
  4: [1, 4, 6, 9],
  5: [1, 3, 5, 7, 9],
  6: [1, 2, 3, 5, 6, 8],
};

export const aroundTheWord = defineGame<State, Action, View>({
  meta,
  stateVersion: 2,
  actionSchema,

  setup(players, { random, now }) {
    const count = players.length;
    const homes = (HANDS[count] ?? []).flatMap((size, seat) => Array<number>(size).fill(seat));
    if (homes.length === 0) throw new Error(`No hands for ${count} players`);
    const letters = random.shuffle([...LETTERS]);
    return {
      players: random.shuffle(players),
      countries: random.shuffle(COUNTRIES).slice(0, count + 1),
      tiles: [...LETTERS].map((letter) => ({
        letter,
        home: homes[letters.indexOf(letter)] ?? count,
        locked: false,
      })),
      stamps: players.map(() => []),
      left: [],
      turns: 0,
      seat: 0,
      last: null,
      rejected: null,
      finalRound: null,
      result: null,
      idle: 0,
      deadline: now + TURN_SECONDS * 1000,
    };
  },

  act(state, { word }, player, ctx) {
    const { seat, tiles } = state;
    // A phone may hand in the same wrong word again when time runs out.
    if (state.players[seat] !== player || word === state.rejected) return null;
    if (!isWord(word)) return { ...state, rejected: word };

    const steps = travel(tiles, seat, word);
    const stamps = stamped(steps).map(({ letter, home }) => ({ letter, home }));
    const next: State = {
      ...state,
      tiles: settle(tiles, seat, steps),
      stamps: state.stamps.with(seat, [...(state.stamps[seat] ?? []), ...stamps]),
      last: { seat, word, before: tiles, steps },
      idle: 0,
    };
    const ranOut = seatsLeft(next).some(
      (s) => !next.tiles.some((tile) => tile.home === s && !tile.locked),
    );
    return endTurn(
      { ...next, finalRound: state.finalRound ?? (ranOut ? "next" : null) },
      ctx,
      steps.length * STEP_MS,
    );
  },

  // Nothing in the state is secret, so everyone gets the same view.
  view: ({ seat, idle: _idle, deadline: _deadline, ...shown }) => ({
    ...shown,
    turn: shown.result ? null : seat,
  }),

  phaseKey: (state) => `turn-${state.turns}`,

  awaiting: (state) => state.players.slice(state.seat, state.seat + 1),

  removePlayer(state, player, ctx) {
    const seat = state.players.indexOf(player);
    // Their country stays on the map as another one where nobody lives.
    const next: State = { ...state, left: [...state.left, seat] };
    const seats = seatsLeft(next);
    if (seats.length === 1) {
      return { ...next, deadline: null, result: { winners: seats, forfeit: true } };
    }
    return seat === state.seat ? endTurn({ ...next, last: null, idle: 0 }, ctx) : next;
  },

  isOver: (state) => state.result !== null,

  timer: {
    deadline: (state) => state.deadline,
    expire(state, ctx) {
      const last = { seat: state.seat, word: null, before: state.tiles, steps: [] };
      return endTurn({ ...state, last, idle: state.idle + 1 }, ctx);
    },
  },
});

const seatsLeft = ({ players, left }: { players: readonly PlayerId[]; left: readonly number[] }) =>
  [...players.keys()].filter((seat) => !left.includes(seat));

/** Passes the turn on, or ends the game after the final round. */
function endTurn(state: State, { now }: GameContext, replayMs = 0): State {
  const seats = seatsLeft(state);
  const next = seats.find((seat) => seat > state.seat);
  const ended = { ...state, turns: state.turns + 1, rejected: null };
  if (next === undefined && state.finalRound === "now") {
    const totals = seats.map(
      (seat) => scoreOf(state.tiles, seat, state.stamps[seat]?.length ?? 0).total,
    );
    const winners = seats.filter((_, i) => totals[i] === Math.max(...totals));
    return { ...ended, deadline: null, result: { winners, forfeit: false } };
  }
  return {
    ...ended,
    finalRound: next === undefined && state.finalRound ? "now" : state.finalRound,
    seat: next ?? (seats[0] as number),
    // Once a whole round has gone by without a word, the group is on a break. Wait for them
    // instead of passing turns, and sending notifications, for ever.
    deadline: state.idle >= seats.length ? null : now + replayMs + TURN_SECONDS * 1000,
  };
}
