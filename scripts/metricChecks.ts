/** What `checkMetrics.ts` asks Fly's Prometheus each day, and when the answer is a problem. */

export interface MetricCheck {
  name: string;
  query: string;
  /** A value above this is a problem. Without it, only a missing value is. */
  limit?: number;
  /** For a value to show in a larger unit. `limit` is in this unit too. */
  unit?: { name: string; size: number };
}

const APP = 'app="gaggle"';
// A day, and some slack, because GitHub can start a scheduled job late.
const WINDOW = "26h";

const errorIncrease = (matcher: string) =>
  `sum(increase(gaggle_errors_total{${APP},${matcher}}[${WINDOW}]))`;

export const METRIC_CHECKS: readonly MetricCheck[] = [
  {
    name: "Saves that failed",
    query: errorIncrease('event=~"room-save-failed|totals-save-failed"'),
    limit: 0,
  },
  {
    name: "Server errors",
    query: errorIncrease('event=~"message-failed|request-failed|game-failed"'),
    limit: 5,
  },
  { name: "Browser errors", query: errorIncrease('event="browser-error"'), limit: 10 },
  {
    name: "Memory that stayed high for 10 minutes",
    query: `max_over_time(min_over_time(max(process_resident_memory_bytes{${APP}})[10m:1m])[${WINDOW}:1m])`,
    limit: 200,
    unit: { name: "MiB", size: 1024 * 1024 },
  },
  {
    // Fly's soft limit is 800.
    name: "Most open connections",
    query: `max_over_time(sum(gaggle_sockets_open{${APP}})[${WINDOW}:1m])`,
    limit: 700,
  },
  {
    // Each deploy is a restart too, so a busy day of work must stay under the limit.
    name: "Restarts",
    query: `sum(changes(process_start_time_seconds{${APP}}[${WINDOW}]))`,
    limit: 15,
  },
  {
    // With no players the server still reports zeros, so nothing at all means it is not reporting.
    name: "Server is reporting",
    query: `sum(present_over_time(gaggle_sockets_open{${APP}}[15m]))`,
  },
];
