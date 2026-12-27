import {
  type ClientMessage,
  PROTOCOL_VERSION,
  parseServerMessage,
  type ServerMessage,
} from "@gaggle/protocol";

export type ConnectionStatus = "connecting" | "connected" | "reconnecting" | "outdated";

export interface ConnectionOptions {
  createSocket(): WebSocket;
  onStatus(status: ConnectionStatus): void;
  /** Receives everything except the messages this class handles itself. */
  onMessage(message: ServerMessage): void;
  /** The server speaks a newer protocol than this page. */
  onOutdated(): void;
}

export const PING_INTERVAL_MS = 20_000;
/** How long to wait for a welcome or a pong before giving up on a socket. */
export const REPLY_TIMEOUT_MS = 5_000;
const MAX_RETRY_MS = 10_000;

/** Keeps one socket to the server alive, replacing it whenever it dies. */
export class Connection {
  readonly #options: ConnectionOptions;
  #socket: WebSocket | null = null;
  #status: ConnectionStatus = "connecting";
  #attempt = 0;
  #pingId = 0;
  #retryTimer: ReturnType<typeof setTimeout> | undefined;
  #pingTimer: ReturnType<typeof setTimeout> | undefined;
  #replyTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(options: ConnectionOptions) {
    this.#options = options;
  }

  start(): void {
    this.#open();
  }

  stop(): void {
    this.#drop();
  }

  /** Call when the page wakes up: verifies the socket now, or skips the retry wait. */
  checkNow(): void {
    if (this.#status === "outdated") return;
    if (!this.#socket) this.#open();
    else if (this.#status === "connected") this.#ping();
  }

  /** Dropped unless connected: the server's next view shows the player where they stand. */
  send(message: ClientMessage): void {
    if (this.#status === "connected") this.#send(message);
  }

  #open(): void {
    this.#drop();
    const socket = this.#options.createSocket();
    this.#socket = socket;
    this.#expectReply();

    socket.onopen = () => this.#send({ type: "hello", protocolVersion: PROTOCOL_VERSION });
    socket.onclose = () => this.#retry();
    socket.onmessage = (event) => this.#receive(event.data);
  }

  #receive(data: unknown): void {
    const message = typeof data === "string" ? parseServerMessage(data) : null;
    switch (message?.type) {
      case "welcome":
        this.#attempt = 0;
        this.#replyReceived();
        this.#setStatus("connected");
        break;
      case "pong":
        // An older pong says nothing about whether the socket is alive now.
        if (message.id === this.#pingId) this.#replyReceived();
        break;
      case "reload":
        this.#drop();
        this.#setStatus("outdated");
        this.#options.onOutdated();
        break;
      case undefined:
        break;
      default:
        if (message) this.#options.onMessage(message);
    }
  }

  #ping(): void {
    this.#pingId++;
    this.#send({ type: "ping", id: this.#pingId });
    this.#expectReply();
  }

  #expectReply(): void {
    clearTimeout(this.#pingTimer);
    clearTimeout(this.#replyTimer);
    this.#replyTimer = setTimeout(() => this.#retry(), REPLY_TIMEOUT_MS);
  }

  #replyReceived(): void {
    clearTimeout(this.#replyTimer);
    clearTimeout(this.#pingTimer);
    this.#pingTimer = setTimeout(() => this.#ping(), PING_INTERVAL_MS);
  }

  #retry(): void {
    this.#drop();
    this.#setStatus(this.#status === "connecting" ? "connecting" : "reconnecting");
    // Jitter stops every phone reconnecting at the same instant after a deploy.
    const ceiling = Math.min(MAX_RETRY_MS, 500 * 2 ** this.#attempt);
    this.#attempt++;
    this.#retryTimer = setTimeout(() => this.#open(), ceiling * (0.5 + Math.random() / 2));
  }

  #drop(): void {
    clearTimeout(this.#retryTimer);
    clearTimeout(this.#pingTimer);
    clearTimeout(this.#replyTimer);
    const socket = this.#socket;
    this.#socket = null;
    if (!socket) return;
    // A dead socket can take minutes to report its close, so stop listening first.
    socket.onopen = null;
    socket.onclose = null;
    socket.onmessage = null;
    socket.close();
  }

  #send(message: ClientMessage): void {
    this.#socket?.send(JSON.stringify(message));
  }

  #setStatus(status: ConnectionStatus): void {
    if (status === this.#status) return;
    this.#status = status;
    this.#options.onStatus(status);
  }
}
