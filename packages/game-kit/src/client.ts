import type { ComponentType } from "react";
import type { Credit } from "./credits.ts";
import type { GameMeta, PlayerId } from "./game.ts";

export { type Credit, LICENSES } from "./credits.ts";
export { playerCount, tabTitle } from "./labels.ts";

/** Quick updates that players send each other outside the game's state. */
export interface Stream {
  /** `reset` makes this chunk replace everything the sender sent before. */
  send(chunk: unknown, options?: { reset?: boolean }): void;
  subscribe(listener: () => void): () => void;
  /** What one player, this one included, has sent during this phase. */
  read(from: PlayerId): readonly unknown[];
}

export interface GameUiProps<View, Action> {
  view: View;
  /** Null when watching. */
  you: PlayerId | null;
  /** Everyone who started this match, including any who have since left. */
  players: readonly { id: PlayerId; name: string }[];
  /** False while disconnected, when actions cannot be sent. */
  online: boolean;
  /** When time runs out, by this phone's `Date.now()`. Null if nothing is timed. */
  endsAt: number | null;
  stream: Stream;
  act(action: Action): void;
}

export interface ClientGame {
  readonly meta: GameMeta;
  /** The address of the splash image. */
  readonly splash: string;
  readonly Ui: ComponentType<GameUiProps<unknown, unknown>>;
  /**
   * Explains how to play, made from the `Help` components in the kit's UI. The app adds the
   * title, and the buttons that open it on the landing page, in the lobby and during play.
   * Null if everyone knows the game.
   */
  readonly Help: ComponentType | null;
  /** Everyone whose art the game uses, for the credits and landing pages. */
  readonly credits: readonly Credit[];
}

export function defineClientGame<View, Action>(
  meta: GameMeta,
  splash: string,
  Ui: ComponentType<GameUiProps<View, Action>>,
  Help: ComponentType | null = null,
  credits: readonly Credit[] = [],
): ClientGame {
  // Safe because the server only sends this component views made by the matching game.
  return {
    meta,
    splash,
    Ui: Ui as ComponentType<GameUiProps<unknown, unknown>>,
    Help,
    credits,
  };
}
