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

export const aroundTheWord = defineGame<State, Action, View>({
  meta,
  stateVersion: 1,
  actionSchema,

  setup(players, { random, now }) {
    const count = players.length;
    const letters = random.shuffle([...LETTERS]);
    // The middle always gets a tile, so when nothing is left over everyone gives it one.
    const each = Math.ceil(letters.length / count) - 1;
    const homes = new Map(
      letters.map((letter, i) => [letter, Math.min(Math.floor(i / each), count)]),
    );
    return {
      players: random.shuffle(players),
      countries: random.shuffle(COUNTRIES).slice(0, count + 1),
      tiles: [...LETTERS].map((letter) => ({
        letter,
        home: homes.get(letter) ?? count,
        locked: false,
      })),
      stamps: players.map(() => []),
      left: [],
      turns: 0,
      seat: 0,
      last: null,
      rejected: null,
      lastRound: false,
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
    const ranOut = seatsLeft(next).some((s) => scoreOf(next.tiles, s).claimed === 0);
    return endTurn({ ...next, lastRound: state.lastRound || ranOut }, ctx, steps.length * STEP_MS);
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

/** Passes the turn on, or ends the game after the last round. */
function endTurn(state: State, { now }: GameContext, replayMs = 0): State {
  const seats = seatsLeft(state);
  const next = seats.find((seat) => seat > state.seat);
  const ended = { ...state, turns: state.turns + 1, rejected: null };
  if (next === undefined && state.lastRound) {
    const totals = seats.map((seat) => scoreOf(state.tiles, seat).total);
    const winners = seats.filter((_, i) => totals[i] === Math.max(...totals));
    return { ...ended, deadline: null, result: { winners, forfeit: false } };
  }
  return {
    ...ended,
    seat: next ?? (seats[0] as number),
    // Once a whole round has gone by without a word, the group is on a break. Wait for them
    // instead of passing turns, and sending notifications, for ever.
    deadline: state.idle >= seats.length ? null : now + replayMs + TURN_SECONDS * 1000,
  };
}
