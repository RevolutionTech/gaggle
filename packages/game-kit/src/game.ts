import type { z } from "zod";
import type { Random } from "./random.ts";

export type PlayerId = string;

export interface GameMeta {
  /** Appears in messages, so never change it. */
  id: string;
  name: string;
  /** One short sentence for the game list. */
  description: string;
  minPlayers: number;
  maxPlayers: number;
}

export interface GameContext {
  random: Random;
}

/**
 * The rules of a game, as pure functions over a state made of plain JSON. They must not
 * change the state they are given, read the clock, or use any randomness but `ctx.random`.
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
   * What one viewer may know, with null for a spectator. This is the only way state leaves
   * the server, so anything secret must be left out here and not merely hidden in the UI.
   */
  view(state: State, viewer: PlayerId | null): View;

  /**
   * Names the current moment of play. An action aimed at an earlier moment is dropped, so a
   * double tap or a late message cannot count as the next move.
   */
  phaseKey(state: State): string;

  /** A player has left for good. Someone who only disconnects keeps their place. */
  removePlayer(state: State, player: PlayerId, ctx: GameContext): State;

  isOver(state: State): boolean;
}

/** One play-through of a game. Hides the game's own types from the room that hosts it. */
export interface Match {
  readonly phaseKey: string;
  readonly isOver: boolean;
  /** Returns false if the action was invalid, late or not allowed. */
  act(player: PlayerId, phaseKey: string, action: unknown): boolean;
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
  start(players: readonly PlayerId[], random: Random): Match;
  /** Only for a match saved by a game with the same `stateVersion`. */
  restore(saved: SavedMatch, random: Random): Match;
}

export function defineGame<State, Action, View>(rules: GameRules<State, Action, View>): Game {
  function createMatch(players: readonly PlayerId[], initial: State, ctx: GameContext): Match {
    const playing = new Set(players);
    let state = initial;
    return {
      get phaseKey() {
        return rules.phaseKey(state);
      },
      get isOver() {
        return rules.isOver(state);
      },
      act(player, phaseKey, action) {
        if (!playing.has(player) || rules.isOver(state)) return false;
        if (phaseKey !== rules.phaseKey(state)) return false;
        const parsed = rules.actionSchema.safeParse(action);
        const next = parsed.success ? rules.act(state, parsed.data, player, ctx) : null;
        if (next === null) return false;
        state = next;
        return true;
      },
      view: (viewer) => rules.view(state, playing.has(viewer) ? viewer : null),
      removePlayer(player) {
        if (!playing.delete(player) || rules.isOver(state)) return;
        state = rules.removePlayer(state, player, ctx);
      },
      save: () => ({ playing: [...playing], state }),
    };
  }

  return {
    meta: rules.meta,
    stateVersion: rules.stateVersion,
    start: (players, random) => createMatch(players, rules.setup(players, { random }), { random }),
    restore: ({ playing, state }, random) => createMatch(playing, state as State, { random }),
  };
}
