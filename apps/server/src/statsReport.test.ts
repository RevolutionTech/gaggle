import { expect, test } from "vitest";
import { formatStatsReport } from "./statsReport.ts";

const totals = (
  roomsCreated: number,
  matchesStarted: number,
  matchesFinished: number,
  matchesAbandoned: number,
  players: number,
  finishedMatchSeconds: number,
) => ({
  roomsCreated,
  matchesStarted,
  matchesFinished,
  matchesAbandoned,
  players,
  finishedMatchSeconds,
});

test("totals each game over all days, then each day over all games", () => {
  const report = formatStatsReport({
    version: 1,
    days: {
      "2027-01-02": { surfwords: totals(1, 2, 1, 1, 9, 600) },
      "2027-01-01": {
        surfwords: totals(2, 1, 1, 0, 3, 120),
        "tie-ara": totals(1, 0, 0, 0, 0, 0),
      },
    },
  });
  expect(report).toBe(
    [
      "All time, by game",
      "",
      "Game       Rooms  Started  Finished  Abandoned  Players/match  Minutes/finished",
      "surfwords      3        3         2          1            4.0               6.0",
      "tie-ara        1        0         0          0              -                 -",
      "Total          4        3         2          1            4.0               6.0",
      "",
      "Last 14 days with events (days are in UTC)",
      "",
      "Day         Rooms  Started  Finished  Abandoned  Players/match  Minutes/finished",
      "2027-01-01      3        1         1          0            3.0               2.0",
      "2027-01-02      1        2         1          1            4.5              10.0",
    ].join("\n"),
  );
});

test("lists only the latest 14 days that have events", () => {
  const days = Object.fromEntries(
    Array.from({ length: 16 }, (_, index) => [
      `2027-01-${String(index * 2 + 1).padStart(2, "0")}`,
      { surfwords: totals(1, 0, 0, 0, 0, 0) },
    ]),
  );
  const report = formatStatsReport({ version: 1, days });
  expect(report.match(/^2027-/gm)).toHaveLength(14);
  expect(report).not.toContain("2027-01-03");
  expect(report).toContain("2027-01-05");
  expect(report).toContain("2027-01-31");
});

test("shows dashes when there are no matches to average", () => {
  expect(formatStatsReport({ version: 1, days: {} })).toBe(
    [
      "All time, by game",
      "",
      "Game   Rooms  Started  Finished  Abandoned  Players/match  Minutes/finished",
      "Total      0        0         0          0              -                 -",
      "",
      "Last 14 days with events (days are in UTC)",
      "",
      "No events yet.",
    ].join("\n"),
  );
});
