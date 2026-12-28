import { mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { games } from "@gaggle/games/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { RoomStore } from "./roomStore.ts";
import { EMPTY_ROOM_TTL_MS, RoomRegistry } from "./rooms.ts";

let dir: string;
let rooms: RoomRegistry;

const open = async () => {
  const registry = new RoomRegistry(games, new RoomStore(dir));
  await registry.restore();
  return registry;
};
const createCode = () => {
  const [game] = games;
  const room = game && rooms.create(game);
  if (!room) throw new Error("Room was not created");
  return room.code;
};

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "gaggle-rooms-"));
  rooms = await open();
});
afterEach(async () => {
  vi.useRealTimers();
  await rm(dir, { recursive: true });
});

test("rooms come back after a restart", async () => {
  const code = createCode();
  await rooms.save();
  expect((await open()).get(code)?.code).toBe(code);
});

test("saves by itself, readable only by the server's user", async () => {
  const code = createCode();
  await vi.waitFor(async () => expect(await readdir(dir)).toEqual([`${code}.json`]), 3_000);
  expect((await stat(join(dir, `${code}.json`))).mode & 0o777).toBe(0o600);
});

test("deletes the file of an expired room", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  createCode();
  await rooms.save();
  expect(await readdir(dir)).toHaveLength(1);
  vi.advanceTimersByTime(EMPTY_ROOM_TTL_MS);
  await rooms.save();
  expect(await readdir(dir)).toEqual([]);
});

test("discards files it cannot use and keeps the rest", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const code = createCode();
  await rooms.save();
  await writeFile(join(dir, "BBBB.json"), '{"version":1,');
  await writeFile(join(dir, "CCCC.json"), '{"version":0,"code":"CCCC"}');
  await writeFile(join(dir, "DDDD.json.tmp"), "half a file");
  expect((await open()).get(code)).not.toBeNull();
  expect(await readdir(dir)).toEqual([`${code}.json`]);
  expect(log).toHaveBeenCalledTimes(2);
  log.mockRestore();
});

test("tries again after a failed save", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const code = createCode();
  await rm(dir, { recursive: true });
  await rooms.save();
  expect(log).toHaveBeenCalledOnce();
  await new RoomStore(dir).load();
  await rooms.save();
  expect(await readdir(dir)).toEqual([`${code}.json`]);
  log.mockRestore();
});
