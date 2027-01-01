/**
 * What the server counts about itself, served in Prometheus's text format on a private port.
 * Every label value comes from a fixed list. Never label by room, match or network address,
 * and never count anything that names a person.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { games } from "@gaggle/games/server";

const CONTENT_TYPE = "text/plain; version=0.0.4; charset=utf-8";
/** How often the delay of the event loop is sampled. Node includes it in what it measures. */
const DELAY_RESOLUTION_MS = 20;

class Counter<Value extends string> {
  readonly #name: string;
  readonly #help: string;
  readonly #label: string;
  readonly #counts: Map<Value, number>;

  constructor(name: string, help: string, label: string, values: readonly Value[]) {
    this.#name = name;
    this.#help = help;
    this.#label = label;
    // A series that first appears at 1 has no increase, so Prometheus would miss that event.
    this.#counts = new Map(values.map((value) => [value, 0]));
  }

  /** Ignores a value that is not in the list, so that no new series can appear. */
  increment(value: Value): void {
    const count = this.#counts.get(value);
    if (count !== undefined) this.#counts.set(value, count + 1);
  }

  render(): string[] {
    const samples = [...this.#counts].map(
      ([value, count]): Sample => [`{${this.#label}="${value}"}`, count],
    );
    return family(this.#name, "counter", this.#help, samples);
  }
}

class Histogram {
  readonly #name: string;
  readonly #help: string;
  readonly #buckets: { readonly upTo: number; count: number }[];
  #sum = 0;
  #count = 0;

  constructor(name: string, help: string, bounds: readonly number[]) {
    this.#name = name;
    this.#help = help;
    this.#buckets = bounds.map((upTo) => ({ upTo, count: 0 }));
  }

  observe(value: number): void {
    for (const bucket of this.#buckets) if (value <= bucket.upTo) bucket.count++;
    this.#sum += value;
    this.#count++;
  }

  render(): string[] {
    return family(this.#name, "histogram", this.#help, [
      ...this.#buckets.map(({ upTo, count }): Sample => [`_bucket{le="${upTo}"}`, count]),
      [`_bucket{le="+Inf"}`, this.#count],
      ["_sum", this.#sum],
      ["_count", this.#count],
    ]);
  }
}

/** What follows the family's name on the line, and the value. */
type Sample = [suffix: string, value: number];

function family(name: string, type: string, help: string, samples: Sample[]): string[] {
  return [
    `# HELP ${name} ${help}`,
    `# TYPE ${name} ${type}`,
    ...samples.map(([suffix, value]) => `${name}${suffix} ${value}`),
  ];
}

const gameIds = games.map((game) => game.meta.id);

/** Every event that `logError` can be given, apart from a crash, which ends the process. */
const ERROR_EVENTS = [
  "message-failed",
  "request-failed",
  "game-failed",
  "room-save-failed",
  "room-discarded",
  "push-refused",
  "push-failed",
  "totals-unreadable",
  "totals-save-failed",
  "browser-error",
] as const;
export type LoggedErrorEvent = (typeof ERROR_EVENTS)[number];

const CLOSE_REASONS = [
  "client-closed",
  "connection-lost",
  "no-heartbeat",
  "no-hello",
  "too-many-messages",
  "invalid-message",
  "message-too-large",
  "protocol-error",
  "outdated-client",
  "too-many-wrong-codes",
  "server-restarting",
] as const;
export type CloseReason = (typeof CLOSE_REASONS)[number];

export const errors = new Counter(
  "gaggle_errors_total",
  "Errors that were logged.",
  "event",
  ERROR_EVENTS,
);
export const pushNotifications = new Counter(
  "gaggle_push_notifications_total",
  "Turn notifications, by what the push service said.",
  "result",
  ["sent", "gone", "refused", "failed"],
);
export const connectionsRejected = new Counter(
  "gaggle_connections_rejected_total",
  "Sockets that were refused.",
  "reason",
  ["address-limit", "other-origin"],
);
export const roomsRejected = new Counter(
  "gaggle_rooms_rejected_total",
  "Rooms that were not created because of a limit.",
  "reason",
  ["address-limit", "server-full"],
);
export const socketCloses = new Counter(
  "gaggle_socket_closes_total",
  "Sockets that closed, by why.",
  "reason",
  CLOSE_REASONS,
);
export const roomsCreated = new Counter(
  "gaggle_rooms_created_total",
  "Rooms created.",
  "game",
  gameIds,
);
export const matchesStarted = new Counter(
  "gaggle_matches_started_total",
  "Matches started.",
  "game",
  gameIds,
);
export const matchesFinished = new Counter(
  "gaggle_matches_finished_total",
  "Matches that reached the end of the game.",
  "game",
  gameIds,
);
export const messageSeconds = new Histogram(
  "gaggle_message_seconds",
  "Time a room took to handle a message.",
  [0.0005, 0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1],
);

/** What is open at this moment. */
export interface Levels {
  sockets: number;
  rooms: number;
  matches: number;
}

const startedAt = Date.now() / 1000 - process.uptime();

function renderMetrics(
  { sockets, rooms, matches }: Levels,
  delay: ReturnType<typeof monitorEventLoopDelay>,
): string {
  const memory = process.memoryUsage();
  const delaySeconds = (nanoseconds: number) =>
    Math.max(0, nanoseconds / 1e6 - DELAY_RESOLUTION_MS) / 1000;
  const gauge = (name: string, help: string, value: number) =>
    family(name, "gauge", help, [["", value]]);
  const lines = [
    gauge("gaggle_sockets_open", "Open sockets.", sockets),
    gauge("gaggle_rooms_open", "Rooms in memory.", rooms),
    gauge("gaggle_matches_active", "Matches that are not over.", matches),
    gauge("process_resident_memory_bytes", "Memory the process holds.", memory.rss),
    gauge("nodejs_heap_used_bytes", "JavaScript heap in use.", memory.heapUsed),
    gauge("process_start_time_seconds", "When the process started, in Unix time.", startedAt),
    family(
      "gaggle_event_loop_delay_seconds",
      "gauge",
      "How late the event loop ran since the last scrape.",
      [
        [`{quantile="0.5"}`, delaySeconds(delay.percentile(50))],
        [`{quantile="0.99"}`, delaySeconds(delay.percentile(99))],
        [`{quantile="1"}`, delaySeconds(delay.max)],
      ],
    ),
    messageSeconds.render(),
    errors.render(),
    pushNotifications.render(),
    connectionsRejected.render(),
    roomsRejected.render(),
    socketCloses.render(),
    roomsCreated.render(),
    matchesStarted.render(),
    matchesFinished.render(),
  ].flat();
  delay.reset();
  return `${lines.join("\n")}\n`;
}

export interface MetricsServer {
  port: number;
  close(): Promise<void>;
}

/** Serves only `GET /metrics`, on its own port so that the public one cannot reach it. */
export async function serveMetrics(port: number, readLevels: () => Levels): Promise<MetricsServer> {
  const delay = monitorEventLoopDelay({ resolution: DELAY_RESOLUTION_MS });
  const server = createServer((request, response) => {
    if (request.method !== "GET" || request.url?.split("?")[0] !== "/metrics") {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "Content-Type": CONTENT_TYPE });
    response.end(renderMetrics(readLevels(), delay));
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "0.0.0.0", () => {
      server.off("error", reject);
      resolve();
    });
  });
  delay.enable();

  return {
    port: (server.address() as AddressInfo).port,
    async close() {
      delay.disable();
      const closed = new Promise<void>((resolve) => server.close(() => resolve()));
      server.closeAllConnections();
      await closed;
    },
  };
}
