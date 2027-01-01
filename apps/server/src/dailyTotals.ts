/**
 * Anonymous totals for each day and game, kept for ever in DATA_DIR/daily-totals.json.
 * Count matches, never people. Nothing here may describe one player, room or match: no codes,
 * IDs, names, addresses or times of day.
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { logError } from "./log.ts";

/** The most counting that a crash can lose. A normal restart loses none. */
export const TOTALS_SAVE_INTERVAL_MS = 60_000;

const countSchema = z.number().int().nonnegative();

const gameTotalsSchema = z.strictObject({
  roomsCreated: countSchema,
  matchesStarted: countSchema,
  matchesFinished: countSchema,
  matchesAbandoned: countSchema,
  /** How many people started each match, added up. */
  players: countSchema,
  /**
   * Finished matches only. An abandoned match may have sat idle until its room expired, so its
   * length says nothing about play.
   */
  finishedMatchSeconds: countSchema,
});
export type GameTotals = z.infer<typeof gameTotalsSchema>;

/**
 * This history cannot be rebuilt. A change here must still read every older file, so a changed
 * shape needs a migration.
 */
export const dailyTotalsSchema = z.strictObject({
  version: z.literal(1),
  /** Keyed by UTC date, then by game ID. A withdrawn game keeps its history. */
  days: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.record(z.string(), gameTotalsSchema)),
});
export type DailyTotalsFile = z.infer<typeof dailyTotalsSchema>;

export interface TotalsRecorder {
  roomCreated(gameId: string): void;
  matchStarted(gameId: string, playerCount: number): void;
  /** A null duration means that the start time is unknown. */
  matchFinished(gameId: string, durationMs: number | null): void;
  /** A match that started, but that the game's rules never ended. */
  matchAbandoned(gameId: string): void;
}

export const recordNothing: TotalsRecorder = {
  roomCreated: () => {},
  matchStarted: () => {},
  matchFinished: () => {},
  matchAbandoned: () => {},
};

export class DailyTotals implements TotalsRecorder {
  /** Null if the totals must not be written. */
  readonly #path: string | null;
  readonly #days: DailyTotalsFile["days"];
  #hasUnsavedCounts = false;
  #saveTimer: NodeJS.Timeout | undefined;
  #saving: Promise<void> = Promise.resolve();

  private constructor(path: string | null, days: DailyTotalsFile["days"]) {
    this.#path = path;
    this.#days = days;
  }

  /**
   * Never fails because of what is in the file. A file that cannot be read is moved aside, so
   * that its history is not overwritten. Without a directory, the totals are never written.
   */
  static async load(dataDir?: string): Promise<DailyTotals> {
    if (!dataDir) return new DailyTotals(null, {});
    await mkdir(dataDir, { recursive: true });
    const path = join(dataDir, "daily-totals.json");
    try {
      const { days } = dailyTotalsSchema.parse(JSON.parse(await readFile(path, "utf8")));
      return new DailyTotals(path, days);
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") {
        return new DailyTotals(path, {});
      }
      logError("totals-unreadable", error);
      try {
        await rename(path, join(dataDir, `daily-totals.damaged-${Date.now()}.json`));
      } catch (renameError) {
        logError("totals-unreadable", renameError);
        return new DailyTotals(null, {});
      }
      return new DailyTotals(path, {});
    }
  }

  roomCreated(gameId: string): void {
    this.#today(gameId).roomsCreated++;
  }

  matchStarted(gameId: string, playerCount: number): void {
    const totals = this.#today(gameId);
    totals.matchesStarted++;
    totals.players += playerCount;
  }

  matchFinished(gameId: string, durationMs: number | null): void {
    const totals = this.#today(gameId);
    totals.matchesFinished++;
    // The server's clock can move backwards.
    totals.finishedMatchSeconds += Math.round(Math.max(0, durationMs ?? 0) / 1000);
  }

  matchAbandoned(gameId: string): void {
    this.#today(gameId).matchesAbandoned++;
  }

  /** Writes the totals if they have changed. Never rejects. */
  save(): Promise<void> {
    clearTimeout(this.#saveTimer);
    this.#saveTimer = undefined;
    // One pass at a time, because passes share a temporary file.
    this.#saving = this.#saving.then(() => this.#saveNow());
    return this.#saving;
  }

  async #saveNow(): Promise<void> {
    const path = this.#path;
    if (!path || !this.#hasUnsavedCounts) return;
    // Before the write, so that anything counted while it runs is saved next time.
    this.#hasUnsavedCounts = false;
    const file: DailyTotalsFile = { version: 1, days: this.#days };
    try {
      // Flushed, because unlike a room this history can never be rebuilt.
      await writeFile(`${path}.tmp`, JSON.stringify(file), { mode: 0o600, flush: true });
      await rename(`${path}.tmp`, path);
    } catch (error) {
      logError("totals-save-failed", error);
      this.#changed();
    }
  }

  /** The counts to add to for what happens now. */
  #today(gameId: string): GameTotals {
    const day = new Date().toISOString().slice(0, "YYYY-MM-DD".length);
    this.#days[day] ??= {};
    const games = this.#days[day];
    games[gameId] ??= {
      roomsCreated: 0,
      matchesStarted: 0,
      matchesFinished: 0,
      matchesAbandoned: 0,
      players: 0,
      finishedMatchSeconds: 0,
    };
    this.#changed();
    return games[gameId];
  }

  #changed(): void {
    if (!this.#path) return;
    this.#hasUnsavedCounts = true;
    this.#saveTimer ??= setTimeout(() => this.save(), TOTALS_SAVE_INTERVAL_MS).unref();
  }
}
