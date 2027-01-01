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
  type ClueBox,
  countMaterials,
  fitsHint,
  type Guess,
  hintOf,
  MATERIALS,
  MAX_STRIKES,
  type Material,
  meta,
  type Phase,
  sameWord,
  suppliesFor,
  type Tally,
  type View,
  wrongWords,
} from "./shared.ts";
import { WORDS } from "./words.ts";

/** Two can still give each other clues, if others leave. */
const FEWEST_TO_CONTINUE = 2;

interface LabelledBox {
  material: Material;
  word: string;
  labelledAt: number;
  solved: boolean;
}

interface GivenClue {
  giver: PlayerId;
  word: string;
  boxes: readonly ClueBox[];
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
  /** Words for the labels that replace guessed ones, in the order they will be used. */
  deck: readonly string[];
  guesses: readonly Guess[];
  /** Who will not guess any more, once the clues have run out. */
  done: readonly PlayerId[];
  cutShort: boolean;
}

export const takeAGander = defineGame<State, Action, View>({
  meta,
  stateVersion: 3,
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
        labelledAt: 0,
        solved: false,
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
      deck: words.slice(used),
      guesses: [],
      done: [],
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
      case "guess":
        return takeGuess(state, action, player);
      case "done":
        if (state.phase !== "guess" || !waitingOn(state).includes(player)) return null;
        return advance({ ...state, done: [...state.done, player] });
      case "edit":
        if (state.phase === "pick" && Object.hasOwn(currentPicks(state), player)) {
          if (pickable(state, player, state.clues.at(-1)?.boxes ?? []).length === 0) return null;
          return withCurrent(state, (clue) => ({ ...clue, picks: without(clue.picks, player) }));
        }
        if (state.phase === "guess" && state.done.includes(player)) {
          return { ...state, done: state.done.filter((id) => id !== player) };
        }
        return null;
    }
  },

  view(state, viewer) {
    const { phase, players, ownClues, sharedClues, clues, guesses, cutShort } = state;
    const score = guesses.filter((guess) => guess.right).length;
    const over = phase === "over";
    return {
      phase,
      seats: players.map((player) => ({
        player,
        ownClues: ownClues[player] ?? 0,
        boxes: boxesOf(state, player).map(({ material, word, solved, labelledAt }) => {
          // Spectators may be sitting next to a player, so they wait to see the words too.
          const readable = over || solved || (viewer !== null && viewer !== player);
          return {
            material,
            word: readable ? word : null,
            hint: readable ? null : hintOf(word),
            solved,
            labelledAt,
          };
        }),
      })),
      sharedClues,
      clues: clues.map((clue, i): Clue => {
        const picking = phase === "pick" && i === clues.length - 1;
        return {
          giver: clue.giver,
          word: clue.word,
          counts: countMaterials(clue.boxes),
          boxes: over || clue.giver === viewer ? clue.boxes : null,
          tallies: picking ? null : talliesOf(state, i),
        };
      }),
      score,
      strikes: guesses.length - score,
      guesses,
      waiting: waitingOn(state),
      yourPicks: viewer !== null && phase === "pick" ? (currentPicks(state)[viewer] ?? null) : null,
      cutShort,
    };
  },

  // Picks do not change the key, as players make them at the same time. Guesses do, so that
  // two sent at once cannot both cost a strike, and a clue cannot land on a word that a guess
  // has just replaced.
  phaseKey: ({ phase, clues, guesses }) => `${phase}-${clues.length}-${guesses.length}`,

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
  // Every player's boxes are in the same order of materials, so that they are easy to compare.
  return random.shuffle(dealt).map((set) => MATERIALS.filter((item) => set.includes(item)));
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
  const labelled = boxes.flatMap((ref) => {
    const box = others.includes(ref.player) ? boxOf(state, ref.player, ref.material) : undefined;
    return box && !box.solved ? [{ ...ref, word: box.word }] : [];
  });
  if (labelled.length !== boxes.length) return null;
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
      {
        giver: player,
        word,
        boxes: labelled,
        picks: Object.fromEntries(skipped.map((id) => [id, []])),
      },
    ],
  };
}

function takeGuess(
  state: State,
  { material, word }: Extract<Action, { type: "guess" }>,
  player: PlayerId,
): State | null {
  if ((state.phase !== "clue" && state.phase !== "guess") || state.done.includes(player))
    return null;
  const box = boxOf(state, player, material);
  if (!box || box.solved || !fitsHint(word, hintOf(box.word))) return null;
  if (wrongWords(state.guesses, player, material).some((tried) => sameWord(tried, word)))
    return null;
  const right = sameWord(word, box.word);
  const guess = {
    player,
    material,
    word: right ? box.word : word,
    right,
    cluesBefore: state.clues.length,
  };
  const guessed = { ...state, guesses: [...state.guesses, guess] };
  if (!right) {
    const strikes = guessed.guesses.filter((made) => !made.right).length;
    return strikes >= MAX_STRIKES ? { ...guessed, phase: "over" } : advance(guessed);
  }
  // A new word is no use once no clue can be given about it.
  const [next, ...deck] = state.phase === "clue" ? state.deck : [];
  const replaced: LabelledBox =
    next === undefined
      ? { ...box, solved: true }
      : { ...box, word: next, labelledAt: state.clues.length };
  return advance({
    ...guessed,
    deck: next === undefined ? state.deck : deck,
    boxes: {
      ...state.boxes,
      [player]: boxesOf(state, player).map((other) => (other === box ? replaced : other)),
    },
  });
}

/** The materials a player has that a clue about these boxes includes. */
const pickable = (state: State, player: PlayerId, boxes: readonly BoxRef[]) =>
  boxesOf(state, player)
    .filter(({ solved }) => !solved)
    .map(({ material }) => material)
    .filter((material) => boxes.some((box) => box.material === material));

/** Moves on once nobody is left to wait for. */
function advance(state: State): State {
  if (state.phase === "pick" && waitingOn(state).length > 0) return state;
  const phase = state.phase !== "guess" && canStillClue(state) ? "clue" : "guess";
  const next: State = { ...state, phase };
  return next.phase === "guess" && waitingOn(next).length === 0 ? { ...next, phase: "over" } : next;
}

/** Whether somebody has a clue left, and another player has a box to give it about. */
const canStillClue = (state: State) =>
  state.players.some(
    (giver) =>
      hasClue(state, giver) &&
      state.players.some((other) => other !== giver && hasUnsolved(state, other)),
  );

function waitingOn(state: State): PlayerId[] {
  if (state.phase === "guess") {
    return state.players.filter(
      (player) => !state.done.includes(player) && hasUnsolved(state, player),
    );
  }
  if (state.phase !== "pick") return [];
  const giver = state.clues.at(-1)?.giver;
  return waitingFor(state.players, currentPicks(state)).filter((player) => player !== giver);
}

const hasClue = (state: State, player: PlayerId) =>
  state.sharedClues > 0 || (state.ownClues[player] ?? 0) > 0;

const boxesOf = (state: State, player: PlayerId) => state.boxes[player] ?? [];

const boxOf = (state: State, player: PlayerId, material: Material) =>
  boxesOf(state, player).find((box) => box.material === material);

const hasUnsolved = (state: State, player: PlayerId) =>
  boxesOf(state, player).some(({ solved }) => !solved);

const currentPicks = (state: State) => state.clues.at(-1)?.picks ?? {};

const withCurrent = (state: State, change: (clue: GivenClue) => GivenClue): State => ({
  ...state,
  clues: state.clues.map((clue, i) => (i === state.clues.length - 1 ? change(clue) : clue)),
});

function talliesOf(state: State, index: number): Tally[] {
  const { boxes, picks } = state.clues[index] as GivenClue;
  return countMaterials(boxes).map(({ material }) => {
    const about = (player: PlayerId) =>
      boxes.some((box) => box.player === player && box.material === material);
    const pickers = Object.keys(picks).filter((player) => picks[player]?.includes(material));
    // From the picks, not the seats: someone who left while picking never got to answer.
    const passers = Object.keys(picks).filter(
      (player) => !pickers.includes(player) && couldPick(state, player, material, index),
    );
    return {
      material,
      pickers,
      right: pickers.filter(about).length,
      passers,
      missed: passers.filter(about).length,
    };
  });
}

/** Whether a player had a box of this material, still unsolved, when a clue was given. */
function couldPick(state: State, player: PlayerId, material: Material, index: number) {
  const box = boxOf(state, player, material);
  if (!box) return false;
  if (!box.solved) return true;
  // It may have been solved since, which does not change what could be picked then.
  const solving = state.guesses.findLast(
    (guess) => guess.right && guess.player === player && guess.material === material,
  );
  return solving !== undefined && solving.cluesBefore > index;
}

const without = <T>(answers: Answers<T>, player: PlayerId): Answers<T> =>
  Object.fromEntries(Object.entries(answers).filter(([id]) => id !== player));

const allDifferent = (items: readonly unknown[]) => new Set(items).size === items.length;
