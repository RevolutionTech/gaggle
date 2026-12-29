import { defineGame, type GameContext, type PlayerId } from "@gaggle/game-kit";
import {
  type Action,
  actionSchema,
  type Board,
  cluesToPlay,
  type Difficulty,
  GUESSES_PER_ROUND,
  guessKey,
  HAND_SIZE,
  MAX_GUESSES,
  meta,
  type Phase,
  type Result,
  type View,
} from "./shared.ts";
import { ADJECTIVES, ALSO_CORRECT, SECRET_WORDS } from "./words.ts";

interface State {
  /** Those still playing. */
  players: readonly PlayerId[];
  /** Null until someone volunteers, and again if the Guide leaves. */
  guide: PlayerId | null;
  /** Null until the Guide has chosen a difficulty. */
  secret: { word: string; difficulty: Difficulty } | null;
  /** What happens next once there is a Guide and a word. */
  step: "clue" | "guess" | "place";
  hand: readonly string[];
  /** Adjectives not in hand or on the board, the next to draw first. */
  deck: readonly string[];
  board: Board;
  guesses: readonly string[];
  suggestion: View["suggestion"];
  result: Result | null;
}

export const northStar = defineGame<State, Action, View>({
  meta,
  stateVersion: 1,
  actionSchema,

  setup(players, { random }) {
    const cards = random.shuffle(ADJECTIVES);
    return {
      players: [...players],
      guide: null,
      secret: null,
      step: "clue",
      hand: cards.slice(0, HAND_SIZE),
      deck: cards.slice(HAND_SIZE),
      board: { adjectives: [], guesses: [], links: [] },
      guesses: [],
      suggestion: null,
      result: null,
    };
  },

  act(state, action, player, ctx) {
    const phase = phaseOf(state);
    const isGuide = player === state.guide;
    switch (action.type) {
      case "guide":
        return phase === "volunteer" ? { ...state, guide: player } : null;
      case "stepDown":
        return phase === "difficulty" && isGuide ? { ...state, guide: null } : null;
      case "difficulty":
        return phase === "difficulty" && isGuide ? drawWord(state, action.difficulty, ctx) : null;
      case "arrange":
        return isGuide ? arrange(state, action) : null;
      case "suggest": {
        if (phase !== "guess" || isGuide) return null;
        const { word } = action;
        if (state.guesses.some((guess) => guessKey(guess) === guessKey(word))) return null;
        // With one guesser there is nobody to agree with.
        if (state.players.length === 2) return makeGuess(state, word);
        return { ...state, suggestion: { player, word } };
      }
      case "lockIn":
        if (phase !== "guess" || isGuide || state.suggestion?.word !== action.word) return null;
        return makeGuess(state, action.word);
    }
  },

  view(state, viewer) {
    const { players, guide, secret, hand, board, guesses, suggestion, result } = state;
    const isGuide = viewer !== null && viewer === guide;
    return {
      phase: phaseOf(state),
      players,
      guide,
      difficulty: secret?.difficulty ?? null,
      board,
      guesses,
      suggestion,
      result,
      secretWord: isGuide || result !== null ? (secret?.word ?? null) : null,
      yourHand: isGuide && secret !== null ? hand : null,
    };
  },

  // Guessers may act at the same time, so a new suggestion does not change the key.
  phaseKey: (state) => `${phaseOf(state)}-${state.guesses.length}`,

  awaiting(state) {
    const phase = phaseOf(state);
    if (phase === "volunteer") return [];
    return state.players.filter((id) => (id === state.guide) !== (phase === "guess"));
  },

  removePlayer(state, player) {
    const players = state.players.filter((id) => id !== player);
    return {
      ...state,
      players,
      // Someone else can take over the word, the hand and the board.
      guide: state.guide === player ? null : state.guide,
      result: players.length < meta.minPlayers ? "stopped" : state.result,
    };
  },

  isOver: (state) => state.result !== null,
});

function phaseOf({ result, guide, secret, step }: State): Phase {
  if (result !== null) return "over";
  if (guide === null) return "volunteer";
  return secret === null ? "difficulty" : step;
}

const drawWord = (state: State, difficulty: Difficulty, { random }: GameContext): State => ({
  ...state,
  secret: { word: random.pick(SECRET_WORDS[difficulty]), difficulty },
});

function arrange(
  state: State,
  { board, swap }: Extract<Action, { type: "arrange" }>,
): State | null {
  const phase = phaseOf(state);
  if (phase !== "clue" && phase !== "place") return null;
  if (board.guesses.length !== state.guesses.length) return null;

  // The cards already on the board must still be there, followed by any new ones.
  const before = state.board.adjectives.map(({ word }) => word);
  const words = board.adjectives.map(({ word }) => word);
  const played = words.slice(before.length);
  if (before.some((word, i) => word !== words[i])) return null;
  if (played.length !== (phase === "clue" ? cluesToPlay(state.board) : 0)) return null;
  const left = state.hand.filter((word) => !played.includes(word));
  if (left.length !== state.hand.length - played.length) return null;

  const slots = board.adjectives.map(({ slot }) => slot);
  if (!allDifferent(slots) || !allDifferent(board.guesses)) return null;
  if (!allDifferent(board.links.map(({ adjective, guess }) => `${guess} ${adjective}`))) {
    return null;
  }
  if (board.links.some((link) => !words.includes(link.adjective))) return null;
  if (board.links.some((link) => link.guess >= state.guesses.length)) return null;

  if (phase === "place") {
    if (swap.length > 0) return null;
    const roundOver = state.guesses.length % GUESSES_PER_ROUND === 0;
    return { ...state, board, step: roundOver ? "clue" : "guess" };
  }

  if (!allDifferent(swap) || swap.some((word) => !left.includes(word))) return null;
  const kept = left.filter((word) => !swap.includes(word));
  const deck = [...state.deck, ...swap];
  const drawn = HAND_SIZE - kept.length;
  return {
    ...state,
    board,
    step: "guess",
    hand: [...kept, ...deck.slice(0, drawn)],
    deck: deck.slice(drawn),
  };
}

const allDifferent = (items: readonly unknown[]) => new Set(items).size === items.length;

function makeGuess(state: State, word: string): State {
  const guesses = [...state.guesses, word];
  const correct = state.secret !== null && isCorrect(word, state.secret.word);
  return {
    ...state,
    guesses,
    suggestion: null,
    step: "place",
    result: correct ? "won" : guesses.length === MAX_GUESSES ? "lost" : null,
  };
}

/** Accepts plurals and other names for the same thing. */
function isCorrect(guess: string, secret: string): boolean {
  const key = guessKey(guess);
  return [secret, ...(ALSO_CORRECT[secret] ?? [])]
    .map(guessKey)
    .some((name) => key === name || key === `${name}s` || key === `${name}es`);
}
