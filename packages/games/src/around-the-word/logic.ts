import { defineGame, type GameContext, type PlayerId } from "@gaggle/game-kit";
import { COUNTRIES } from "./countries.ts";
import {
  type Action,
  actionSchema,
  LETTERS,
  meta,
  RETRY_SECONDS,
  scoreOf,
  settle,
  stamped,
  type Tile,
  TURN_SECONDS,
  travel,
  type View,
} from "./shared.ts";
import { isWord } from "./words.ts";

export interface State extends Omit<View, "turn" | "tiles" | "scores"> {
  tiles: readonly Tile[];
  /** The seat of the current player. */
  seat: number;
  /** How many words the others have been asked about this turn. */
  attempts: number;
  /** Null while nothing is timed. */
  deadline: number | null;
  /** How much of the turn is left once a vote is over, in milliseconds. */
  remaining: number;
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
  4: [2, 5, 7, 10],
  5: [1, 3, 5, 7, 9],
  6: [1, 2, 3, 5, 6, 8],
};

export const aroundTheWord = defineGame<State, Action, View>({
  meta,
  stateVersion: 2,
  actionSchema,

  setup(players, { random }) {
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
      unlisted: null,
      rejected: null,
      lastRound: false,
      result: null,
      stage: "ready",
      proposal: null,
      attempts: 0,
      deadline: null,
      remaining: 0,
    };
  },

  act(state, action, player, ctx) {
    const { stage, proposal } = state;
    const seat = state.players.indexOf(player);
    const isTurn = seat === state.seat;
    switch (action.type) {
      case "ready":
        if (!isTurn || stage !== "ready") return null;
        return { ...state, stage: "spell", deadline: ctx.now + TURN_SECONDS * 1000 };
      case "spell": {
        const { word, timeUp } = action;
        if (!isTurn || stage !== "spell") return null;
        if (isWord(word)) return play(state, word);
        if (word === state.rejected) return null;
        if (timeUp) return { ...state, stage: "confirm", unlisted: word, deadline: null };
        return word === state.unlisted ? null : { ...state, unlisted: word };
      }
      case "propose": {
        if (!isTurn || proposal || !state.unlisted) return null;
        const remaining = Math.max(0, (state.deadline ?? 0) - ctx.now);
        return {
          ...state,
          stage: "vote",
          proposal: { word: state.unlisted, accepted: [], late: remaining === 0 },
          attempts: state.attempts + 1,
          unlisted: null,
          rejected: null,
          deadline: null,
          remaining,
        };
      }
      case "withdraw":
        if (!isTurn) return null;
        if (stage === "confirm") return runOut(state, null);
        return proposal ? resume(state, null, ctx) : null;
      case "vote":
        if (isTurn || !proposal || proposal.accepted.includes(seat)) return null;
        if (!action.accept) return resume(state, proposal.word, ctx);
        return countVotes({
          ...state,
          proposal: { ...proposal, accepted: [...proposal.accepted, seat] },
        });
    }
  },

  view: ({ seat, attempts: _, deadline: _d, remaining: _r, tiles, ...shown }, viewer) => ({
    ...shown,
    // Nobody may study the letters while no clock is running. After the first turn a phone could
    // still work them out from `last`, but only from what everyone has already been shown.
    tiles: shown.result || shown.stage === "spell" ? tiles : null,
    // The player may still change their mind about showing it to anyone.
    unlisted: viewer === shown.players[seat] ? shown.unlisted : null,
    scores: shown.players.map((_, s) => totalOf({ tiles, stamps: shown.stamps }, s)),
    turn: shown.result ? null : seat,
  }),

  // Votes share a phase, so that one does not cancel another.
  phaseKey: ({ turns, stage, attempts }) => `turn-${turns}-${stage}-${attempts}`,

  awaiting: (state) =>
    state.proposal ? votersLeft(state).map(playerIn(state)) : [playerIn(state)(state.seat)],

  removePlayer(state, player) {
    const seat = state.players.indexOf(player);
    // Their country stays on the map as another one where no player lives.
    const next: State = { ...state, left: [...state.left, seat] };
    const seats = seatsLeft(next);
    if (seats.length === 1) {
      return {
        ...next,
        proposal: null,
        deadline: null,
        result: { winners: seats, forfeit: true },
      };
    }
    if (seat === state.seat) return endTurn({ ...next, last: null });
    return countVotes(next);
  },

  isOver: (state) => state.result !== null,

  timer: {
    deadline: (state) => state.deadline,
    expire: (state) => runOut(state, null),
  },
});

const seatsLeft = ({ players, left }: Pick<State, "players" | "left">) =>
  [...players.keys()].filter((seat) => !left.includes(seat));

const playerIn = (state: State) => (seat: number) => state.players[seat] as PlayerId;

const totalOf = ({ tiles, stamps }: Pick<State, "tiles" | "stamps">, seat: number) =>
  scoreOf(tiles, seat, stamps[seat]?.length ?? 0).total;

/** The seats of the players who have yet to vote on the word. */
const votersLeft = (state: State) =>
  seatsLeft(state).filter(
    (seat) => seat !== state.seat && !state.proposal?.accepted.includes(seat),
  );

/** Plays the word once everyone has accepted it. */
const countVotes = (state: State): State =>
  state.proposal && votersLeft(state).length === 0 ? play(state, state.proposal.word) : state;

/**
 * Goes back to spelling after a vote, with the clock where it was. If time had run out, the turn
 * is over. `refused` is null if the player took the word back.
 */
function resume(state: State, refused: string | null, { now }: GameContext): State {
  if (state.proposal?.late) return runOut(state, refused);
  return {
    ...state,
    stage: "spell",
    proposal: null,
    rejected: refused,
    deadline: now + Math.max(state.remaining, RETRY_SECONDS * 1000),
  };
}

/** Ends a turn without a word. */
const runOut = (state: State, refused: string | null): State =>
  endTurn({ ...state, last: { seat: state.seat, word: null, before: [], steps: [], refused } });

function play(state: State, word: string): State {
  const { seat, tiles } = state;
  const steps = travel(tiles, seat, word);
  const stamps = stamped(steps).map(({ letter, home }) => ({ letter, home }));
  const next: State = {
    ...state,
    tiles: settle(tiles, seat, steps),
    stamps: state.stamps.with(seat, [...(state.stamps[seat] ?? []), ...stamps]),
    last: { seat, word, before: tiles, steps, refused: null },
  };
  const ranOut = seatsLeft(next).some(
    (s) => !next.tiles.some((tile) => tile.home === s && !tile.locked),
  );
  return endTurn({ ...next, lastRound: state.lastRound || ranOut });
}

/** Passes the turn on, or ends the game after the last round. */
function endTurn(state: State): State {
  const seats = seatsLeft(state);
  const next = seats.find((seat) => seat > state.seat);
  const ended: State = {
    ...state,
    turns: state.turns + 1,
    stage: "ready",
    proposal: null,
    attempts: 0,
    unlisted: null,
    rejected: null,
    deadline: null,
    remaining: 0,
  };
  if (next === undefined && state.lastRound) {
    const totals = seats.map((seat) => totalOf(state, seat));
    const winners = seats.filter((_, i) => totals[i] === Math.max(...totals));
    return { ...ended, result: { winners, forfeit: false } };
  }
  return { ...ended, seat: next ?? (seats[0] as number) };
}
