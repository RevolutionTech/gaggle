/**
 * Fills a server with rooms of 12 people, two of whom play Tic-Tac-Toe while the rest
 * watch, and reports how long moves take to reach everyone.
 *
 *   FLY_APP_NAME=load-test pnpm start          (in one terminal)
 *   node apps/server/src/loadTest.ts [rooms]   (in another)
 *
 * The server needs FLY_APP_NAME so that it believes the made-up addresses sent here.
 * Never point this at production: it would lock out real players.
 */
import { randomBytes } from "node:crypto";
import {
  type ClientMessage,
  PROTOCOL_VERSION,
  parseServerMessage,
  ROOMS_PATH,
  type RoomView,
  SOCKET_PATH,
} from "@gaggle/protocol";
import { WebSocket } from "ws";

const ROOMS = Number(process.argv[2] ?? 80);
const HOST = process.env.TARGET ?? "localhost:8080";
const PLAYERS = 12;
const MOVE_EVERY_MS = 1_000;
const DURATION_MS = 30_000;

interface Phone {
  socket: WebSocket;
  view: RoomView | null;
  onView(view: RoomView): void;
}

const delays: number[] = [];
let dropped = 0;
let finished = false;

function send(phone: Phone, message: ClientMessage) {
  phone.socket.send(JSON.stringify(message));
}

function connect(code: string, name: string, address: string): Promise<Phone> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`ws://${HOST}${SOCKET_PATH}`, {
      headers: { "fly-client-ip": address },
    });
    const phone: Phone = { socket, view: null, onView: () => {} };
    socket.on("error", reject);
    socket.on("close", () => {
      if (!finished) dropped++;
    });
    socket.on("open", () => {
      send(phone, { type: "hello", protocolVersion: PROTOCOL_VERSION });
      send(phone, { type: "enter", code, token: randomBytes(16).toString("hex") });
      send(phone, { type: "join", name });
    });
    socket.on("message", (data) => {
      const message = parseServerMessage(data.toString());
      if (message?.type !== "room") return;
      phone.view = message.view;
      phone.onView(message.view);
      if (message.view.you) resolve(phone);
    });
  });
}

/** Resolves once every phone in the room has a view that passes the check. */
function everyoneSees(phones: Phone[], check: (view: RoomView) => boolean): Promise<void> {
  return new Promise((resolve) => {
    const waiting = new Set(phones);
    for (const phone of phones) {
      const look = (view: RoomView | null) => {
        if (!view || !check(view)) return;
        waiting.delete(phone);
        if (waiting.size === 0) resolve();
      };
      phone.onView = look;
      look(phone.view);
    }
  });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function openRoom(index: number): Promise<Phone[]> {
  const address = `10.0.${index >> 8}.${index & 255}`;
  const response = await fetch(`http://${HOST}${ROOMS_PATH}`, {
    method: "POST",
    headers: { "fly-client-ip": address },
  });
  if (!response.ok) throw new Error(`Creating a room failed: ${response.status}`);
  const { code } = (await response.json()) as { code: string };
  const phones: Phone[] = [];
  for (let i = 0; i < PLAYERS; i++) phones.push(await connect(code, `Player ${i}`, address));
  return phones;
}

async function play(phones: Phone[], until: number) {
  const [host, guest] = phones as [Phone, Phone];
  await sleep(Math.random() * MOVE_EVERY_MS);
  while (Date.now() < until) {
    const previous = host.view?.match?.id;
    const playerIds = [host, guest].flatMap((p) => p.view?.you ?? []);
    const started = everyoneSees(phones, (v) => v.match !== null && v.match.id !== previous);
    send(host, { type: "startGame", gameId: "tic-tac-toe", playerIds });
    await started;
    for (let move = 0; host.view?.match && !host.view.match.isOver; move++) {
      const { id: matchId, phaseKey, view } = host.view.match;
      const { marks, board } = view as { marks: Record<string, string>; board: unknown[] };
      const mover = marks[move % 2 === 0 ? "X" : "O"] === host.view.you ? host : guest;
      const cell = board.indexOf(null);
      const sentAt = performance.now();
      const seen = everyoneSees(phones, (v) => v.match?.phaseKey !== phaseKey);
      send(mover, { type: "act", matchId, phaseKey, action: { cell } });
      await seen;
      delays.push(performance.now() - sentAt);
      await sleep(MOVE_EVERY_MS);
    }
  }
}

const joinStarted = Date.now();
const rooms: Phone[][] = [];
for (let i = 0; i < ROOMS; i += 10) {
  const batch = Array.from({ length: Math.min(10, ROOMS - i) }, (_, j) => openRoom(i + j));
  rooms.push(...(await Promise.all(batch)));
}
console.log(`${ROOMS * PLAYERS} people joined ${ROOMS} rooms in ${Date.now() - joinStarted} ms`);

const until = Date.now() + DURATION_MS;
await Promise.race([
  Promise.all(rooms.map((phones) => play(phones, until))),
  sleep(DURATION_MS + 15_000).then(() => console.log("Some rooms stalled")),
]);
finished = true;

delays.sort((a, b) => a - b);
const percentile = (p: number) => delays[Math.floor((delays.length - 1) * p)]?.toFixed(0);
console.log(
  `${delays.length} moves reached all ${PLAYERS} phones. Median ${percentile(0.5)} ms, ` +
    `95% ${percentile(0.95)} ms, slowest ${percentile(1)} ms. Dropped connections: ${dropped}`,
);
process.exit(dropped > 0 ? 1 : 0);
