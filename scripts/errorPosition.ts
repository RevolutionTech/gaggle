/**
 * Says which source line a position in a `browser-error` log line means.
 *
 *   pnpm error-position <release> <position>...     with the maps that CI kept for that commit
 *   pnpm error-position --maps <folder> <position>...     with maps on this computer
 */
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { SourceMap } from "node:module";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";
import { scriptPositionSchema } from "../packages/protocol/src/clientErrors.ts";

const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));
/** Where the build writes scripts. A map names its sources relative to this. */
const BUILT_WEB_APP = "apps/web/dist";
const USAGE = `Usage: pnpm error-position <release> <position>...
       pnpm error-position --maps <folder> <position>...
A position looks like /assets/index-abc123.js:1:2345`;

/** An error to show without its stack. */
class Failure extends Error {}

const run = promisify(execFile);
const errorCode = (error: unknown) =>
  error instanceof Error && "code" in error ? error.code : undefined;

function readArguments() {
  try {
    return parseArgs({ options: { maps: { type: "string" } }, allowPositionals: true });
  } catch {
    throw new Failure(USAGE);
  }
}

/** The full name of the commit, as the artifact is named. */
async function fullCommit(release: string): Promise<string> {
  if (/^[0-9a-f]{40}$/.test(release)) return release;
  if (/^[0-9a-f]{4,39}$/.test(release)) {
    const args = ["rev-parse", "--verify", "--quiet", `${release}^{commit}`];
    const found = await run("git", args, { cwd: REPO_ROOT }).catch(() => null);
    if (found) return found.stdout.trim();
  }
  throw new Failure(`${release} is not a commit that git knows.\n${USAGE}`);
}

async function download(commit: string, folder: string): Promise<void> {
  const args = ["run", "download", "--name", `source-maps-${commit}`, "--dir", folder];
  try {
    await run("gh", args, { cwd: REPO_ROOT });
  } catch (error) {
    if (errorCode(error) === "ENOENT") {
      throw new Failure("gh is not installed. See https://cli.github.com");
    }
    const { stderr = "" } = error as { stderr?: string };
    throw new Failure(
      [
        `Could not download the source maps: ${stderr.trim()}`,
        "CI keeps them for 90 days, for commits pushed to main. To make them again:",
        `  git switch --detach ${commit}`,
        "  pnpm install && pnpm build",
        "  git switch -",
        "  pnpm error-position --maps apps/web/sourcemaps <position>...",
      ].join("\n"),
    );
  }
}

async function describe(position: string, maps: string): Promise<string> {
  const [script = "", line, column] = position.split(":");
  const text = await readFile(join(maps, `${script}.map`), "utf8").catch(() => undefined);
  if (text === undefined) return `${position} → no map for this script. Is it the right release?`;

  // Positions count from one, and source maps from zero.
  const generatedLine = Number(line) - 1;
  const entry = new SourceMap(JSON.parse(text)).findEntry(generatedLine, Number(column) - 1);
  if (!("originalSource" in entry) || entry.generatedLine !== generatedLine) {
    return `${position} → not in the map`;
  }
  const file = posix.join(BUILT_WEB_APP, posix.dirname(script), entry.originalSource);
  // Node gives the name, though its types leave it out.
  const name = "name" in entry && entry.name ? ` (${String(entry.name)})` : "";
  return `${position} → ${file}:${entry.originalLine + 1}:${entry.originalColumn + 1}${name}`;
}

async function main(): Promise<void> {
  const { values, positionals } = readArguments();
  const [release, positions] =
    values.maps === undefined ? [positionals[0], positionals.slice(1)] : [undefined, positionals];
  if (positions.length === 0) throw new Failure(USAGE);
  const invalid = positions.find((position) => !scriptPositionSchema.safeParse(position).success);
  if (invalid !== undefined) throw new Failure(`${invalid} is not a position.\n${USAGE}`);

  let downloaded: string | undefined;
  try {
    let maps = values.maps;
    if (maps === undefined) {
      const commit = await fullCommit(release ?? "");
      downloaded = await mkdtemp(join(tmpdir(), "gaggle-source-maps-"));
      await download(commit, downloaded);
      maps = downloaded;
    }
    for (const position of positions) console.log(await describe(position, maps));
  } finally {
    if (downloaded !== undefined) await rm(downloaded, { recursive: true, force: true });
  }
}

try {
  await main();
} catch (error) {
  if (!(error instanceof Failure)) throw error;
  console.error(error.message);
  process.exitCode = 1;
}
