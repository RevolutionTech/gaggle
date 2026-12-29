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
  HAND_SIZE,
  type Matches,
  meta,
  type Phase,
  type Reveal,
  ROUNDS,
  type Table,
  type View,
} from "./shared.ts";
import { CATEGORIES, OBJECTS } from "./words.ts";

interface State {
  phase: Phase;
  round: number;
  /** Those still playing. */
  players: readonly PlayerId[];
  /** Cards not yet dealt. Neither can run out, as a test checks. */
  objectDeck: readonly string[];
  categoryDeck: readonly string[];
  hands: Answers<readonly string[]>;
  /** The secret category of each player this round. */
  categories: Answers<string>;
  /** The object each player has brought this round. */
  brought: Answers<string>;
  table: Table | null;
  matches: Answers<Matches>;
  finished: readonly PlayerId[];
  /** How many objects on the table have been revealed. */
  revealed: number;
  /** Points from earlier rounds. */
  points: Answers<number>;
  cutShort: boolean;
}

export const plumpedTogether = defineGame<State, Action, View>({
  meta,
  stateVersion: 1,
  actionSchema,

  setup: (players, { random }) =>
    deal({
      phase: "bring",
      round: 1,
      players: [...players],
      objectDeck: random.shuffle(OBJECTS),
      categoryDeck: random.shuffle(CATEGORIES),
      hands: {},
      categories: {},
      brought: {},
      table: null,
      matches: {},
      finished: [],
      revealed: 0,
      points: Object.fromEntries(players.map((player) => [player, 0])),
      cutShort: false,
    }),

  act(state, action, player, ctx) {
    switch (action.type) {
      case "bring": {
        const object = state.hands[player]?.[action.object];
        if (state.phase !== "bring" || object === undefined) return null;
        if (state.brought[player] !== undefined) return null;
        return layTableIfReady({ ...state, brought: { ...state.brought, [player]: object } }, ctx);
      }
      case "match":
        return match(state, action, player);
      case "finish": {
        if (state.phase !== "match" || state.finished.includes(player)) return null;
        const others = (state.table?.objects.length ?? 0) - 1;
        if (Object.keys(state.matches[player] ?? {}).length !== others) return null;
        return revealIfReady({ ...state, finished: [...state.finished, player] });
      }
      case "edit":
        if (state.phase === "bring" && state.brought[player] !== undefined) {
          return { ...state, brought: without(state.brought, player) };
        }
        if (state.phase === "match" && state.finished.includes(player)) {
          return { ...state, finished: state.finished.filter((id) => id !== player) };
        }
        return null;
      case "next":
        return state.phase === "reveal" ? next(state) : null;
    }
  },

  view(state, viewer) {
    const { phase, round, players, table, revealed, cutShort } = state;
    const reveals = (table?.objects ?? [])
      .slice(0, revealed)
      .map(({ player }) => reveal(state, player));
    const points = pointsWith(state, reveals);
    const allRevealed = table !== null && revealed === table.objects.length;
    return {
      phase,
      round,
      scores: players
        .map((player) => ({ player, points: points[player] ?? 0 }))
        .sort((a, b) => b.points - a.points),
      waiting: waiting(state),
      yourHand: viewer !== null && phase === "bring" ? (state.hands[viewer] ?? null) : null,
      yourObject: viewer === null ? null : (state.brought[viewer] ?? null),
      yourCategory: viewer === null ? null : (state.categories[viewer] ?? null),
      yourMatches: viewer === null ? {} : (state.matches[viewer] ?? {}),
      table,
      reveals,
      decoy: allRevealed ? decoyOf(state, table) : null,
      cutShort,
    };
  },

  // Everyone acts at once while bringing and matching, so those keep one key for the round.
  phaseKey: ({ phase, round, revealed }) => `${round}-${phase}-${revealed}`,

  awaiting: (state) => waiting(state),

  removePlayer(state, player, ctx) {
    const left: State = { ...state, players: state.players.filter((id) => id !== player) };
    if (left.players.length < meta.minPlayers) return cutShort(left);
    if (left.phase === "bring") {
      const { categories, brought } = left;
      return layTableIfReady(
        {
          ...left,
          categories: without(categories, player),
          brought: without(brought, player),
        },
        ctx,
      );
    }
    // Their object stays on the table, as others may have matched it already. Matches that
    // they had not handed in do not count.
    if (left.phase === "match") {
      return revealIfReady(
        left.finished.includes(player) ? left : { ...left, matches: without(left.matches, player) },
      );
    }
    return left;
  },

  isOver: (state) => state.phase === "over",
});

function without<T>(answers: Answers<T>, player: PlayerId): Answers<T> {
  return Object.fromEntries(Object.entries(answers).filter(([id]) => id !== player));
}

function waiting({ phase, players, brought, finished }: State): PlayerId[] {
  if (phase === "bring") return waitingFor(players, brought);
  return phase === "match" ? players.filter((id) => !finished.includes(id)) : [];
}

/** Starts a round: a new category for everyone, and enough objects to fill each hand. */
function deal(state: State): State {
  let { objectDeck, categoryDeck } = state;
  const hands: Record<PlayerId, readonly string[]> = {};
  const categories: Record<PlayerId, string> = {};
  for (const player of state.players) {
    const kept = (state.hands[player] ?? []).filter((object) => object !== state.brought[player]);
    const missing = HAND_SIZE - kept.length;
    hands[player] = [...kept, ...objectDeck.slice(0, missing)];
    objectDeck = objectDeck.slice(missing);
    categories[player] = categoryDeck[0] ?? "";
    categoryDeck = categoryDeck.slice(1);
  }
  return {
    ...state,
    phase: "bring",
    objectDeck,
    categoryDeck,
    hands,
    categories,
    brought: {},
    table: null,
    matches: {},
    finished: [],
    revealed: 0,
  };
}

function layTableIfReady(state: State, { random }: GameContext): State {
  if (waiting(state).length > 0) return state;
  const [decoy = "", ...categoryDeck] = state.categoryDeck;
  return {
    ...state,
    phase: "match",
    categoryDeck,
    table: {
      objects: state.players.map((player) => ({ player, object: state.brought[player] ?? "" })),
      categories: random.shuffle([...Object.values(state.categories), decoy]),
    },
  };
}

function match(
  state: State,
  { player: owner, category }: Extract<Action, { type: "match" }>,
  player: PlayerId,
): State | null {
  const { phase, table, finished, matches } = state;
  if (phase !== "match" || table === null || finished.includes(player)) return null;
  if (owner === player || !table.objects.some((entry) => entry.player === owner)) return null;
  const text = table.categories[category];
  if (text === undefined || text === state.categories[player]) return null;
  const others = Object.entries(matches[player] ?? {}).filter(([, used]) => used !== category);
  return {
    ...state,
    matches: { ...matches, [player]: { ...Object.fromEntries(others), [owner]: category } },
  };
}

const revealIfReady = (state: State): State =>
  waiting(state).length > 0 ? state : { ...state, phase: "reveal" };

function next(state: State): State {
  const objects = state.table?.objects ?? [];
  if (state.revealed < objects.length) return { ...state, revealed: state.revealed + 1 };
  // The last round stays on the table, so that its answers can still be seen.
  if (state.round === ROUNDS) return { ...state, phase: "over" };
  const points = pointsWith(
    state,
    objects.map(({ player }) => reveal(state, player)),
  );
  return deal({ ...state, round: state.round + 1, points });
}

/** Ends the game early. Answers that had not been revealed stay secret. */
const cutShort = (state: State): State => ({ ...state, phase: "over", cutShort: true });

function reveal({ table, categories, matches }: State, player: PlayerId): Reveal {
  return {
    player,
    category: table?.categories.indexOf(categories[player] ?? "") ?? -1,
    guesses: (table?.objects ?? []).flatMap(({ player: guesser }) => {
      const category = matches[guesser]?.[player];
      return category === undefined ? [] : [{ player: guesser, category }];
    }),
  };
}

/** Each correct match is worth a point to the guesser and a point to the object's owner. */
function pointsWith(state: State, reveals: readonly Reveal[]): Answers<number> {
  const points: Record<PlayerId, number> = { ...state.points };
  for (const { player, category, guesses } of reveals) {
    for (const guess of guesses) {
      if (guess.category !== category) continue;
      points[player] = (points[player] ?? 0) + 1;
      points[guess.player] = (points[guess.player] ?? 0) + 1;
    }
  }
  return points;
}

function decoyOf({ categories }: State, table: Table): number {
  const real = Object.values(categories);
  return table.categories.findIndex((category) => !real.includes(category));
}
