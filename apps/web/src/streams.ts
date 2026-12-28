import type { PlayerId } from "@gaggle/game-kit";
import type { Stream } from "@gaggle/game-kit/client";
import type { ClientMessage, ServerMessage } from "@gaggle/protocol";

type Outgoing = Extract<ClientMessage, { type: "stream" }>;
type Incoming = Extract<ServerMessage, { type: "stream" }>;

const NOTHING: readonly unknown[] = [];

/** Holds what players have streamed in the current phase, including this one. */
export class StreamStore {
  readonly #send: (message: Outgoing) => void;
  readonly #listeners = new Set<() => void>();
  #matchId = "";
  #phaseKey = "";
  #you: PlayerId | null = null;
  #chunks = new Map<PlayerId, readonly unknown[]>();

  constructor(send: (message: Outgoing) => void) {
    this.#send = send;
  }

  /** Call with every new view. A new phase forgets everything from the last one. */
  setPhase(matchId: string, phaseKey: string, you: PlayerId | null): void {
    this.#you = you;
    if (this.#isCurrent(matchId, phaseKey)) return;
    this.#matchId = matchId;
    this.#phaseKey = phaseKey;
    this.#chunks = new Map();
    this.#notify();
  }

  receive({ matchId, phaseKey, from, reset, chunks }: Incoming): void {
    if (!this.#isCurrent(matchId, phaseKey)) return;
    // After a reconnect the server may be missing what was drawn meanwhile, so this
    // phone's own copy wins. After a reload there is none, and the server's is used.
    if (from === this.#you && this.#chunks.has(from)) return;
    this.#add(from, chunks, reset);
  }

  forPhase(matchId: string, phaseKey: string): Stream {
    return {
      send: (chunk, { reset = false } = {}) => {
        if (!this.#you || !this.#isCurrent(matchId, phaseKey)) return;
        this.#add(this.#you, [chunk], reset);
        this.#send({ type: "stream", matchId, phaseKey, reset, chunk });
      },
      subscribe: (listener) => {
        this.#listeners.add(listener);
        return () => this.#listeners.delete(listener);
      },
      read: (from) =>
        (this.#isCurrent(matchId, phaseKey) ? this.#chunks.get(from) : null) ?? NOTHING,
    };
  }

  #add(from: PlayerId, chunks: readonly unknown[], reset: boolean): void {
    const earlier = reset ? NOTHING : (this.#chunks.get(from) ?? NOTHING);
    this.#chunks.set(from, [...earlier, ...chunks]);
    this.#notify();
  }

  #isCurrent(matchId: string, phaseKey: string): boolean {
    return matchId === this.#matchId && phaseKey === this.#phaseKey;
  }

  #notify(): void {
    for (const listener of this.#listeners) listener();
  }
}
