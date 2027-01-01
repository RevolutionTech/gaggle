/**
 * Asks Fly's Prometheus about the last day, and fails if a limit was passed.
 *
 *   FLY_METRICS_TOKEN=... pnpm check-metrics
 *
 * The daily-alerts workflow runs it without installing anything, so it may import only Node's
 * own modules and files that do the same.
 */
import { setTimeout as sleep } from "node:timers/promises";
import { METRIC_CHECKS, type MetricCheck } from "./metricChecks.ts";

const BASE_URL = process.env.METRICS_URL || "https://api.fly.io/prometheus/personal";
const TRIES = 3;
const TRY_TIMEOUT_MS = 30_000;
const RETRY_PAUSE_MS = Number(process.env.METRICS_RETRY_PAUSE_MS || 5000);

class TokenRefused extends Error {}

/** Why there is no answer, in words that are safe to print. */
class QueryFailed extends Error {}

/** The value that the query found, or `undefined` if it found none. */
async function ask(query: string, token: string): Promise<number | undefined> {
  for (let attempt = 1; ; attempt++) {
    let failure: string;
    try {
      const response = await fetch(`${BASE_URL}/api/v1/query`, {
        method: "POST",
        headers: { Authorization: token },
        body: new URLSearchParams({ query }),
        signal: AbortSignal.timeout(TRY_TIMEOUT_MS),
      });
      if (response.status === 401 || response.status === 403) throw new TokenRefused();
      if (response.ok) {
        const body = (await response.json()) as {
          data: { result: { value: [time: number, value: string] }[] };
        };
        const sample = body.data.result[0];
        return sample && Number(sample.value[1]);
      }
      failure = `HTTP ${response.status}`;
      if (response.status !== 429 && response.status < 500) throw new QueryFailed(failure);
    } catch (error) {
      if (error instanceof TokenRefused || error instanceof QueryFailed) throw error;
      // Not the message: for a header that is not valid, it quotes the token.
      failure = error instanceof Error ? error.name : "unknown error";
    }
    if (attempt === TRIES) throw new QueryFailed(failure);
    await sleep(RETRY_PAUSE_MS);
  }
}

/** What is wrong, or `undefined` if nothing is. */
async function findProblem(check: MetricCheck, token: string): Promise<string | undefined> {
  const { query, limit, unit } = check;
  let found: number | undefined;
  try {
    found = await ask(query, token);
  } catch (error) {
    if (!(error instanceof QueryFailed)) throw error;
    return `the query failed (${error.message})`;
  }
  // Silence must not look like health.
  if (found === undefined || !Number.isFinite(found)) return "no data";
  const value = found / (unit?.size ?? 1);
  if (limit === undefined || value <= limit) return undefined;
  const suffix = unit ? ` ${unit.name}` : "";
  // Prometheus's increases can be fractions. Rounding up never shows 0, or the limit itself.
  return `${Math.ceil(value)}${suffix}, above the limit of ${limit}${suffix}`;
}

async function main(): Promise<void> {
  const token = process.env.FLY_METRICS_TOKEN?.trim();
  if (!token) {
    console.error("Set FLY_METRICS_TOKEN. See docs/deploying.md.");
    process.exitCode = 1;
    return;
  }
  const results = await Promise.all(
    METRIC_CHECKS.map(async (check) => ({
      name: check.name,
      problem: await findProblem(check, token),
    })),
  );
  // The repository is public, and so are its job logs. Show a value only when it is a problem.
  for (const { name, problem } of results) {
    if (problem === undefined) console.log(`ok: ${name}`);
    else if (process.env.GITHUB_ACTIONS === "true") {
      console.log(`::error title=${name}::${name}: ${problem}`);
    } else console.log(`PROBLEM: ${name}: ${problem}`);
  }
  if (results.some(({ problem }) => problem !== undefined)) process.exitCode = 1;
}

try {
  await main();
} catch (error) {
  if (!(error instanceof TokenRefused)) throw error;
  console.error(
    "Fly refused the token. It may have expired. See Alerts in docs/deploying.md to make a new one.",
  );
  process.exit(1);
}
