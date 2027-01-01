import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type ClientMessage,
  MAX_CLIENT_MESSAGE_BYTES,
  PROTOCOL_VERSION,
  PUSH_KEY_PATH,
  parseServerMessage,
  pushKeyResponseSchema,
  ROOMS_PATH,
} from "@gaggle/protocol";
import { afterEach, beforeEach, expect, test } from "vitest";
import { WebSocket } from "ws";
import { dailyTotalsSchema } from "./dailyTotals.ts";
import { type RunningServer, startServer } from "./server.ts";

let webRoot: string;
let server: RunningServer;

beforeEach(async () => {
  webRoot = await mkdtemp(join(tmpdir(), "gaggle-"));
  await mkdir(join(webRoot, "assets"));
  await writeFile(join(webRoot, "index.html"), "<h1>Gaggle</h1>");
  await writeFile(join(webRoot, "assets/app-abc123.js"), "export {};");
  server = await startServer({ port: 0, webRoot });
});

afterEach(async () => {
  await server.close();
  await rm(webRoot, { recursive: true });
});

const url = (path: string) => `http://localhost:${server.port}${path}`;

const createRoom = (body: unknown = { gameId: "skipping-stones" }) =>
  fetch(url(ROOMS_PATH), { method: "POST", body: JSON.stringify(body) });

function open(origin?: string): WebSocket {
  return new WebSocket(
    `ws://localhost:${server.port}/ws`,
    origin === undefined ? {} : { headers: { origin } },
  );
}

/** Sends messages once open, then collects replies until the server closes or `count` arrive. */
function exchange(ws: WebSocket, outgoing: (ClientMessage | string)[], count = Infinity) {
  return new Promise<{ replies: unknown[]; code: number | null }>((resolve, reject) => {
    const replies: unknown[] = [];
    ws.on("error", reject);
    ws.on("open", () => {
      for (const m of outgoing) ws.send(typeof m === "string" ? m : JSON.stringify(m));
    });
    ws.on("message", (data) => {
      replies.push(parseServerMessage(data.toString()));
      if (replies.length === count) resolve({ replies, code: null });
    });
    ws.on("close", (code) => resolve({ replies, code }));
  });
}

const hello: ClientMessage = { type: "hello", protocolVersion: PROTOCOL_VERSION };

test("answers the health check", async () => {
  expect(await (await fetch(url("/healthz"))).text()).toBe("ok");
});

test("gives browsers its key for notifications", async () => {
  const response = await fetch(url(PUSH_KEY_PATH));
  expect(pushKeyResponseSchema.parse(await response.json()).publicKey).toHaveLength(87);
});

test("serves the page, uncached, for any client-side route", async () => {
  for (const path of ["/", "/BCDF"]) {
    const response = await fetch(url(path));
    expect(await response.text()).toBe("<h1>Gaggle</h1>");
    expect(response.headers.get("cache-control")).toBe("no-cache");
  }
});

test("caches hashed assets and returns 404 for missing ones", async () => {
  const found = await fetch(url("/assets/app-abc123.js"));
  expect(found.status).toBe(200);
  expect(found.headers.get("cache-control")).toContain("immutable");

  const missing = await fetch(url("/assets/gone.js"));
  expect(missing.status).toBe(404);
  expect(missing.headers.get("cache-control")).toBeNull();
});

test("welcomes a client and answers its pings", async () => {
  const { replies } = await exchange(open(), [hello, { type: "ping", id: 7 }], 2);
  expect(replies).toEqual([{ type: "welcome" }, { type: "pong", id: 7 }]);
});

test("tells an outdated client to reload", async () => {
  const result = await exchange(open(), [{ type: "hello", protocolVersion: 0 }]);
  expect(result).toEqual({ replies: [{ type: "reload" }], code: 1000 });
});

test.each([
  ["a message before hello", { type: "ping", id: 1 } as const, 1008],
  ["malformed JSON", "{", 1008],
  ["an unknown message type", '{"type":"nope"}', 1008],
  ["an oversized message", "x".repeat(MAX_CLIENT_MESSAGE_BYTES + 1), 1009],
])("disconnects a client that sends %s", async (_name, message, code) => {
  expect(await exchange(open(), [message])).toEqual({ replies: [], code });
});

test("accepts sockets from its own origin only", async () => {
  const own = await exchange(open(`http://localhost:${server.port}`), [hello], 1);
  expect(own.replies).toEqual([{ type: "welcome" }]);
  await expect(exchange(open("https://evil.example"), [hello])).rejects.toThrow("403");
});

test("closes sockets with a restart code on shutdown", async () => {
  const ws = open();
  await exchange(ws, [hello], 1);
  const code = new Promise((resolve) => ws.on("close", resolve));
  await server.close();
  expect(await code).toBe(1012);
  server = await startServer({ port: 0, webRoot });
});

test("creates a room that a client can enter and join", async () => {
  const response = await createRoom();
  expect(response.status).toBe(201);
  const { code } = (await response.json()) as { code: string };

  const messages: ClientMessage[] = [
    hello,
    { type: "enter", code, token: "a".repeat(32) },
    { type: "join", name: "Ann" },
  ];
  const { replies } = await exchange(open(), messages, 3);
  expect(replies).toMatchObject([
    { type: "welcome" },
    { type: "room", view: { code, gameId: "skipping-stones", you: null, players: [] } },
    { type: "room", view: { code, players: [{ name: "Ann", connected: true }] } },
  ]);
});

test("reports a room that does not exist", async () => {
  const enter: ClientMessage = { type: "enter", code: "BCDF", token: "a".repeat(32) };
  const { replies } = await exchange(open(), [hello, enter], 2);
  expect(replies).toEqual([{ type: "welcome" }, { type: "noRoom" }]);
});

test("rejects a room for a game that does not exist", async () => {
  for (const body of [{ gameId: "nope" }, {}, null]) {
    expect((await createRoom(body)).status).toBe(400);
  }
  expect((await createRoom({ gameId: "x".repeat(2_000) })).status).toBe(413);
});

test("limits how fast one address can create rooms", async () => {
  const statuses: number[] = [];
  for (let i = 0; i < 21; i++) {
    statuses.push((await createRoom()).status);
  }
  expect(statuses.filter((status) => status === 201)).toHaveLength(20);
  expect(statuses.at(-1)).toBe(429);
});

test("stops an address that guesses codes, even when a guess is right", async () => {
  const created = await createRoom();
  const { code } = (await created.json()) as { code: string };
  const wrong = code === "BBBB" ? "CCCC" : "BBBB";
  const enter = (guess: string): ClientMessage => ({
    type: "enter",
    code: guess,
    token: "a".repeat(32),
  });
  const guesses = Array.from({ length: 30 }, () => enter(wrong));
  const { replies, code: closed } = await exchange(open(), [hello, ...guesses, enter(code)]);
  expect(replies).toHaveLength(31);
  expect(closed).toBe(1008);
});

test("disconnects a client that floods the server", async () => {
  const pings = Array.from({ length: 150 }, (_, id): ClientMessage => ({ type: "ping", id }));
  expect((await exchange(open(), [hello, ...pings])).code).toBe(1008);
});

test("keeps daily totals across restarts, counting what a restart drops", async () => {
  await server.close();
  const dataDir = join(webRoot, "data");
  const restart = () => startServer({ port: 0, webRoot, dataDir });
  server = await restart();
  const { code } = (await (await createRoom()).json()) as { code: string };
  await server.close();

  // A match that this release cannot continue, as a deploy can leave behind.
  const path = join(dataDir, "rooms", `${code}.json`);
  const saved = JSON.parse(await readFile(path, "utf8"));
  saved.match = {
    id: "match",
    gameId: "skipping-stones",
    stateVersion: 0,
    players: [],
    playing: [],
    state: null,
    isFinished: false,
  };
  await writeFile(path, JSON.stringify(saved));

  server = await restart();
  await createRoom();
  await server.close();

  const text = await readFile(join(dataDir, "daily-totals.json"), "utf8");
  const days = Object.values(dailyTotalsSchema.parse(JSON.parse(text)).days);
  const sum = (key: "roomsCreated" | "matchesAbandoned") =>
    days.reduce((total, games) => total + (games["skipping-stones"]?.[key] ?? 0), 0);
  expect(sum("roomsCreated")).toBe(2);
  expect(sum("matchesAbandoned")).toBe(1);
  server = await restart();
});
