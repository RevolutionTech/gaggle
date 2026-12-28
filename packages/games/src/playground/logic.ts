import {
  type Answers,
  countVotes,
  type Drawing,
  defineGame,
  drawingChunkSchema,
  type GameContext,
  type PlayerId,
  splitTeams,
  waitingFor,
} from "@gaggle/game-kit";
import { type Action, actionSchema, meta, type Phase, type View } from "./shared.ts";
import { WORDS } from "./words.ts";

/** One artist from each team. */
const ROUNDS = 2;
const MIN_OPTIONS = 4;
const SECONDS = { draw: 90, write: 60, vote: 30 };

interface Option {
  title: string;
  /** Null for the real word and for the game's own fakes. */
  author: PlayerId | null;
}

interface State {
  phase: Phase;
  deadline: number | null;
  round: number;
  /** Those still playing. */
  players: readonly PlayerId[];
  teams: readonly (readonly PlayerId[])[];
  scores: readonly number[];
  /** One for each round. */
  artists: readonly PlayerId[];
  words: readonly string[];
  drawing: Drawing | null;
  titles: Answers<string>;
  options: readonly Option[];
  votes: Answers<number>;
}

export const playground = defineGame<State, Action, View>({
  meta,
  stateVersion: 1,
  actionSchema,

  setup(players, ctx) {
    const teams = splitTeams(players, 2, ctx.random);
    return startRound(
      {
        phase: "draw",
        deadline: null,
        round: 0,
        players: [...players],
        teams,
        scores: [0, 0],
        artists: teams.flatMap((team) => team.slice(0, 1)),
        words: ctx.random.shuffle(WORDS).slice(0, ROUNDS),
        drawing: null,
        titles: {},
        options: [],
        votes: {},
      },
      0,
      ctx,
    );
  },

  act(state, action, player, ctx) {
    const isArtist = player === artistOf(state);
    switch (action.type) {
      case "drawing":
        if (state.phase !== "draw" || !isArtist) return null;
        return startWriting(state, action.drawing, ctx);
      case "title":
        if (state.phase !== "write" || !waitingOn(state).includes(player)) return null;
        return advance({ ...state, titles: { ...state.titles, [player]: action.title } }, ctx);
      case "vote": {
        if (state.phase !== "vote" || !waitingOn(state).includes(player)) return null;
        const option = state.options[action.option];
        if (!option || option.author === player) return null;
        return advance({ ...state, votes: { ...state.votes, [player]: action.option } }, ctx);
      }
      case "continue":
        return state.phase === "reveal" ? startRound(state, state.round + 1, ctx) : null;
    }
  },

  view(state, viewer) {
    const { phase, options, votes } = state;
    const revealed = phase === "reveal" || phase === "over";
    const yourOption = options.findIndex((option) => viewer !== null && option.author === viewer);
    return {
      phase,
      round: state.round,
      rounds: state.artists.length,
      teams: state.teams,
      scores: state.scores,
      artist: artistOf(state),
      word: revealed || viewer === artistOf(state) ? wordOf(state) : null,
      drawing: state.drawing,
      waiting: waitingOn(state),
      options: options.length > 0 ? options.map((option) => option.title) : null,
      yourOption: yourOption === -1 ? null : yourOption,
      yourVote: (viewer !== null ? votes[viewer] : null) ?? null,
      reveal: revealed
        ? {
            realOption: realOption(state),
            authors: options.map((option) => option.author),
            votes,
          }
        : null,
    };
  },

  phaseKey: (state) => `${state.round}-${state.phase}`,

  awaiting: waitingOn,

  removePlayer(state, player, ctx) {
    const next = { ...state, players: state.players.filter((id) => id !== player) };
    if (next.players.length < meta.minPlayers) return { ...next, phase: "over", deadline: null };
    if (state.phase === "draw" && player === artistOf(state)) {
      return startRound(next, state.round + 1, ctx);
    }
    return advance(next, ctx);
  },

  isOver: (state) => state.phase === "over",

  timer: {
    deadline: (state) => state.deadline,
    expire(state, ctx) {
      switch (state.phase) {
        case "draw":
          return startWriting(state, [], ctx);
        case "write":
          return startVoting(state, ctx);
        default:
          return revealAnswer(state);
      }
    },
  },

  stream: {
    chunkSchema: drawingChunkSchema,
    maySend: (state, player) => state.phase === "draw" && player === artistOf(state),
  },
});

const artistOf = (state: State) => state.artists[state.round] ?? "";
const wordOf = (state: State) => state.words[state.round] ?? "";
const realOption = (state: State) =>
  state.options.findIndex((option) => option.title === wordOf(state));
const inSeconds = (seconds: number, ctx: GameContext) => ctx.now + seconds * 1000;

function waitingOn(state: State): PlayerId[] {
  const guessers = state.players.filter((id) => id !== artistOf(state));
  if (state.phase === "draw") return [artistOf(state)];
  if (state.phase === "write") return waitingFor(guessers, state.titles);
  if (state.phase === "vote") return waitingFor(guessers, state.votes);
  return [];
}

/** Moves on once everyone has answered. */
function advance(state: State, ctx: GameContext): State {
  if (waitingOn(state).length > 0) return state;
  if (state.phase === "write") return startVoting(state, ctx);
  if (state.phase === "vote") return revealAnswer(state);
  return state;
}

/** Skips the rounds of artists who have left. */
function startRound(state: State, round: number, ctx: GameContext): State {
  const next = state.artists.findIndex((id, i) => i >= round && state.players.includes(id));
  // Staying on the last round keeps its answer on screen.
  if (next === -1) return { ...state, phase: "over", deadline: null };
  return {
    ...state,
    phase: "draw",
    deadline: inSeconds(SECONDS.draw, ctx),
    round: next,
    drawing: null,
    titles: {},
    options: [],
    votes: {},
  };
}

function startWriting(state: State, drawing: Drawing, ctx: GameContext): State {
  return { ...state, phase: "write", deadline: inSeconds(SECONDS.write, ctx), drawing };
}

function startVoting(state: State, ctx: GameContext): State {
  const options: Option[] = [{ title: wordOf(state), author: null }];
  const isNew = (title: string) =>
    options.every((option) => option.title.toLowerCase() !== title.toLowerCase());
  for (const [author, title] of Object.entries(state.titles)) {
    if (isNew(title)) options.push({ title, author });
  }
  const spares = ctx.random.shuffle(WORDS.filter((word) => !state.words.includes(word)));
  for (const title of spares) {
    if (options.length >= MIN_OPTIONS) break;
    if (isNew(title)) options.push({ title, author: null });
  }
  return {
    ...state,
    phase: "vote",
    deadline: inSeconds(SECONDS.vote, ctx),
    options: ctx.random.shuffle(options),
  };
}

/** A right answer scores for the voter's team and the artist's, a fake for its author's. */
function revealAnswer(state: State): State {
  const scores = [...state.scores];
  const score = (player: PlayerId, points: number) => {
    const team = state.teams.findIndex((members) => members.includes(player));
    if (team !== -1) scores[team] = (scores[team] ?? 0) + points;
  };
  const counts = countVotes(state.votes, state.options.length);
  const real = realOption(state);
  for (const [voter, option] of Object.entries(state.votes)) if (option === real) score(voter, 1);
  score(artistOf(state), counts[real] ?? 0);
  state.options.forEach(({ author }, i) => {
    if (author) score(author, counts[i] ?? 0);
  });
  return { ...state, phase: "reveal", deadline: null, scores };
}
