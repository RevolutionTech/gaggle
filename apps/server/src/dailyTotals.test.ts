import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineGame } from "@gaggle/game-kit";
import type { RoomView, ServerMessage } from "@gaggle/protocol";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { z } from "zod";
import { DailyTotals, dailyTotalsSchema, TOTALS_SAVE_INTERVAL_MS } from "./dailyTotals.ts";
import type { Peer } from "./room.ts";
import { RoomStore } from "./roomStore.ts";
import { EMPTY_ROOM_TTL_MS, RoomRegistry } from "./rooms.ts";

let dir: string;

const totalsPath = () => join(dir, "daily-totals.json");
const roomsDir = () => join(dir, "rooms");

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "gaggle-totals-"));
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  vi.setSystemTime("2027-01-01T12:00:00Z");
});

afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  await rm(dir, { recursive: true, force: true });
});

const readDays = async () =>
  dailyTotalsSchema.parse(JSON.parse(await readFile(totalsPath(), "utf8"))).days;

const NOTHING = {
  roomsCreated: 0,
  matchesStarted: 0,
  matchesFinished: 0,
  matchesAbandoned: 0,
  players: 0,
  finishedMatchSeconds: 0,
};
/** One room and one match of two people, before it has ended. */
const STARTED = { ...NOTHING, roomsCreated: 1, matchesStarted: 1, players: 2 };

/** Ends when anyone finishes it, and its rules throw once anyone breaks it. */
function quickGame({ stateVersion = 1, isOverThrows = false, id = "quick" } = {}) {
  return defineGame<{ over: boolean; broken: boolean }, "finish" | "break", null>({
    meta: { id, name: "Quick", description: "", genres: [], minPlayers: 2, maxPlayers: 3 },
    stateVersion,
    actionSchema: z.enum(["finish", "break"]),
    setup: () => ({ over: false, broken: false }),
    act: (state, action) =>
      action === "finish" ? { ...state, over: true } : { ...state, broken: true },
    view: ({ broken }) => {
      if (broken) throw new Error("Broken");
      return null;
    },
    phaseKey: () => "",
    awaiting: () => [],
    removePlayer: (state) => state,
    isOver: ({ over }) => {
      if (isOverThrows) throw new Error("Broken");
      return over;
    },
  });
}

/** What a server does when it starts. */
async function startUp(game = quickGame()) {
  const totals = await DailyTotals.load(dir);
  const rooms = new RoomRegistry([game], new RoomStore(roomsDir()), undefined, totals);
  await rooms.restore();
  return { totals, rooms };
}

type Running = Awaited<ReturnType<typeof startUp>>;

/** What a server does when it stops. */
async function shutDown({ totals, rooms }: Running) {
  await rooms.save();
  await totals.save();
}

class Phone implements Peer {
  readonly received: ServerMessage[] = [];
  send(message: ServerMessage) {
    this.received.push(message);
  }
  get view(): RoomView {
    const last = this.received.findLast((message) => message.type === "room");
    if (!last) throw new Error("No view received");
    return last.view;
  }
}

/** Enters an existing room on the two phones that play in every test here. */
function enter({ rooms }: Running, code: string) {
  const room = rooms.get(code);
  if (!room) throw new Error("No such room");
  const ann = new Phone();
  const bob = new Phone();
  rooms.enter(room, ann, "token-of-ann");
  rooms.enter(room, bob, "token-of-bob");
  const act = (action: "finish" | "break") =>
    room.handle(ann, {
      type: "act",
      matchId: ann.view.match?.id ?? "",
      phaseKey: "",
      action,
    });
  return {
    room,
    ann,
    bob,
    finish: () => act("finish"),
    breakRules: () => act("break"),
    endGame: () => room.handle(ann, { type: "endGame" }),
    leaveAll: () => {
      rooms.exit(room, ann);
      rooms.exit(room, bob);
    },
  };
}

/** A new room in which two people have started a match. */
function startMatch(running: Running) {
  const game = running.rooms.findGame("quick");
  const created = game && running.rooms.create(game);
  if (!created) throw new Error("Room was not created");
  const table = enter(running, created.code);
  table.room.handle(table.ann, { type: "join", name: "Annabel" });
  table.room.handle(table.bob, { type: "join", name: "Bobbington" });
  const playerIds = table.ann.view.players.map((player) => player.id);
  table.room.handle(table.ann, { type: "startGame", playerIds });
  return { ...table, code: created.code };
}

/** Rewrites a saved room as the previous release would have written it. */
async function forgetNewFields(code: string) {
  const path = join(roomsDir(), `${code}.json`);
  const saved = JSON.parse(await readFile(path, "utf8"));
  delete saved.match.startedAt;
  delete saved.match.isFinished;
  await writeFile(path, JSON.stringify(saved));
}

test("adds to the totals from before a restart", async () => {
  const first = await startUp();
  startMatch(first).finish();
  await shutDown(first);

  const second = await startUp();
  startMatch(second);
  await shutDown(second);

  expect(await readDays()).toEqual({
    "2027-01-01": {
      quick: { ...NOTHING, roomsCreated: 2, matchesStarted: 2, matchesFinished: 1, players: 4 },
    },
  });
});

test("counts a finished match once, with its length in whole seconds", async () => {
  const running = await startUp();
  const match = startMatch(running);
  vi.advanceTimersByTime(90_600);
  match.finish();
  vi.advanceTimersByTime(30_000);
  match.room.handle(match.ann, { type: "rename", name: "Annie" });
  match.endGame();
  match.leaveAll();
  vi.advanceTimersByTime(EMPTY_ROOM_TTL_MS);
  await shutDown(running);

  expect((await readDays())["2027-01-01"]?.quick).toEqual({
    ...STARTED,
    matchesFinished: 1,
    finishedMatchSeconds: 91,
  });
});

test("times a match from its start, across a restart", async () => {
  const first = await startUp();
  const { code } = startMatch(first);
  vi.advanceTimersByTime(60_000);
  await shutDown(first);

  const second = await startUp();
  vi.advanceTimersByTime(30_000);
  enter(second, code).finish();
  await shutDown(second);

  const third = await startUp();
  enter(third, code).endGame();
  await shutDown(third);

  expect((await readDays())["2027-01-01"]?.quick).toEqual({
    ...STARTED,
    matchesFinished: 1,
    finishedMatchSeconds: 90,
  });
});

test("never counts a match as lasting less than no time", async () => {
  const running = await startUp();
  const match = startMatch(running);
  vi.setSystemTime("2027-01-01T11:00:00Z");
  match.finish();
  await shutDown(running);

  expect((await readDays())["2027-01-01"]?.quick).toEqual({ ...STARTED, matchesFinished: 1 });
});

test("counts each event on the UTC day it happens", async () => {
  vi.setSystemTime("2027-01-01T23:59:30Z");
  const running = await startUp();
  const match = startMatch(running);
  vi.advanceTimersByTime(60_000);
  match.finish();
  await shutDown(running);

  expect(await readDays()).toEqual({
    "2027-01-01": { quick: STARTED },
    "2027-01-02": { quick: { ...NOTHING, matchesFinished: 1, finishedMatchSeconds: 60 } },
  });
});

test("counts a match that the host ends early as abandoned, once", async () => {
  const running = await startUp();
  const match = startMatch(running);
  vi.advanceTimersByTime(60_000);
  match.endGame();
  match.endGame();
  match.leaveAll();
  vi.advanceTimersByTime(EMPTY_ROOM_TTL_MS);
  await shutDown(running);

  expect((await readDays())["2027-01-01"]?.quick).toEqual({ ...STARTED, matchesAbandoned: 1 });
});

test("does not count a finished match that the host closes as abandoned", async () => {
  const running = await startUp();
  const match = startMatch(running);
  match.finish();
  match.endGame();
  await shutDown(running);

  expect((await readDays())["2027-01-01"]?.quick).toEqual({ ...STARTED, matchesFinished: 1 });
});

test("counts a match whose rules throw as abandoned", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const running = await startUp();
  const match = startMatch(running);
  match.breakRules();
  match.endGame();
  await shutDown(running);

  expect((await readDays())["2027-01-01"]?.quick).toEqual({ ...STARTED, matchesAbandoned: 1 });
});

test("counts a match left in a room that expires as abandoned, once", async () => {
  const first = await startUp();
  const match = startMatch(first);
  match.leaveAll();
  vi.advanceTimersByTime(EMPTY_ROOM_TTL_MS);
  await shutDown(first);
  await shutDown(await startUp());

  expect((await readDays())["2027-01-01"]?.quick).toEqual({ ...STARTED, matchesAbandoned: 1 });
});

test.each([
  ["its game's state changed shape", quickGame({ stateVersion: 2 })],
  ["its game was withdrawn", quickGame({ id: "other" })],
])("counts a match that cannot be restored because %s, once", async (_reason, game) => {
  const first = await startUp();
  startMatch(first);
  await shutDown(first);

  await shutDown(await startUp(game));
  await shutDown(await startUp(game));

  expect((await readDays())["2027-01-01"]?.quick).toEqual({ ...STARTED, matchesAbandoned: 1 });
});

test("does not count a finished match that cannot be restored as abandoned", async () => {
  const first = await startUp();
  startMatch(first).finish();
  await shutDown(first);

  await shutDown(await startUp(quickGame({ stateVersion: 2 })));

  expect((await readDays())["2027-01-01"]?.quick).toEqual({ ...STARTED, matchesFinished: 1 });
});

test("counts a match whose rules throw on restore as abandoned, once", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const first = await startUp();
  startMatch(first);
  await shutDown(first);

  await shutDown(await startUp(quickGame({ isOverThrows: true })));
  await shutDown(await startUp(quickGame({ isOverThrows: true })));

  expect((await readDays())["2027-01-01"]?.quick).toEqual({ ...STARTED, matchesAbandoned: 1 });
});

test("finishes a match saved by the previous release, without timing it", async () => {
  const first = await startUp();
  const { code } = startMatch(first);
  await shutDown(first);
  await forgetNewFields(code);

  const second = await startUp();
  vi.advanceTimersByTime(60_000);
  enter(second, code).finish();
  await shutDown(second);

  expect((await readDays())["2027-01-01"]?.quick).toEqual({ ...STARTED, matchesFinished: 1 });
});

test("does not guess whether a dropped match from the previous release had ended", async () => {
  const first = await startUp();
  const { code } = startMatch(first);
  await shutDown(first);
  await forgetNewFields(code);

  await shutDown(await startUp(quickGame({ stateVersion: 2 })));

  expect((await readDays())["2027-01-01"]?.quick).toEqual(STARTED);
});

test("keeps nothing about people, rooms or matches", async () => {
  const running = await startUp();
  const match = startMatch(running);
  const matchId = match.ann.view.match?.id ?? "";
  const playerIds = match.ann.view.players.map((player) => player.id);
  match.finish();
  await shutDown(running);

  const text = await readFile(totalsPath(), "utf8");
  expect(JSON.parse(text)).toEqual({
    version: 1,
    days: { "2027-01-01": { quick: { ...STARTED, matchesFinished: 1 } } },
  });
  expect(playerIds).toHaveLength(2);
  for (const secret of [match.code, matchId, ...playerIds, "Annabel", "Bobbington", "token-of"]) {
    expect(secret).not.toBe("");
    expect(text).not.toContain(secret);
  }
});

test("never sends a match's start time or finished flag to anyone", async () => {
  const first = await startUp();
  const match = startMatch(first);
  await shutDown(first);
  const second = await startUp();
  const back = enter(second, match.code);
  back.finish();

  const sent = JSON.stringify([match.ann, match.bob, back.ann, back.bob].map((p) => p.received));
  expect(sent).not.toContain("startedAt");
  expect(sent).not.toContain("isFinished");
  expect(sent).not.toContain(String(Date.parse("2027-01-01T12:00:00Z")));
});

test("saves by itself, readable only by the server's user", async () => {
  const totals = await DailyTotals.load(dir);
  totals.roomCreated("quick");
  vi.advanceTimersByTime(TOTALS_SAVE_INTERVAL_MS);
  await vi.waitFor(async () => expect(await readDays()).toHaveProperty("2027-01-01"));
  expect((await stat(totalsPath())).mode & 0o777).toBe(0o600);
});

test("tries a failed save again at the next interval", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const totals = await DailyTotals.load(dir);
  // A directory in the way of the temporary file makes the write fail.
  await mkdir(`${totalsPath()}.tmp`);
  totals.roomCreated("quick");
  vi.advanceTimersByTime(TOTALS_SAVE_INTERVAL_MS);
  await vi.waitFor(() => expect(log).toHaveBeenCalledOnce());
  expect(log.mock.calls[0]?.[0]).toContain('"totals-save-failed"');

  await rm(`${totalsPath()}.tmp`, { recursive: true });
  vi.advanceTimersByTime(TOTALS_SAVE_INTERVAL_MS);
  await vi.waitFor(async () => expect(await readDays()).toHaveProperty("2027-01-01"));
});

test("saves what is counted while a save is under way", async () => {
  const totals = await DailyTotals.load(dir);
  totals.roomCreated("quick");
  const saving = totals.save();
  await new Promise(setImmediate);
  totals.roomCreated("quick");
  await saving;
  await totals.save();

  expect((await readDays())["2027-01-01"]?.quick?.roomsCreated).toBe(2);
});

test("writes nothing without a data directory", async () => {
  const totals = await DailyTotals.load(undefined);
  totals.roomCreated("quick");
  await totals.save();
  expect(await readdir(dir)).toEqual([]);
});

test.each([
  ["is damaged", '{"version":1,"days":{"Zebedee'],
  ["has an unknown version", '{"version":2,"days":{},"note":"Zebedee"}'],
  ["has a field it should not", '{"version":1,"days":{},"note":"Zebedee"}'],
])("sets aside a file that %s, and starts empty", async (_problem, contents) => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  await writeFile(totalsPath(), contents);

  const totals = await DailyTotals.load(dir);
  totals.roomCreated("quick");
  await totals.save();

  const aside = `daily-totals.damaged-${Date.now()}.json`;
  expect((await readdir(dir)).sort()).toEqual([aside, "daily-totals.json"]);
  expect(await readFile(join(dir, aside), "utf8")).toBe(contents);
  expect((await readDays())["2027-01-01"]?.quick?.roomsCreated).toBe(1);
  expect(log).toHaveBeenCalledOnce();
  expect(log.mock.calls[0]?.[0]).toContain('"totals-unreadable"');
  expect(log.mock.calls[0]?.[0]).not.toContain("Zebedee");
});

test("never overwrites a damaged file that it cannot set aside", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await writeFile(totalsPath(), "precious");
  // A directory that is not empty already has the name that the file would move to.
  await mkdir(join(dir, `daily-totals.damaged-${Date.now()}.json`, "taken"), { recursive: true });

  const totals = await DailyTotals.load(dir);
  totals.roomCreated("quick");
  vi.advanceTimersByTime(TOTALS_SAVE_INTERVAL_MS);
  await totals.save();

  expect(await readFile(totalsPath(), "utf8")).toBe("precious");
});
