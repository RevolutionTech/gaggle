import { type ClientMessage, PROTOCOL_VERSION, type ServerMessage } from "@gaggle/protocol";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  Connection,
  type ConnectionStatus,
  PING_INTERVAL_MS,
  REPLY_TIMEOUT_MS,
} from "./connection.ts";

class FakeSocket {
  sent: ClientMessage[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;

  send(raw: string) {
    this.sent.push(JSON.parse(raw));
  }
  close() {
    this.closed = true;
  }
  receive(message: ServerMessage) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
  accept() {
    this.onopen?.();
    this.receive({ type: "welcome" });
  }
}

let sockets: FakeSocket[];
let statuses: ConnectionStatus[];
let connection: Connection;
const onOutdated = vi.fn();
const onMessage = vi.fn();

const latest = () => {
  const socket = sockets.at(-1);
  if (!socket) throw new Error("No socket was opened");
  return socket;
};

beforeEach(() => {
  vi.useFakeTimers();
  onOutdated.mockClear();
  onMessage.mockClear();
  sockets = [];
  statuses = [];
  connection = new Connection({
    createSocket: () => {
      const socket = new FakeSocket();
      sockets.push(socket);
      return socket as unknown as WebSocket;
    },
    onStatus: (status) => statuses.push(status),
    onMessage,
    onOutdated,
  });
  connection.start();
});

afterEach(() => {
  connection.stop();
  vi.useRealTimers();
});

test("says hello and becomes connected", () => {
  latest().accept();
  expect(latest().sent).toEqual([{ type: "hello", protocolVersion: PROTOCOL_VERSION }]);
  expect(statuses).toEqual(["connected"]);
});

test("reconnects after the socket closes", () => {
  latest().accept();
  latest().onclose?.();
  vi.advanceTimersByTime(500);
  expect(sockets).toHaveLength(2);
  latest().accept();
  expect(statuses).toEqual(["connected", "reconnecting", "connected"]);
});

test("replaces a socket that stops answering pings", () => {
  latest().accept();
  vi.advanceTimersByTime(PING_INTERVAL_MS);
  expect(latest().sent.at(-1)).toEqual({ type: "ping", id: 1 });
  vi.advanceTimersByTime(REPLY_TIMEOUT_MS);
  expect(sockets[0]?.closed).toBe(true);
  expect(statuses.at(-1)).toBe("reconnecting");
});

test("keeps a socket that answers pings", () => {
  latest().accept();
  for (let id = 1; id <= 5; id++) {
    vi.advanceTimersByTime(PING_INTERVAL_MS);
    latest().receive({ type: "pong", id });
  }
  expect(sockets).toHaveLength(1);
  expect(statuses).toEqual(["connected"]);
});

test("gives up on a socket that never opens", () => {
  vi.advanceTimersByTime(REPLY_TIMEOUT_MS + 500);
  expect(sockets).toHaveLength(2);
  expect(sockets[0]?.closed).toBe(true);
});

test("checks the socket at once when the phone wakes", () => {
  latest().accept();
  connection.checkNow();
  expect(latest().sent.at(-1)).toEqual({ type: "ping", id: 1 });
});

test("skips the retry wait when the phone wakes", () => {
  latest().accept();
  latest().onclose?.();
  connection.checkNow();
  expect(sockets).toHaveLength(2);
  vi.advanceTimersByTime(1_000);
  expect(sockets).toHaveLength(2);
});

test("stops reconnecting once outdated", () => {
  latest().onopen?.();
  latest().receive({ type: "reload" });
  connection.checkNow();
  vi.advanceTimersByTime(60_000);
  expect(sockets).toHaveLength(1);
  expect(statuses).toEqual(["outdated"]);
  expect(onOutdated).toHaveBeenCalledOnce();
});

test("passes on room messages, and sends only while connected", () => {
  connection.send({ type: "leave" });
  latest().accept();
  latest().receive({ type: "noRoom" });
  expect(onMessage.mock.calls).toEqual([[{ type: "noRoom" }]]);
  connection.send({ type: "leave" });
  expect(latest().sent.map((m) => m.type)).toEqual(["hello", "leave"]);
});
