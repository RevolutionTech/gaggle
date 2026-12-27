import { randomInt } from "node:crypto";
import type { Game } from "@gaggle/game-kit";
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from "@gaggle/protocol";
import { type Peer, Room } from "./room.ts";

/** How long a room survives with nobody connected. */
export const EMPTY_ROOM_TTL_MS = 30 * 60_000;
/** Keeps memory bounded, and codes sparse enough that a mistyped one rarely matches. */
export const MAX_ROOMS = 2_000;

export class RoomRegistry {
  readonly #games: readonly Game[];
  readonly #rooms = new Map<string, Room>();
  readonly #expiry = new Map<Room, NodeJS.Timeout>();

  constructor(games: readonly Game[]) {
    this.#games = games;
  }

  /** Returns null when the server is full. */
  create(): Room | null {
    if (this.#rooms.size >= MAX_ROOMS) return null;
    let code: string;
    do code = randomCode();
    while (this.#rooms.has(code));
    const room = new Room(code, this.#games);
    this.#rooms.set(code, room);
    this.#expireLater(room);
    return room;
  }

  /** Returns null when there is no such room. */
  enter(code: string, peer: Peer, token: string): Room | null {
    const room = this.#rooms.get(code);
    if (!room) return null;
    clearTimeout(this.#expiry.get(room));
    this.#expiry.delete(room);
    room.enter(peer, token);
    return room;
  }

  exit(room: Room, peer: Peer): void {
    room.exit(peer);
    if (room.isEmpty) this.#expireLater(room);
  }

  #expireLater(room: Room): void {
    clearTimeout(this.#expiry.get(room));
    const timer = setTimeout(() => {
      this.#expiry.delete(room);
      this.#rooms.delete(room.code);
      room.dispose();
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
