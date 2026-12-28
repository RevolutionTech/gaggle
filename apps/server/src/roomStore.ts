import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { type SavedRoom, savedRoomSchema } from "./savedRoom.ts";

/** Keeps each room in its own file, so that rooms survive a restart. */
export class RoomStore {
  readonly #dir: string;

  constructor(dir: string) {
    this.#dir = dir;
  }

  /** Files that cannot be read are deleted: a broken room must not stop the server. */
  async load(): Promise<SavedRoom[]> {
    await mkdir(this.#dir, { recursive: true, mode: 0o700 });
    const rooms: SavedRoom[] = [];
    for (const file of await readdir(this.#dir)) {
      const path = join(this.#dir, file);
      const room = file.endsWith(".json") ? await readRoom(path) : null;
      if (room) rooms.push(room);
      else await rm(path, { recursive: true, force: true });
    }
    return rooms;
  }

  async save(room: SavedRoom): Promise<void> {
    const path = this.#path(room.code);
    // Renaming is atomic, so a crash part way leaves the previous file whole.
    await writeFile(`${path}.tmp`, JSON.stringify(room), { mode: 0o600 });
    await rename(`${path}.tmp`, path);
  }

  async remove(code: string): Promise<void> {
    await rm(this.#path(code), { force: true });
  }

  #path(code: string): string {
    return join(this.#dir, `${code}.json`);
  }
}

async function readRoom(path: string): Promise<SavedRoom | null> {
  try {
    return savedRoomSchema.parse(JSON.parse(await readFile(path, "utf8")));
  } catch {
    // The reason could quote player text, so it is not logged.
    console.error("Discarded a saved room that could not be read");
    return null;
  }
}
