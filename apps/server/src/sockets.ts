import type { IncomingMessage, Server } from "node:http";
import {
  MAX_CLIENT_MESSAGE_BYTES,
  PROTOCOL_VERSION,
  parseClientMessage,
  type ServerMessage,
  SOCKET_PATH,
} from "@gaggle/protocol";
import { type WebSocket, WebSocketServer } from "ws";
import type { Peer, Room } from "./room.ts";
import type { RoomRegistry } from "./rooms.ts";

const HELLO_TIMEOUT_MS = 10_000;
const HEARTBEAT_MS = 15_000;
const SHUTDOWN_GRACE_MS = 2_000;

export interface Sockets {
  close(): Promise<void>;
}

export function attachSockets(http: Server, rooms: RoomRegistry): Sockets {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_CLIENT_MESSAGE_BYTES,
    perMessageDeflate: false,
  });

  http.on("upgrade", (request, socket, head) => {
    socket.on("error", () => socket.destroy());
    if (request.url?.split("?")[0] !== SOCKET_PATH) {
      socket.end("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
      return;
    }
    if (!isSameOrigin(request)) {
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => wss.emit("connection", ws, request));
  });

  wss.on("connection", (ws) => handleConnection(ws, rooms));

  // Phones often vanish without closing the socket, so drop any that stop answering.
  const alive = new WeakSet<WebSocket>();
  wss.on("connection", (ws) => {
    alive.add(ws);
    ws.on("pong", () => alive.add(ws));
  });
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.delete(ws)) ws.terminate();
      else ws.ping();
    }
  }, HEARTBEAT_MS);

  return {
    async close() {
      clearInterval(heartbeat);
      const closed = new Promise<void>((resolve) => wss.close(() => resolve()));
      for (const ws of wss.clients) ws.close(1012, "Server restarting");
      const force = setTimeout(() => {
        for (const ws of wss.clients) ws.terminate();
      }, SHUTDOWN_GRACE_MS);
      await closed;
      clearTimeout(force);
    },
  };
}

function handleConnection(ws: WebSocket, rooms: RoomRegistry): void {
  const peer: Peer = { send: (message) => send(ws, message) };
  let ready = false;
  let room: Room | null = null;
  const helloTimer = setTimeout(() => ws.close(1008, "Expected hello"), HELLO_TIMEOUT_MS);

  // ws closes the socket itself after an error, such as an oversized message.
  ws.on("error", () => {});
  ws.on("close", () => {
    clearTimeout(helloTimer);
    if (room) rooms.exit(room, peer);
  });

  ws.on("message", (data, isBinary) => {
    // Messages already in flight still arrive after we start closing.
    if (ws.readyState !== ws.OPEN) return;

    const message = isBinary ? null : parseClientMessage(data.toString());
    if (!message) {
      ws.close(1008, "Invalid message");
      return;
    }

    if (message.type === "hello") {
      clearTimeout(helloTimer);
      if (message.protocolVersion !== PROTOCOL_VERSION) {
        send(ws, { type: "reload" });
        ws.close(1000, "Outdated client");
        return;
      }
      ready = true;
      send(ws, { type: "welcome" });
      return;
    }

    if (!ready) {
      ws.close(1008, "Expected hello");
      return;
    }

    if (message.type === "ping") {
      send(ws, { type: "pong", id: message.id });
      return;
    }

    if (message.type === "enter") {
      if (room) rooms.exit(room, peer);
      room = rooms.enter(message.code, peer, message.token);
      if (!room) send(ws, { type: "noRoom" });
      return;
    }

    // Without a room there is nothing to act on, for example just after it expired.
    room?.handle(peer, message);
  });
}

function send(ws: WebSocket, message: ServerMessage): void {
  ws.send(JSON.stringify(message));
}

/** Browsers always send Origin, so this stops other sites opening sockets for our visitors. */
function isSameOrigin(request: IncomingMessage): boolean {
  const { origin, host } = request.headers;
  if (!origin) return true;
  return URL.canParse(origin) && new URL(origin).host === host;
}
