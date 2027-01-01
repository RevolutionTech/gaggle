/**
 * Prints the daily totals of the production server.
 *
 *   pnpm stats                 print them
 *   pnpm stats --save <file>   also keep a copy, without replacing an existing file
 */
import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify, stripVTControlCharacters } from "node:util";
import { type DailyTotalsFile, dailyTotalsSchema } from "../apps/server/src/dailyTotals.ts";
import { formatStatsReport } from "../apps/server/src/statsReport.ts";

/** Where fly.toml is, which is how `fly` knows which app to ask. */
const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));
/** The file grows every day, and would pass Node's default of 1 MiB within a few years. */
const MAX_FILE_BYTES = 100 * 1024 * 1024;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const errorCode = (error: unknown) =>
  error instanceof Error && "code" in error ? error.code : undefined;

async function download(): Promise<string> {
  try {
    const { stdout } = await promisify(execFile)(
      "fly",
      ["ssh", "console", "-q", "-C", "cat /data/daily-totals.json"],
      { cwd: REPO_ROOT, maxBuffer: MAX_FILE_BYTES },
    );
    // fly can add terminal control sequences around what the server sent.
    return stripVTControlCharacters(stdout).trim();
  } catch (error) {
    if (errorCode(error) === "ENOENT") {
      fail("fly is not installed. See https://fly.io/docs/flyctl/install/");
    }
    const { stdout = "", stderr = "" } = error as { stdout?: string; stderr?: string };
    if (/daily-totals\.json.*No such file/.test(`${stdout}\n${stderr}`)) {
      fail("There are no totals on the server yet.");
    }
    fail(`fly failed:\n${stderr.trim() || stdout.trim()}`);
  }
}

function parse(text: string): DailyTotalsFile {
  try {
    return dailyTotalsSchema.parse(JSON.parse(text));
  } catch {
    fail("What the server sent is not a valid totals file.");
  }
}

function readSavePath(): string | undefined {
  try {
    return parseArgs({ options: { save: { type: "string" } } }).values.save;
  } catch {
    fail("Usage: pnpm stats [--save <file>]");
  }
}

const savePath = readSavePath();
const text = await download();
const totals = parse(text);
if (savePath !== undefined) {
  try {
    await writeFile(savePath, `${text}\n`, { flag: "wx" });
  } catch (error) {
    fail(
      errorCode(error) === "EEXIST"
        ? `${savePath} already exists, so it was not replaced.`
        : `Could not write ${savePath} (${errorCode(error)}).`,
    );
  }
}
console.log(formatStatsReport(totals));
