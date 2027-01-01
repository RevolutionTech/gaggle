import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineGame } from "@gaggle/game-kit";
import { games } from "@gaggle/games/server";
import {
  type ClientMessage,
  MAX_CLIENT_MESSAGE_BYTES,
  PROTOCOL_VERSION,
  parseServerMessage,
  ROOMS_PATH,
  type RoomView,
  type ServerMessage,
} from "@gaggle/protocol";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { WebSocket } from "ws";
import { z } from "zod";
import { METRIC_CHECKS } from "../../../scripts/metricChecks.ts";
import { loadPushKey, turnNotifier } from "./push.ts";
import { type Peer, Room } from "./room.ts";
import { RoomStore } from "./roomStore.ts";
import { RoomRegistry } from "./rooms.ts";
import { savedRoomSchema } from "./savedRoom.ts";
import { type RunningServer, startServer } from "./server.ts";

// Counters last as long as the process, so these tests compare before with after.

let dir: string;
let server: RunningServer;
const sockets: WebSocket[] = [];

const start = () => startServer({ port: 0, webRoot: dir, metricsPort: 0 });

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "gaggle-metrics-"));
  await writeFile(join(dir, "index.html"), "<h1>Gaggle</h1>");
  server = await start();
});

afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  for (const ws of sockets.splice(0)) ws.terminate();
  await server.close();
  await rm(dir, { recursive: true, force: true });
});

const publicUrl = (path: string) => `http://localhost:${server.port}${path}`;
const metricsUrl = (path: string) => `http://localhost:${server.metricsPort}${path}`;

const scrapeText = async () => (await fetch(metricsUrl("/metrics"))).text();

/** Every sample, keyed by its name and labels as written. */
async function scrape(): Promise<Map<string, number>> {
  const lines = (await scrapeText()).split("\n").filter((line) => line && !line.startsWith("#"));
  return new Map(
    lines.map((line) => {
      const space = line.lastIndexOf(" ");
      return [line.slice(0, space), Number(line.slice(space + 1))];
    }),
  );
}

/** How much a series has grown since `before` was scraped. */
async function grown(before: Map<string, number>, series: string): Promise<number> {
  const now = (await scrape()).get(series);
  const then = before.get(series);
  if (now === undefined || then === undefined) throw new Error(`No series ${series}`);
  return now - then;
}

function open(options: ConstructorParameters<typeof WebSocket>[2] = {}): Promise<WebSocket> {
  const ws = new WebSocket(`ws://localhost:${server.port}/ws`, options);
  sockets.push(ws);
  return new Promise((resolve, reject) => {
    ws.once("error", reject);
    ws.once("open", () => resolve(ws));
  });
}

const send = (ws: WebSocket, message: ClientMessage) => ws.send(JSON.stringify(message));
const hello: ClientMessage = { type: "hello", protocolVersion: PROTOCOL_VERSION };

async function createRoom(gameId = "skipping-stones") {
  return fetch(publicUrl(ROOMS_PATH), { method: "POST", body: JSON.stringify({ gameId }) });
}

/** A socket that has entered a room and taken a seat. */
async function seat(code: string, token: string, name: string) {
  const ws = await open();
  const seen: { view?: RoomView; pongs: number } = { pongs: 0 };
  ws.on("message", (data) => {
    const message = parseServerMessage(data.toString());
    if (message?.type === "room") seen.view = message.view;
    if (message?.type === "pong") seen.pongs++;
  });
  send(ws, hello);
  send(ws, { type: "enter", code, token });
  send(ws, { type: "join", name });
  await vi.waitFor(() => expect(seen.view?.you).toBeTruthy());
  return { ws, seen };
}

/** Two people in a new room, and the first has started a match. */
async function startMatch() {
  const { code } = (await (await createRoom()).json()) as { code: string };
  const token = "5eca7c0de5eca7c0de5eca7c0de5eca7";
  const host = await seat(code, token, "Zebedee Quux");
  const guest = await seat(code, "0ddba110ddba110ddba110ddba110ddb", "Wilhelmina");
  const playerIds = [host.seen.view?.you, guest.seen.view?.you].flatMap((id) => id ?? []);
  send(host.ws, { type: "startGame", playerIds });
  await vi.waitFor(() => expect(host.seen.view?.match).toBeTruthy());
  return { code, token, host };
}

test("serves well-formed text in Prometheus's format", async () => {
  await startMatch();
  const response = await fetch(metricsUrl("/metrics"));
  expect(response.headers.get("content-type")).toBe("text/plain; version=0.0.4; charset=utf-8");
  const text = await response.text();
  expect(text.endsWith("\n")).toBe(true);

  const lines = text.trimEnd().split("\n");
  const helped = lines.flatMap((line) => /^# HELP (\w+) .+$/.exec(line)?.[1] ?? []);
  const types = new Map(
    lines.flatMap((line) => {
      const [, name, type] = /^# TYPE (\w+) (counter|gauge|histogram)$/.exec(line) ?? [];
      return name && type ? [[name, type] as const] : [];
    }),
  );
  expect([...types.keys()]).toEqual(helped);
  expect(new Set(helped).size).toBe(helped.length);

  const samples = lines.filter((line) => !line.startsWith("#"));
  const families = [...types].flatMap(([name, type]) =>
    type === "histogram" ? [`${name}_bucket`, `${name}_sum`, `${name}_count`] : [name],
  );
  for (const sample of samples) {
    const [, name, value] = /^(\w+)(?:\{\w+="[^"\\]*"\})? (\S+)$/.exec(sample) ?? [];
    expect(families, sample).toContain(name);
    expect(Number.isFinite(Number(value)), sample).toBe(true);
  }
  const series = samples.map((sample) => sample.slice(0, sample.lastIndexOf(" ")));
  expect(new Set(series).size).toBe(series.length);

  const values = await scrape();
  const buckets = [...values].filter(([name]) => name.startsWith("gaggle_message_seconds_bucket"));
  const counts = buckets.map(([, count]) => count);
  expect(counts).toEqual([...counts].sort((a, b) => a - b));
  expect(counts.at(-1)).toBeGreaterThan(0);
  expect(counts.at(-1)).toBe(values.get("gaggle_message_seconds_count"));
});

test("has every series of every counter before anything has happened", async () => {
  vi.resetModules();
  const fresh = await import("./metrics.ts");
  const metrics = await fresh.serveMetrics(0, () => ({ sockets: 0, rooms: 0, matches: 0 }));
  const text = await (await fetch(`http://localhost:${metrics.port}/metrics`)).text();
  await metrics.close();
  const lines = text.split("\n");

  for (const { meta } of games) {
    expect(lines).toContain(`gaggle_rooms_created_total{game="${meta.id}"} 0`);
    expect(lines).toContain(`gaggle_matches_started_total{game="${meta.id}"} 0`);
    expect(lines).toContain(`gaggle_matches_finished_total{game="${meta.id}"} 0`);
  }
  for (const series of [
    'gaggle_errors_total{event="message-failed"}',
    'gaggle_errors_total{event="game-failed"}',
    'gaggle_errors_total{event="room-save-failed"}',
    'gaggle_errors_total{event="room-discarded"}',
    'gaggle_errors_total{event="totals-unreadable"}',
    'gaggle_errors_total{event="totals-save-failed"}',
    'gaggle_push_notifications_total{result="failed"}',
    'gaggle_connections_rejected_total{reason="address-limit"}',
    'gaggle_rooms_rejected_total{reason="server-full"}',
    'gaggle_socket_closes_total{reason="no-heartbeat"}',
  ]) {
    expect(lines).toContain(`${series} 0`);
  }
});

test("counts what is open, and what has been created and started", async () => {
  const before = await scrape();
  const { host } = await startMatch();
  send(host.ws, { type: "ping", id: 1 });
  await vi.waitFor(() => expect(host.seen.pongs).toBe(1));

  const during = await scrape();
  expect(during.get("gaggle_sockets_open")).toBe(2);
  expect(during.get("gaggle_rooms_open")).toBe(1);
  expect(during.get("gaggle_matches_active")).toBe(1);
  expect(await grown(before, 'gaggle_rooms_created_total{game="skipping-stones"}')).toBe(1);
  expect(await grown(before, 'gaggle_matches_started_total{game="skipping-stones"}')).toBe(1);
  expect(await grown(before, 'gaggle_rooms_created_total{game="surfwords"}')).toBe(0);
  // Two joins and the start. Entering and pings do not reach the room's message handling.
  expect(await grown(before, "gaggle_message_seconds_count")).toBe(3);

  send(host.ws, { type: "endGame" });
  await vi.waitFor(() => expect(host.seen.view?.match).toBeNull());
  expect((await scrape()).get("gaggle_matches_active")).toBe(0);
  expect(await grown(before, 'gaggle_matches_finished_total{game="skipping-stones"}')).toBe(0);
});

test("reports memory and when the process started", async () => {
  const values = await scrape();
  expect(values.get("process_resident_memory_bytes")).toBeGreaterThan(1_000_000);
  expect(values.get("nodejs_heap_used_bytes")).toBeGreaterThan(1_000_000);
  const started = Date.now() / 1000 - process.uptime();
  expect(Math.abs((values.get("process_start_time_seconds") ?? 0) - started)).toBeLessThan(1);
});

test("reports how late the event loop ran since the last scrape", async () => {
  const worst = 'gaggle_event_loop_delay_seconds{quantile="1"}';
  const pause = () => new Promise((resolve) => setTimeout(resolve, 100));
  await scrape();
  await pause();
  const blockedUntil = performance.now() + 300;
  while (performance.now() < blockedUntil);
  await pause();
  expect((await scrape()).get(worst)).toBeGreaterThan(0.2);
  expect((await scrape()).get(worst)).toBeLessThan(0.2);
});

test("leaves the sampling interval out of the event loop delay", async () => {
  await scrape();
  await new Promise((resolve) => setTimeout(resolve, 300));
  const median = (await scrape()).get('gaggle_event_loop_delay_seconds{quantile="0.5"}');
  expect(median).toBeGreaterThanOrEqual(0);
  expect(median).toBeLessThan(0.015);
});

test("keeps names, tokens and room codes out", async () => {
  const { code, token } = await startMatch();
  const text = await scrapeText();
  for (const secret of [code, token, "Zebedee", "Quux", "Wilhelmina", "127.0.0.1"]) {
    expect(text).not.toContain(secret);
  }
});

test("serves metrics on their own port only, and nothing else there", async () => {
  expect(server.metricsPort).not.toBe(server.port);
  expect(await (await fetch(publicUrl("/metrics"))).text()).toBe("<h1>Gaggle</h1>");
  expect((await fetch(metricsUrl("/"))).status).toBe(404);
  expect((await fetch(metricsUrl("/healthz"))).status).toBe(404);
  expect((await fetch(metricsUrl("/metrics"), { method: "POST" })).status).toBe(404);
});

test("serves no metrics without a port for them", async () => {
  const quiet = await startServer({ port: 0, webRoot: dir });
  expect(quiet.metricsPort).toBeNull();
  await quiet.close();
});

test("counts rooms that a limit stopped", async () => {
  const before = await scrape();
  for (let i = 0; i < 21; i++) await createRoom();
  expect(await grown(before, 'gaggle_rooms_rejected_total{reason="address-limit"}')).toBe(1);
  expect(await grown(before, 'gaggle_rooms_created_total{game="skipping-stones"}')).toBe(20);
});

test("counts rooms refused by a full server", async () => {
  const before = await scrape();
  vi.spyOn(RoomRegistry.prototype, "create").mockReturnValue(null);
  expect((await createRoom()).status).toBe(503);
  expect(await grown(before, 'gaggle_rooms_rejected_total{reason="server-full"}')).toBe(1);
});

test("counts sockets from other sites", async () => {
  const before = await scrape();
  await expect(open({ headers: { origin: "https://evil.example" } })).rejects.toThrow("403");
  expect(await grown(before, 'gaggle_connections_rejected_total{reason="other-origin"}')).toBe(1);
});

test("counts sockets over the limit for one address", async () => {
  const before = await scrape();
  // One at a time, so that the listen queue cannot overflow.
  for (let i = 0; i < 200; i++) await open();
  await expect(open()).rejects.toThrow("429");
  expect(await grown(before, 'gaggle_connections_rejected_total{reason="address-limit"}')).toBe(1);
});

const closedBy = (reason: string) => `gaggle_socket_closes_total{reason="${reason}"}`;

test.each<[string, string, (ws: WebSocket) => void]>([
  ["leaves", "client-closed", (ws) => ws.close()],
  ["leaves with a code", "client-closed", (ws) => ws.close(1001)],
  ["vanishes", "connection-lost", (ws) => ws.terminate()],
  ["speaks before hello", "no-hello", (ws) => send(ws, { type: "ping", id: 1 })],
  ["sends nonsense", "invalid-message", (ws) => ws.send("{")],
  [
    "sends too much at once",
    "message-too-large",
    (ws) => ws.send("x".repeat(MAX_CLIENT_MESSAGE_BYTES + 1)),
  ],
  [
    "sends text that is not text",
    "protocol-error",
    (ws) => ws.send(Buffer.of(0xff), { binary: false }),
  ],
  [
    "sends nonsense, then too much before the socket has closed",
    "invalid-message",
    (ws) => {
      ws.send("{");
      ws.send("x".repeat(MAX_CLIENT_MESSAGE_BYTES + 1));
    },
  ],
  ["is outdated", "outdated-client", (ws) => send(ws, { type: "hello", protocolVersion: 0 })],
  [
    "floods the server",
    "too-many-messages",
    (ws) => {
      send(ws, hello);
      for (let id = 0; id < 150; id++) send(ws, { type: "ping", id });
    },
  ],
  [
    "guesses codes",
    "too-many-wrong-codes",
    (ws) => {
      send(ws, hello);
      for (let i = 0; i < 31; i++) {
        send(ws, { type: "enter", code: "BCDF", token: "a".repeat(32) });
      }
    },
  ],
])("counts why a socket closed when a client %s", async (_name, reason, misbehave) => {
  const before = await scrape();
  misbehave(await open());
  await vi.waitFor(async () => expect(await grown(before, closedBy(reason))).toBe(1));
  const after = await scrape();
  const all = [...after.keys()].filter((series) => series.startsWith("gaggle_socket_closes"));
  const total = all.reduce((sum, s) => sum + (after.get(s) ?? 0) - (before.get(s) ?? 0), 0);
  expect(total).toBe(1);
});

test("counts sockets that stop answering", async () => {
  const before = await scrape();
  await server.close();
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  server = await start();
  await open({ autoPong: false });
  // The first beat pings, and the second finds no answer.
  vi.advanceTimersByTime(30_000);
  await vi.waitFor(async () => expect(await grown(before, closedBy("no-heartbeat"))).toBe(1));
});

test("counts sockets closed by a restart", async () => {
  const before = await scrape();
  await open();
  await server.close();
  server = await start();
  expect(await grown(before, closedBy("server-restarting"))).toBe(1);
});

/** Ends when anyone moves. It borrows a real game's ID, because only those are counted. */
function quickGame({ breaksWhenOver = false } = {}) {
  return defineGame<{ over: boolean }, "finish", null>({
    meta: {
      id: "tie-ara",
      name: "Quick",
      description: "",
      genres: [],
      minPlayers: 2,
      maxPlayers: 2,
    },
    stateVersion: 1,
    actionSchema: z.literal("finish"),
    setup: () => ({ over: false }),
    act: () => ({ over: true }),
    view: ({ over }) => {
      if (over && breaksWhenOver) throw new Error("Broken");
      return null;
    },
    phaseKey: () => "",
    awaiting: () => [],
    removePlayer: (state) => state,
    isOver: ({ over }) => over,
  });
}

const FINISHED = 'gaggle_matches_finished_total{game="tie-ara"}';

/** A room with a match under way, driven without sockets. */
function playing(game = quickGame()) {
  const room = new Room("BCDF", game);
  let view: RoomView | undefined;
  const ann: Peer = {
    send: (message: ServerMessage) => {
      if (message.type === "room") view = message.view;
    },
  };
  const bob: Peer = { send: () => {} };
  room.enter(ann, "ann");
  room.handle(ann, { type: "join", name: "Ann" });
  room.enter(bob, "bob");
  room.handle(bob, { type: "join", name: "Bob" });
  const playerIds = view?.players.map((p) => p.id) ?? [];
  room.handle(ann, { type: "startGame", playerIds });
  const finish = () => {
    const matchId = view?.match?.id ?? "";
    room.handle(ann, { type: "act", matchId, phaseKey: "", action: "finish" });
  };
  return { room, ann, finish, game };
}

test("counts a finished match once, however much happens afterwards", async () => {
  const before = await scrape();
  const { room, ann, finish } = playing();
  expect(room.hasActiveMatch).toBe(true);
  finish();
  room.handle(ann, { type: "rename", name: "Annie" });
  room.exit(ann);
  expect(room.hasActiveMatch).toBe(false);
  expect(await grown(before, FINISHED)).toBe(1);
});

test("does not count a match that the host ends early as finished", async () => {
  const before = await scrape();
  const { room, ann } = playing();
  room.handle(ann, { type: "endGame" });
  expect(room.hasActiveMatch).toBe(false);
  expect(await grown(before, FINISHED)).toBe(0);
});

test("does not count a finished match again after a restart", async () => {
  const { room, finish, game } = playing();
  finish();
  const before = await scrape();
  const saved = savedRoomSchema.parse(JSON.parse(JSON.stringify(room.save())));
  const restored = Room.restore(saved, [game]);
  restored.enter({ send: () => {} }, "ann");
  expect(restored.hasActiveMatch).toBe(false);
  expect(await grown(before, FINISHED)).toBe(0);
});

test("counts a game that breaks as it ends as failed, not finished", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const before = await scrape();
  const { room, finish } = playing(quickGame({ breaksWhenOver: true }));
  finish();
  expect(room.hasActiveMatch).toBe(false);
  expect(await grown(before, FINISHED)).toBe(0);
  expect(await grown(before, 'gaggle_errors_total{event="game-failed"}')).toBe(1);
});

test("counts rooms that cannot be saved or restored", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const before = await scrape();
  const store = join(dir, "rooms");
  const rooms = new RoomRegistry(games, new RoomStore(store));
  await rooms.restore();
  const [game] = games;
  expect(game && rooms.create(game)).toBeTruthy();
  await rm(store, { recursive: true });
  await rooms.save();
  expect(await grown(before, 'gaggle_errors_total{event="room-save-failed"}')).toBe(1);

  await mkdir(store);
  await writeFile(join(store, "BBBB.json"), "{");
  await new RoomStore(store).load();
  expect(await grown(before, 'gaggle_errors_total{event="room-discarded"}')).toBe(1);
});

test("counts what became of each notification", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const before = await scrape();
  const key = await loadPushKey();
  const endpoint = "https://fcm.googleapis.com/fcm/send/secret-id";
  for (const status of [201, 404, 410, 429]) {
    await turnNotifier(key, async () => new Response("", { status }))(endpoint);
  }
  await turnNotifier(key, async () => {
    throw new TypeError("offline");
  })(endpoint);

  const result = (name: string) => `gaggle_push_notifications_total{result="${name}"}`;
  expect(await grown(before, result("sent"))).toBe(1);
  expect(await grown(before, result("gone"))).toBe(2);
  expect(await grown(before, result("refused"))).toBe(1);
  expect(await grown(before, result("failed"))).toBe(1);
  expect(await grown(before, 'gaggle_errors_total{event="push-refused"}')).toBe(1);
  expect(await grown(before, 'gaggle_errors_total{event="push-failed"}')).toBe(1);
  expect(await scrapeText()).not.toContain("secret-id");
});

test("serves every metric that the dashboard asks for", async () => {
  const path = new URL("../../../ops/grafana-dashboard.json", import.meta.url);
  const dashboard = JSON.parse(await readFile(path, "utf8")) as {
    panels: { targets?: { expr: string }[] }[];
  };
  const queries = dashboard.panels.flatMap((panel) => panel.targets ?? []).map((t) => t.expr);
  const asked = new Set(queries.join(" ").match(/\b(gaggle|process|nodejs)_[a-z_]+/g));
  const served = new Set([...(await scrape()).keys()].map((series) => series.split("{")[0]));
  expect(asked.size).toBeGreaterThan(10);
  expect([...asked].filter((name) => !served.has(name))).toEqual([]);
});

// A query for a series that does not exist finds nothing, so a rename could blind an alert.
test("serves every metric and error event that the daily alerts ask for", async () => {
  const queries = METRIC_CHECKS.map((check) => check.query).join(" ");
  const names = new Set(queries.match(/\b(gaggle|process|nodejs)_[a-z_]+/g));
  const matchers = [...queries.matchAll(/event=~?"([^"]+)"/g)];
  const events = matchers.flatMap((matcher) => matcher[1]?.split("|") ?? []);
  const series = [...(await scrape()).keys()];
  const served = new Set(series.map((each) => each.split("{")[0]));

  expect(names.size).toBeGreaterThan(3);
  expect([...names].filter((name) => !served.has(name))).toEqual([]);
  expect(events.length).toBeGreaterThan(5);
  const unknown = events.filter(
    (event) => !series.includes(`gaggle_errors_total{event="${event}"}`),
  );
  expect(unknown).toEqual([]);
});
