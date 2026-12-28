import { defineGame, type PlayerId } from "@gaggle/game-kit";
import { type Action, actionSchema, type Mark, meta, type Result, type View } from "./shared.ts";

interface State {
  board: readonly (Mark | null)[];
  marks: Readonly<Record<Mark, PlayerId>>;
  result: Result | null;
}

const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
] as const;

export const ticTacToe = defineGame<State, Action, View>({
  meta,
  stateVersion: 1,
  actionSchema,

  setup(players, { random }) {
    const [X, O] = random.shuffle(players);
    if (!X || !O) throw new Error("Tic-Tac-Toe needs two players");
    return { board: Array(9).fill(null), marks: { X, O }, result: null };
  },

  act(state, { cell }, player) {
    const mark = turnOf(state);
    if (state.marks[mark] !== player || state.board[cell] !== null) return null;
    const board = state.board.with(cell, mark);
    return { ...state, board, result: resultOf(board, mark, player) };
  },

  // Nothing is secret, so everyone gets the same view.
  view: (state) => ({ ...state, turn: state.result ? null : turnOf(state) }),

  phaseKey: (state) => `move-${movesMade(state)}`,

  awaiting: (state) => [state.marks[turnOf(state)]],

  removePlayer(state, player) {
    const winner = state.marks.X === player ? state.marks.O : state.marks.X;
    return { ...state, result: { type: "forfeit", winner } };
  },

  isOver: (state) => state.result !== null,
});

const movesMade = (state: State) => state.board.filter((mark) => mark !== null).length;
const turnOf = (state: State): Mark => (movesMade(state) % 2 === 0 ? "X" : "O");

function resultOf(board: State["board"], mark: Mark, player: PlayerId): Result | null {
  // One move can finish two lines at once.
  const lines = LINES.filter((cells) => cells.every((cell) => board[cell] === mark));
  if (lines.length > 0) return { type: "win", winner: player, cells: [...new Set(lines.flat())] };
  return board.includes(null) ? null : { type: "draw" };
}
