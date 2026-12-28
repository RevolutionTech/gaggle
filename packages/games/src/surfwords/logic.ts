import { type Answers, defineGame, type PlayerId } from "@gaggle/game-kit";
import {
  type Action,
  actionSchema,
  BOARD_COUNT,
  type BoardResult,
  boardWordIn,
  DISPLAY_SIZE,
  MIN_WORDS,
  meta,
  type Phase,
  type Result,
  simplify,
  type View,
} from "./shared.ts";
import { WORDS } from "./words.ts";

interface State {
  phase: Phase;
  /** Those still playing, in turn order. */
  players: readonly PlayerId[];
  /** The position in `players` of whoever places the next word. */
  turn: number;
  /** Words not yet on display, in the order they will appear. */
  deck: readonly string[];
  display: readonly string[];
  boards: readonly (readonly string[])[];
  lastMove: View["lastMove"];
  /** One guess per board, blank where a player has not decided. */
  guesses: Answers<readonly string[]>;
  finished: readonly PlayerId[];
  result: Result | null;
}

export const surfwords = defineGame<State, Action, View>({
  meta,
  stateVersion: 1,
  actionSchema,

  setup(players, { random }) {
    const deck = random.shuffle(WORDS);
    return {
      phase: "place",
      players: [...players],
      turn: players.indexOf(random.pick(players)),
      deck: deck.slice(DISPLAY_SIZE),
      display: deck.slice(0, DISPLAY_SIZE),
      boards: Array.from({ length: BOARD_COUNT }, () => []),
      lastMove: null,
      guesses: {},
      finished: [],
      result: null,
    };
  },

  act(state, action, player) {
    if (action.type === "place") return place(state, action, player);
    if (state.phase !== "guess") return null;
    const finished = state.finished.includes(player);
    if (action.type === "edit") {
      if (!finished) return null;
      return { ...state, finished: state.finished.filter((id) => id !== player) };
    }
    if (finished) return null;
    if (
      action.type === "finish" &&
      action.guesses.some((guess, board) => boardWordIn(guess, state.boards[board] ?? []))
    ) {
      return null;
    }
    const next = { ...state, guesses: { ...state.guesses, [player]: action.guesses } };
    if (action.type === "save") return next;
    return revealIfReady({ ...next, finished: [...state.finished, player] });
  },

  view(state, viewer) {
    const { phase, boards, lastMove, result } = state;
    return {
      phase,
      display: phase === "place" ? state.display : [],
      boards,
      turn: phase === "place" ? (state.players[state.turn] ?? null) : null,
      lastMove,
      waiting: phase === "guess" ? unfinished(state) : [],
      yourGuesses: viewer === null ? null : (state.guesses[viewer] ?? boards.map(() => "")),
      result,
    };
  },

  // Everyone guesses at once, so that phase keeps one key throughout.
  phaseKey: (state) =>
    state.phase === "place" ? `place-${state.boards.flat().length}` : state.phase,

  awaiting: (state) =>
    state.phase === "place" ? state.players.filter((_, i) => i === state.turn) : unfinished(state),

  removePlayer(state, player) {
    const position = state.players.indexOf(player);
    const players = state.players.filter((id) => id !== player);
    // Whoever is next takes over the turn of a player who leaves.
    const turn = (position < state.turn ? state.turn - 1 : state.turn) % players.length || 0;
    const next: State = { ...state, players, turn };
    if (players.length < meta.minPlayers) return { ...next, phase: "over" };
    return state.phase === "guess" ? revealIfReady(next) : next;
  },

  isOver: (state) => state.phase === "over",
});

const unfinished = (state: State) => state.players.filter((id) => !state.finished.includes(id));

function place(
  state: State,
  { word: position, board }: Extract<Action, { type: "place" }>,
  player: PlayerId,
): State | null {
  const word = state.display[position];
  if (state.phase !== "place" || state.players[state.turn] !== player || word === undefined) {
    return null;
  }
  const boards = state.boards.map((words, i) => (i === board ? [...words, word] : words));
  // The new word takes the old one's place, so that the others stay where they were.
  const display = state.display.toSpliced(position, 1, ...state.deck.slice(0, 1));
  // Running out of words takes hundreds of turns, but must not leave the game stuck.
  const ready = boards.every((words) => words.length >= MIN_WORDS) || display.length === 0;
  return {
    ...state,
    phase: ready ? "guess" : "place",
    turn: (state.turn + 1) % state.players.length,
    deck: state.deck.slice(1),
    display,
    boards,
    lastMove: { player, word, board },
  };
}

function revealIfReady(state: State): State {
  if (unfinished(state).length > 0) return state;
  const boards = state.boards.map((_, board) => scoreBoard(state, board));
  return {
    ...state,
    phase: "over",
    result: {
      boards,
      score: boards.reduce((sum, { points }) => sum + points, 0),
      maxScore: boards.length * (state.players.length - 1),
    },
  };
}

/** Each guess that matches an earlier one is worth a point. */
function scoreBoard(state: State, board: number): BoardResult {
  const groups = new Map<string, { player: PlayerId; guess: string }[]>();
  for (const player of state.players) {
    const guess = state.guesses[player]?.[board] ?? "";
    const key = matchKey(guess);
    groups.set(key, [...(groups.get(key) ?? []), { player, guess }]);
  }
  return {
    groups: [...groups.values()].sort((a, b) => b.length - a.length),
    points: state.players.length - groups.size,
  };
}

/** Guesses match if they differ only in case, accents, spacing, punctuation or a leading "the". */
export function matchKey(guess: string): string {
  const text = simplify(guess)
    .replace(/&/g, " and ")
    .trim()
    .replace(/^(the|an|a)\s+(?=\S)/, "");
  // A guess of nothing but punctuation still has to differ from other such guesses.
  return text.replace(/[\s\p{P}]/gu, "") || text;
}
