import { randomInt } from "node:crypto";
import type { Game } from "@gaggle/game-kit";
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from "@gaggle/protocol";
import { recordNothing, type TotalsRecorder } from "./dailyTotals.ts";
import { logError } from "./log.ts";
import { roomsCreated } from "./metrics.ts";
import type { NotifyTurn } from "./push.ts";
import { type Peer, Room } from "./room.ts";
import type { RoomStore } from "./roomStore.ts";

/** How long a room survives with nobody connected. */
export const EMPTY_ROOM_TTL_MS = 30 * 60_000;
/** Keeps memory bounded, and codes sparse enough that a mistyped one rarely matches. */
export const MAX_ROOMS = 2_000;
/** The most play that a crash can lose. A normal restart loses none. */
export const SAVE_INTERVAL_MS = 1_000;

export class RoomRegistry {
  readonly #games: readonly Game[];
  readonly #store: RoomStore | null;
  readonly #notifyTurn: NotifyTurn | undefined;
  readonly #totals: TotalsRecorder;
  readonly #rooms = new Map<string, Room>();
  readonly #expiry = new Map<Room, NodeJS.Timeout>();
  /** Codes of rooms that were changed or deleted since they were last saved. */
  readonly #unsaved = new Set<string>();
  #saveTimer: NodeJS.Timeout | undefined;
  #saving: Promise<void> = Promise.resolve();

  /** Without a store, rooms live only in memory. */
  constructor(
    games: readonly Game[],
    store: RoomStore | null = null,
    notifyTurn?: NotifyTurn,
    totals: TotalsRecorder = recordNothing,
  ) {
    this.#games = games;
    this.#store = store;
    this.#notifyTurn = notifyTurn;
    this.#totals = totals;
  }

  /** Brings back saved rooms. Call once, before anyone can connect. */
  async restore(): Promise<void> {
    if (!this.#store) return;
    for (const saved of await this.#store.load()) {
      const room = Room.restore(
        saved,
        this.#games,
        () => this.#changed(saved.code),
        this.#notifyTurn,
        this.#totals,
      );
      this.#rooms.set(room.code, room);
      this.#expireLater(room);
    }
  }

  findGame(id: string): Game | null {
    return this.#games.find((game) => game.meta.id === id) ?? null;
  }

  /** Returns null when the server is full. */
  create(game: Game): Room | null {
    if (this.#rooms.size >= MAX_ROOMS) return null;
    let code: string;
    do code = randomCode();
    while (this.#rooms.has(code));
    const room = new Room(code, game, () => this.#changed(code), this.#notifyTurn, this.#totals);
    this.#rooms.set(code, room);
    this.#expireLater(room);
    this.#changed(code);
    roomsCreated.increment(game.meta.id);
    this.#totals.roomCreated(game.meta.id);
    return room;
  }

  get openCount(): number {
    return this.#rooms.size;
  }

  get activeMatchCount(): number {
    let count = 0;
    for (const room of this.#rooms.values()) if (room.hasActiveMatch) count++;
    return count;
  }

  get(code: string): Room | null {
    return this.#rooms.get(code) ?? null;
  }

  /** Returns false if the room has no space for the peer. */
  enter(room: Room, peer: Peer, token: string): boolean {
    if (!room.enter(peer, token)) return false;
    clearTimeout(this.#expiry.get(room));
    this.#expiry.delete(room);
    return true;
  }

  exit(room: Room, peer: Peer): void {
    room.exit(peer);
    if (room.isEmpty) this.#expireLater(room);
  }

  /** Writes every unsaved room. Resolves once all of them have been tried. */
  save(): Promise<void> {
    clearTimeout(this.#saveTimer);
    this.#saveTimer = undefined;
    // One pass at a time, so an older version of a room can never land on a newer one.
    this.#saving = this.#saving.then(() => this.#saveNow());
    return this.#saving;
  }

  async #saveNow(): Promise<void> {
    const store = this.#store;
    if (!store) return;
    const codes = [...this.#unsaved];
    this.#unsaved.clear();
    for (const code of codes) {
      try {
        const room = this.#rooms.get(code);
        await (room ? store.save(room.save()) : store.remove(code));
      } catch (error) {
        logError("room-save-failed", error, { room: code });
        this.#changed(code);
      }
    }
  }

  #changed(code: string): void {
    if (!this.#store) return;
    this.#unsaved.add(code);
    this.#saveTimer ??= setTimeout(() => this.save(), SAVE_INTERVAL_MS).unref();
  }

  #expireLater(room: Room): void {
    clearTimeout(this.#expiry.get(room));
    const timer = setTimeout(() => {
      this.#expiry.delete(room);
      this.#rooms.delete(room.code);
      room.dispose();
      this.#changed(room.code);
    }, EMPTY_ROOM_TTL_MS);
    timer.unref();
    this.#expiry.set(room, timer);
  }
}

function randomCode(): string {
  return Array.from(
    { length: ROOM_CODE_LENGTH },
    () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)],
  ).join("");
}
