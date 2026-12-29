import {
  type Answers,
  defineGame,
  type GameContext,
  type PlayerId,
  waitingFor,
} from "@gaggle/game-kit";
import {
  type Action,
  actionSchema,
  type CartonRef,
  type Clue,
  cluesEach,
  EXTRA_WORDS,
  FRUITS,
  type Fruit,
  meta,
  type Phase,
  sameWord,
  type View,
} from "./shared.ts";
import { WORDS } from "./words.ts";

/** Two can still give each other clues, if others leave. */
const FEWEST_TO_CONTINUE = 2;

interface LabelledCarton {
  fruit: Fruit;
  word: string;
}

interface GivenClue {
  giver: PlayerId;
  word: string;
  cartons: readonly CartonRef[];
  picks: Answers<readonly Fruit[]>;
}

interface State {
  phase: Phase;
  /** Those still playing. */
  players: readonly PlayerId[];
  /** Includes those who have left, as earlier clues may be about their cartons. */
  cartons: Readonly<Record<PlayerId, readonly LabelledCarton[]>>;
  cluesLeft: Readonly<Record<PlayerId, number>>;
  clues: readonly GivenClue[];
  extraWords: readonly string[];
  guesses: Answers<readonly string[]>;
  cutShort: boolean;
}

export const takeAGander = defineGame<State, Action, View>({
  meta,
  stateVersion: 1,
  actionSchema,

  setup(players, ctx) {
    const words = ctx.random.shuffle(WORDS);
    const pairs = fruitPairs(players.length, ctx);
    const cartons = players.map((player, i) => [
      player,
      (pairs[i] ?? []).map((fruit, j) => ({ fruit, word: words[i * 2 + j] ?? "" })),
    ]);
    const used = players.length * 2;
    return {
      phase: "clue",
      players: [...players],
      cartons: Object.fromEntries(cartons),
      cluesLeft: Object.fromEntries(players.map((player) => [player, cluesEach(players.length)])),
      clues: [],
      extraWords: words.slice(used, used + EXTRA_WORDS),
      guesses: {},
      cutShort: false,
    };
  },

  act(state, action, player) {
    switch (action.type) {
      case "clue":
        return giveClue(state, action, player);
      case "pick": {
        if (state.phase !== "pick" || !waitingOn(state).includes(player)) return null;
        const own = cartonsOf(state, player).map(({ fruit }) => fruit);
        const { fruits } = action;
        if (!allDifferent(fruits) || fruits.some((fruit) => !own.includes(fruit))) return null;
        return advance(
          withCurrent(state, (clue) => ({ ...clue, picks: { ...clue.picks, [player]: fruits } })),
        );
      }
      case "guess": {
        if (state.phase !== "guess" || !waitingOn(state).includes(player)) return null;
        const { words } = action;
        const options = optionsFor(state, player);
        if (!allDifferent(words) || words.some((word) => !options.includes(word))) return null;
        return advance({ ...state, guesses: { ...state.guesses, [player]: words } });
      }
      case "edit":
        if (state.phase === "pick" && Object.hasOwn(currentPicks(state), player)) {
          return withCurrent(state, (clue) => ({ ...clue, picks: without(clue.picks, player) }));
        }
        if (state.phase === "guess" && Object.hasOwn(state.guesses, player)) {
          return { ...state, guesses: without(state.guesses, player) };
        }
        return null;
    }
  },

  view(state, viewer) {
    const { phase, players, cluesLeft, clues, guesses, cutShort } = state;
    const over = phase === "over";
    return {
      phase,
      seats: players.map((player) => ({
        player,
        cluesLeft: cluesLeft[player] ?? 0,
        cartons: cartonsOf(state, player).map(({ fruit, word }, i) => ({
          fruit,
          // Spectators may be sitting next to a player, so they wait to see the words too.
          word: over || (viewer !== null && viewer !== player) ? word : null,
          guess: over ? (guesses[player]?.[i] ?? null) : null,
        })),
      })),
      clues: clues.map((clue, i): Clue => {
        const picking = phase === "pick" && i === clues.length - 1;
        return {
          giver: clue.giver,
          word: clue.word,
          cartons: over || clue.giver === viewer ? clue.cartons : null,
          tallies: picking ? null : talliesOf(clue),
        };
      }),
      waiting: waitingOn(state),
      yourPicks: viewer !== null && phase === "pick" ? (currentPicks(state)[viewer] ?? null) : null,
      yourOptions: viewer !== null && phase === "guess" ? optionsFor(state, viewer) : null,
      yourGuess: viewer !== null ? (guesses[viewer] ?? null) : null,
      cutShort,
    };
  },

  // Picks do not change the key, as players make them at the same time.
  phaseKey: ({ phase, clues }) => `${phase}-${clues.length}`,

  awaiting(state) {
    if (state.phase !== "clue") return waitingOn(state);
    // Usually anyone may give the next clue, but the last ones can all be one player's.
    const holders = state.players.filter((player) => hasClue(state, player));
    return holders.length === 1 ? holders : [];
  },

  removePlayer(state, player) {
    const players = state.players.filter((id) => id !== player);
    if (players.length < FEWEST_TO_CONTINUE) {
      return { ...state, players, phase: "over", cutShort: true };
    }
    const left = { ...state, players };
    return advance(
      state.phase === "pick"
        ? withCurrent(left, (clue) => ({ ...clue, picks: without(clue.picks, player) }))
        : left,
    );
  },

  isOver: ({ phase }) => phase === "over",
});

/**
 * Shares out the fruit as evenly as it can, so that a tally seldom gives away one player's
 * answer. Three players use three kinds, as a fourth would leave two kinds with one carton.
 */
function fruitPairs(players: number, { random }: GameContext): Fruit[][] {
  const [a, b, c, d] = random.shuffle(FRUITS) as [Fruit, Fruit, Fruit, Fruit];
  const pairs =
    players === 3
      ? [
          [a, b],
          [a, c],
          [b, c],
        ]
      : [
          [a, b],
          [c, d],
          [a, c],
          [b, d],
          [a, d],
          [b, c],
        ];
  const dealt = Array.from({ length: players }, (_, i) => pairs[i % pairs.length] ?? []);
  return random.shuffle(dealt).map((pair) => random.shuffle(pair));
}

function giveClue(
  state: State,
  { word, cartons }: Extract<Action, { type: "clue" }>,
  player: PlayerId,
): State | null {
  if (state.phase !== "clue" || !hasClue(state, player)) return null;
  if (!allDifferent(cartons.map((carton) => `${carton.fruit} ${carton.player}`))) return null;
  const others = state.players.filter((id) => id !== player);
  const exists = (ref: CartonRef) =>
    others.includes(ref.player) &&
    cartonsOf(state, ref.player).some(({ fruit }) => fruit === ref.fruit);
  if (!cartons.every(exists)) return null;
  // Refusing a player's own word as well would tell them that it is theirs.
  const visible = others.flatMap((id) => cartonsOf(state, id));
  if (visible.some((carton) => sameWord(carton.word, word))) return null;
  return {
    ...state,
    phase: "pick",
    cluesLeft: { ...state.cluesLeft, [player]: (state.cluesLeft[player] ?? 0) - 1 },
    clues: [...state.clues, { giver: player, word, cartons, picks: {} }],
  };
}

/** Moves on once nobody is left to wait for. */
function advance(state: State): State {
  if (state.phase === "guess") {
    return waitingOn(state).length === 0 ? { ...state, phase: "over" } : state;
  }
  if (waitingOn(state).length > 0) return state;
  const cluesRemain = state.players.some((player) => hasClue(state, player));
  return { ...state, phase: cluesRemain ? "clue" : "guess" };
}

function waitingOn(state: State): PlayerId[] {
  if (state.phase === "guess") return waitingFor(state.players, state.guesses);
  if (state.phase !== "pick") return [];
  const giver = state.clues.at(-1)?.giver;
  return waitingFor(state.players, currentPicks(state)).filter((player) => player !== giver);
}

const hasClue = (state: State, player: PlayerId) => (state.cluesLeft[player] ?? 0) > 0;

const cartonsOf = (state: State, player: PlayerId) => state.cartons[player] ?? [];

const currentPicks = (state: State) => state.clues.at(-1)?.picks ?? {};

const withCurrent = (state: State, change: (clue: GivenClue) => GivenClue): State => ({
  ...state,
  clues: state.clues.map((clue, i) => (i === state.clues.length - 1 ? change(clue) : clue)),
});

/** A player can already see everyone else's words, so those are left out. */
const optionsFor = (state: State, player: PlayerId) =>
  [...state.extraWords, ...cartonsOf(state, player).map(({ word }) => word)].sort();

const talliesOf = ({ cartons, picks }: GivenClue) =>
  FRUITS.map((fruit) => {
    const pickers = Object.keys(picks).filter((player) => picks[player]?.includes(fruit));
    const right = pickers.filter((player) =>
      cartons.some((carton) => carton.player === player && carton.fruit === fruit),
    ).length;
    return { fruit, pickers, right };
  }).filter(({ pickers }) => pickers.length > 0);

const without = <T>(answers: Answers<T>, player: PlayerId): Answers<T> =>
  Object.fromEntries(Object.entries(answers).filter(([id]) => id !== player));

const allDifferent = (items: readonly unknown[]) => new Set(items).size === items.length;
