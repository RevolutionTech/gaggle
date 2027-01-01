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
  type BoxRef,
  type Clue,
  countMaterials,
  EXTRA_WORDS,
  MATERIALS,
  type Material,
  meta,
  type Phase,
  sameWord,
  suppliesFor,
  type View,
} from "./shared.ts";
import { WORDS } from "./words.ts";

/** Two can still give each other clues, if others leave. */
const FEWEST_TO_CONTINUE = 2;

interface LabelledBox {
  material: Material;
  word: string;
}

interface GivenClue {
  giver: PlayerId;
  word: string;
  boxes: readonly BoxRef[];
  picks: Answers<readonly Material[]>;
}

interface State {
  phase: Phase;
  /** Those still playing. */
  players: readonly PlayerId[];
  /** Includes those who have left, as earlier clues may be about their boxes. */
  boxes: Readonly<Record<PlayerId, readonly LabelledBox[]>>;
  /** Clues that only one player can give. */
  ownClues: Readonly<Record<PlayerId, number>>;
  sharedClues: number;
  clues: readonly GivenClue[];
  extraWords: readonly string[];
  guesses: Answers<readonly string[]>;
  cutShort: boolean;
}

export const takeAGander = defineGame<State, Action, View>({
  meta,
  stateVersion: 2,
  actionSchema,

  setup(players, ctx) {
    const words = ctx.random.shuffle(WORDS);
    const { boxesEach, ownClues, sharedClues } = suppliesFor(players.length);
    const materials = dealMaterials(players.length, boxesEach, ctx);
    const boxes = players.map((player, i) => [
      player,
      (materials[i] ?? []).map((material, j) => ({
        material,
        word: words[i * boxesEach + j] ?? "",
      })),
    ]);
    const used = players.length * boxesEach;
    return {
      phase: "clue",
      players: [...players],
      boxes: Object.fromEntries(boxes),
      ownClues: Object.fromEntries(players.map((player) => [player, ownClues])),
      sharedClues,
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
        const possible = pickable(state, player, state.clues.at(-1)?.boxes ?? []);
        const { materials } = action;
        if (!allDifferent(materials) || materials.some((material) => !possible.includes(material)))
          return null;
        return advance(
          withCurrent(state, (clue) => ({
            ...clue,
            picks: { ...clue.picks, [player]: materials },
          })),
        );
      }
      case "guess": {
        if (state.phase !== "guess" || !waitingOn(state).includes(player)) return null;
        const { words } = action;
        const options = optionsFor(state, player);
        if (words.length !== boxesOf(state, player).length) return null;
        if (!allDifferent(words) || words.some((word) => !options.includes(word))) return null;
        return advance({ ...state, guesses: { ...state.guesses, [player]: words } });
      }
      case "edit":
        if (state.phase === "pick" && Object.hasOwn(currentPicks(state), player)) {
          if (pickable(state, player, state.clues.at(-1)?.boxes ?? []).length === 0) return null;
          return withCurrent(state, (clue) => ({ ...clue, picks: without(clue.picks, player) }));
        }
        if (state.phase === "guess" && Object.hasOwn(state.guesses, player)) {
          return { ...state, guesses: without(state.guesses, player) };
        }
        return null;
    }
  },

  view(state, viewer) {
    const { phase, players, ownClues, sharedClues, clues, guesses, cutShort } = state;
    const over = phase === "over";
    return {
      phase,
      seats: players.map((player) => ({
        player,
        ownClues: ownClues[player] ?? 0,
        boxes: boxesOf(state, player).map(({ material, word }, i) => ({
          material,
          // Spectators may be sitting next to a player, so they wait to see the words too.
          word: over || (viewer !== null && viewer !== player) ? word : null,
          guess: over ? (guesses[player]?.[i] ?? null) : null,
        })),
      })),
      sharedClues,
      clues: clues.map((clue, i): Clue => {
        const picking = phase === "pick" && i === clues.length - 1;
        return {
          giver: clue.giver,
          word: clue.word,
          counts: countMaterials(clue.boxes),
          boxes: over || clue.giver === viewer ? clue.boxes : null,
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
 * Shares out the materials as evenly as it can, so that a tally seldom gives away one
 * player's answer.
 */
function dealMaterials(players: number, each: number, { random }: GameContext): Material[][] {
  const order = random.shuffle(MATERIALS);
  // Each set comes right before the one that evens it out.
  const sets = combinations(order, each);
  const balanced = sets.slice(0, Math.ceil(sets.length / 2)).flatMap((set, i) => {
    const opposite = sets[sets.length - 1 - i];
    return opposite && opposite !== set ? [set, opposite] : [set];
  });
  const dealt = Array.from({ length: players }, (_, i) => balanced[i % balanced.length] ?? []);
  return random.shuffle(dealt).map((set) => random.shuffle(set));
}

/** Every way to choose this many items, such that the nth from each end share the fewest. */
function combinations<T>(items: readonly T[], size: number): T[][] {
  if (size === 0) return [[]];
  return items.flatMap((item, i) =>
    combinations(items.slice(i + 1), size - 1).map((rest) => [item, ...rest]),
  );
}

function giveClue(
  state: State,
  { word, boxes }: Extract<Action, { type: "clue" }>,
  player: PlayerId,
): State | null {
  if (state.phase !== "clue" || !hasClue(state, player)) return null;
  if (!allDifferent(boxes.map((box) => `${box.material} ${box.player}`))) return null;
  const others = state.players.filter((id) => id !== player);
  const exists = (ref: BoxRef) =>
    others.includes(ref.player) &&
    boxesOf(state, ref.player).some(({ material }) => material === ref.material);
  if (!boxes.every(exists)) return null;
  const own = state.ownClues[player] ?? 0;
  // Refusing a player's own word as well would tell them that it is theirs.
  const visible = others.flatMap((id) => boxesOf(state, id));
  if (visible.some((box) => sameWord(box.word, word))) return null;
  // Everyone hears the materials, so those with none of them have nothing to decide.
  const skipped = others.filter((id) => pickable(state, id, boxes).length === 0);
  return {
    ...state,
    phase: "pick",
    // Their own go first, so that the shared ones stay open to everybody for longer.
    ...(own > 0
      ? { ownClues: { ...state.ownClues, [player]: own - 1 } }
      : { sharedClues: state.sharedClues - 1 }),
    clues: [
      ...state.clues,
      { giver: player, word, boxes, picks: Object.fromEntries(skipped.map((id) => [id, []])) },
    ],
  };
}

/** The materials a player has that a clue about these boxes includes. */
const pickable = (state: State, player: PlayerId, boxes: readonly BoxRef[]) =>
  boxesOf(state, player)
    .map(({ material }) => material)
    .filter((material) => boxes.some((box) => box.material === material));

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

const hasClue = (state: State, player: PlayerId) =>
  state.sharedClues > 0 || (state.ownClues[player] ?? 0) > 0;

const boxesOf = (state: State, player: PlayerId) => state.boxes[player] ?? [];

const currentPicks = (state: State) => state.clues.at(-1)?.picks ?? {};

const withCurrent = (state: State, change: (clue: GivenClue) => GivenClue): State => ({
  ...state,
  clues: state.clues.map((clue, i) => (i === state.clues.length - 1 ? change(clue) : clue)),
});

/** A player can already see everyone else's words, so those are left out. */
const optionsFor = (state: State, player: PlayerId) =>
  [...state.extraWords, ...boxesOf(state, player).map(({ word }) => word)].sort();

const talliesOf = ({ boxes, picks }: GivenClue) =>
  MATERIALS.map((material) => {
    const pickers = Object.keys(picks).filter((player) => picks[player]?.includes(material));
    const right = pickers.filter((player) =>
      boxes.some((box) => box.player === player && box.material === material),
    ).length;
    return { material, pickers, right };
  }).filter(({ pickers }) => pickers.length > 0);

const without = <T>(answers: Answers<T>, player: PlayerId): Answers<T> =>
  Object.fromEntries(Object.entries(answers).filter(([id]) => id !== player));

const allDifferent = (items: readonly unknown[]) => new Set(items).size === items.length;
