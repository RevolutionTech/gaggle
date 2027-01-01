import type { z } from "zod";
import type { Random } from "./random.ts";

export type PlayerId = string;

export interface GameMeta {
  /** Appears in messages, so never change it. */
  id: string;
  name: string;
  /** One short sentence for the lobby and the landing page. */
  description: string;
  /** Who designed the game, for the credits. Leave it out if there is nobody to credit. */
  designer?: string;
  /** Tags shown on the home and landing pages, such as "Cooperative". */
  genres: readonly string[];
  minPlayers: number;
  maxPlayers: number;
  /** Set to false to list the game only on /everything. */
  visible?: boolean;
}

export interface GameContext {
  random: Random;
  /** The current time in milliseconds. */
  now: number;
}

/**
 * The rules of a game, as pure functions over a state made of plain JSON. They must not
 * change the state they are given, or use any clock or randomness but those in `ctx`.
 */
export interface GameRules<State, Action, View> {
  meta: GameMeta;
  /**
   * Bump when the shape of State changes. A match saved by an older version cannot continue
   * after a deploy, so its room returns to the lobby.
   */
  stateVersion: number;
  /** Checks the shape of an action from a client. `act` checks whether it is allowed. */
  actionSchema: z.ZodType<Action>;

  setup(players: readonly PlayerId[], ctx: GameContext): State;

  /** Returns the new state, or null if the player may not do this now. */
  act(state: State, action: Action, player: PlayerId, ctx: GameContext): State | null;

  /**
   * What one viewer may know, with null for a spectator. Apart from `stream`, this is the
   * only way state leaves the server, so anything secret must be left out here and not
   * merely hidden in the UI.
   */
  view(state: State, viewer: PlayerId | null): View;

  /**
   * Names the current moment of play. An action aimed at an earlier moment is dropped, so a
   * double tap or a late message cannot count as the next move.
   */
  phaseKey(state: State): string;

  /**
   * The players the game cannot go on without. They may be notified if they are not looking.
   * Leave out moves that anyone may make, such as continuing to the next round.
   */
  awaiting(state: State): readonly PlayerId[];

  /** A player has left for good. Someone who only disconnects keeps their place. */
  removePlayer(state: State, player: PlayerId, ctx: GameContext): State;

  isOver(state: State): boolean;

  timer?: {
    /** When time runs out, on the clock of `ctx.now`, or null while nothing is timed. */
    deadline(state: State): number | null;
    /**
     * Time ran out. Must move the deadline later or clear it. The room waits a moment past
     * the deadline first, so that phones can hand in what was on screen.
     */
    expire(state: State, ctx: GameContext): State;
  };

  /**
   * Lets players send quick updates, such as pen strokes, without changing the state. They
   * go to everyone in the room, so they must never hold a secret. They are kept only until
   * the phase changes, and a restart loses them.
   */
  stream?: {
    chunkSchema: z.ZodType<unknown>;
    maySend(state: State, player: PlayerId): boolean;
  };
}

/** The clock and randomness that a match runs on. */
export interface GameEnv {
  random: Random;
  now(): number;
}

/** One play-through of a game. Hides the game's own types from the room that hosts it. */
export interface Match {
  readonly phaseKey: string;
  readonly isOver: boolean;
  /** Null while nothing is timed, and once the match is over. */
  readonly deadline: number | null;
  /** Who has to act now. Empty once the match is over. */
  readonly awaiting: readonly PlayerId[];
  /** Returns false if the action was invalid, late or not allowed. */
  act(player: PlayerId, phaseKey: string, action: unknown): boolean;
  /** Does nothing before the deadline. */
  expire(): void;
  /** The chunk to pass on, or null if it was invalid, late or not allowed. */
  checkChunk(player: PlayerId, phaseKey: string, chunk: unknown): { chunk: unknown } | null;
  /** Anyone who is not playing gets the spectator's view. */
  view(viewer: PlayerId): unknown;
  removePlayer(player: PlayerId): void;
  save(): SavedMatch;
}

/** Plain JSON that `Game.restore` can turn back into the same match. */
export interface SavedMatch {
  /** The players who have not left. */
  playing: PlayerId[];
  state: unknown;
}

export interface Game {
  readonly meta: GameMeta;
  readonly stateVersion: number;
  start(players: readonly PlayerId[], env: GameEnv): Match;
  /** Only for a match saved by a game with the same `stateVersion`. */
  restore(saved: SavedMatch, env: GameEnv): Match;
}

export function defineGame<State, Action, View>(rules: GameRules<State, Action, View>): Game {
  const contextOf = ({ random, now }: GameEnv): GameContext => ({ random, now: now() });

  function createMatch(players: readonly PlayerId[], initial: State, env: GameEnv): Match {
    const playing = new Set(players);
    let state = initial;
    const isCurrent = (player: PlayerId, phaseKey: string) =>
      playing.has(player) && !rules.isOver(state) && phaseKey === rules.phaseKey(state);
    const deadline = () => (rules.isOver(state) ? null : (rules.timer?.deadline(state) ?? null));

    return {
      get phaseKey() {
        return rules.phaseKey(state);
      },
      get isOver() {
        return rules.isOver(state);
      },
      get deadline() {
        return deadline();
      },
      get awaiting() {
        return rules.isOver(state) ? [] : rules.awaiting(state);
      },
      act(player, phaseKey, action) {
        if (!isCurrent(player, phaseKey)) return false;
        const parsed = rules.actionSchema.safeParse(action);
        const next = parsed.success ? rules.act(state, parsed.data, player, contextOf(env)) : null;
        if (next === null) return false;
        state = next;
        return true;
      },
      expire() {
        const due = deadline();
        const ctx = contextOf(env);
        if (rules.timer && due !== null && ctx.now >= due) {
          state = rules.timer.expire(state, ctx);
          const next = deadline();
          // Otherwise the room would keep expiring the same moment for ever.
          if (next !== null && next <= ctx.now) throw new Error("expire left the deadline passed");
        }
      },
      checkChunk(player, phaseKey, chunk) {
        if (!isCurrent(player, phaseKey) || !rules.stream?.maySend(state, player)) return null;
        const parsed = rules.stream.chunkSchema.safeParse(chunk);
        return parsed.success ? { chunk: parsed.data } : null;
      },
      view: (viewer) => rules.view(state, playing.has(viewer) ? viewer : null),
      removePlayer(player) {
        if (!playing.delete(player) || rules.isOver(state)) return;
        state = rules.removePlayer(state, player, contextOf(env));
      },
      save: () => ({ playing: [...playing], state }),
    };
  }

  return {
    meta: rules.meta,
    stateVersion: rules.stateVersion,
    start: (players, env) => createMatch(players, rules.setup(players, contextOf(env)), env),
    restore: ({ playing, state }, env) => createMatch(playing, state as State, env),
  };
}
