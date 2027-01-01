import type { DailyTotalsFile, GameTotals } from "./dailyTotals.ts";

/** How many days the report lists one by one. Days with nothing to count are left out. */
const RECENT_DAYS = 14;

const HEADINGS = ["Rooms", "Started", "Finished", "Abandoned", "Players/match", "Minutes/finished"];

/** Plain text tables of all time by game, and of the latest days. */
export function formatStatsReport({ days }: DailyTotalsFile): string {
  const byGame = new Map<string, GameTotals[]>();
  for (const games of Object.values(days)) {
    for (const [gameId, totals] of Object.entries(games)) {
      byGame.set(gameId, [...(byGame.get(gameId) ?? []), totals]);
    }
  }
  const gameRows = [...byGame.keys()]
    .sort()
    .map((gameId) => [gameId, ...cells(byGame.get(gameId) ?? [])]);
  const everything = [...byGame.values()].flat();
  const dayRows = Object.keys(days)
    .sort()
    .slice(-RECENT_DAYS)
    .map((day) => [day, ...cells(Object.values(days[day] ?? {}))]);

  return [
    "All time, by game",
    "",
    ...table([["Game", ...HEADINGS], ...gameRows, ["Total", ...cells(everything)]]),
    "",
    `Last ${RECENT_DAYS} days with events (days are in UTC)`,
    "",
    ...(dayRows.length > 0 ? table([["Day", ...HEADINGS], ...dayRows]) : ["No events yet."]),
  ].join("\n");
}

/** One row of figures, in the order of the headings. */
function cells(entries: readonly GameTotals[]): string[] {
  const sum = (key: keyof GameTotals) => entries.reduce((total, entry) => total + entry[key], 0);
  const ratio = (part: number, whole: number) => (whole === 0 ? "-" : (part / whole).toFixed(1));
  return [
    String(sum("roomsCreated")),
    String(sum("matchesStarted")),
    String(sum("matchesFinished")),
    String(sum("matchesAbandoned")),
    ratio(sum("players"), sum("matchesStarted")),
    ratio(sum("finishedMatchSeconds") / 60, sum("matchesFinished")),
  ];
}

/** Pads the columns, with names to the left and figures to the right. */
function table(rows: string[][]): string[] {
  const widths = rows[0]?.map((_, column) =>
    Math.max(...rows.map((row) => row[column]?.length ?? 0)),
  );
  return rows.map((row) =>
    row
      .map((cell, column) => {
        const width = widths?.[column] ?? 0;
        return column === 0 ? cell.padEnd(width) : cell.padStart(width);
      })
      .join("  "),
  );
}
