import type { ComponentType } from "react";
import type { GameMeta, PlayerId } from "./game.ts";

export interface GameUiProps<View, Action> {
  view: View;
  /** Null when watching. */
  you: PlayerId | null;
  /** Everyone who started this match, including any who have since left. */
  players: readonly { id: PlayerId; name: string }[];
  /** False while disconnected, when actions cannot be sent. */
  online: boolean;
  act(action: Action): void;
}

export interface ClientGame {
  readonly meta: GameMeta;
  readonly Ui: ComponentType<GameUiProps<unknown, unknown>>;
}

export function defineClientGame<View, Action>(
  meta: GameMeta,
  Ui: ComponentType<GameUiProps<View, Action>>,
): ClientGame {
  // Safe because the server only sends this component views made by the matching game.
  return { meta, Ui: Ui as ComponentType<GameUiProps<unknown, unknown>> };
}
