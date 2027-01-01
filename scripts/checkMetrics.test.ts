import { execFile } from "node:child_process";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, expect, test } from "vitest";
import { METRIC_CHECKS } from "./metricChecks.ts";

const SCRIPT = fileURLToPath(new URL("checkMetrics.ts", import.meta.url));
const TOKEN = "FlyV1 fm2_not-a-real-token";
const MIB = 1024 * 1024;

const HEALTHY: Record<string, string> = {
  "Saves that failed": "0",
  "Server errors": "2",
  "Browser errors": "3",
  "Memory that stayed high for 10 minutes": String(61 * MIB),
  "Most open connections": "42",
  Restarts: "4",
  "Server is reporting": "1",
};

const ALL_OK = METRIC_CHECKS.map(({ name }) => `ok: ${name}\n`).join("");

/** What the fake Prometheus answers for each check. `null` means an empty result. */
let answers: Record<string, string | null>;
/** Statuses to answer with before answering properly, whichever query arrives. */
let failures: number[];
let requests: Record<"method" | "url" | "authorization", string | undefined>[];
let prometheus: Server;
let url: string;

beforeEach(async () => {
  answers = { ...HEALTHY };
  failures = [];
  requests = [];
  prometheus = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      const { method, url, headers } = request;
      requests.push({ method, url, authorization: headers.authorization });
      const status = failures.shift();
      if (status !== undefined) {
        response.writeHead(status).end();
        return;
      }
      const query = new URLSearchParams(body).get("query");
      const check = METRIC_CHECKS.find((candidate) => candidate.query === query);
      const value = answers[check?.name ?? ""];
      const result = typeof value === "string" ? [{ metric: {}, value: [0, value] }] : [];
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ status: "success", data: { resultType: "vector", result } }));
    });
  });
  await new Promise<void>((resolve) => prometheus.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${(prometheus.address() as AddressInfo).port}`;
});

afterEach(async () => {
  prometheus.closeAllConnections();
  await new Promise((resolve) => prometheus.close(resolve));
});

function run(env: Record<string, string> = {}): Promise<{ code: unknown; output: string }> {
  const options = {
    env: {
      ...process.env,
      // CI sets it, and it changes how problems are printed.
      GITHUB_ACTIONS: "",
      FLY_METRICS_TOKEN: TOKEN,
      METRICS_URL: url,
      METRICS_RETRY_PAUSE_MS: "1",
      ...env,
    },
  };
  return new Promise((resolve) => {
    execFile(process.execPath, [SCRIPT], options, (error, stdout, stderr) => {
      resolve({ code: error ? error.code : 0, output: stdout + stderr });
    });
  });
}

/** Every line says "ok", apart from the one for the named check. */
const allOkBut = (name: string, line: string) => ALL_OK.replace(`ok: ${name}\n`, `${line}\n`);

test("passes a healthy day, and prints no measured value", async () => {
  expect(await run()).toEqual({ code: 0, output: ALL_OK });
});

test("passes a day on which nobody played", async () => {
  answers = {
    "Saves that failed": "0",
    "Server errors": "0",
    "Browser errors": "0",
    "Memory that stayed high for 10 minutes": String(90 * MIB),
    "Most open connections": "0",
    Restarts: "0",
    "Server is reporting": "1",
  };
  expect(await run()).toEqual({ code: 0, output: ALL_OK });
});

test("sends the token as it is, without the space around it", async () => {
  await run({ FLY_METRICS_TOKEN: `  ${TOKEN}\n` });
  expect(requests).toHaveLength(METRIC_CHECKS.length);
  for (const request of requests) {
    expect(request).toEqual({ method: "POST", url: "/api/v1/query", authorization: TOKEN });
  }
});

test.each([
  ["Saves that failed", "0.2", "1, above the limit of 0"],
  ["Server errors", "5.1", "6, above the limit of 5"],
  ["Browser errors", "11", "11, above the limit of 10"],
  [
    "Memory that stayed high for 10 minutes",
    String(200 * MIB + 1),
    "201 MiB, above the limit of 200 MiB",
  ],
  ["Most open connections", "701", "701, above the limit of 700"],
  ["Restarts", "16", "16, above the limit of 15"],
])("reports %s above its limit, and still runs the rest", async (name, value, problem) => {
  answers[name] = value;
  expect(await run()).toEqual({ code: 1, output: allOkBut(name, `PROBLEM: ${name}: ${problem}`) });
});

test.each([
  ["Saves that failed", "0"],
  ["Server errors", "5"],
  ["Browser errors", "10"],
  ["Memory that stayed high for 10 minutes", String(200 * MIB)],
  ["Most open connections", "700"],
  ["Restarts", "15"],
])("accepts %s exactly at its limit", async (name, value) => {
  answers[name] = value;
  expect(await run()).toEqual({ code: 0, output: ALL_OK });
});

test.each(Object.keys(HEALTHY))("reports no data for %s", async (name) => {
  answers[name] = null;
  expect(await run()).toEqual({ code: 1, output: allOkBut(name, `PROBLEM: ${name}: no data`) });
});

test.each(["NaN", "+Inf"])("reports a value of %s as no data", async (value) => {
  answers.Restarts = value;
  expect(await run()).toEqual({
    code: 1,
    output: allOkBut("Restarts", "PROBLEM: Restarts: no data"),
  });
});

test("reports every problem, not only the first", async () => {
  answers["Saves that failed"] = "1";
  answers.Restarts = "17";
  const { code, output } = await run();
  expect(code).toBe(1);
  expect(output).toContain("PROBLEM: Saves that failed: 1, above the limit of 0\n");
  expect(output).toContain("PROBLEM: Restarts: 17, above the limit of 15\n");
});

test("shows problems as annotations in GitHub Actions", async () => {
  answers.Restarts = "16";
  expect(await run({ GITHUB_ACTIONS: "true" })).toEqual({
    code: 1,
    output: allOkBut("Restarts", "::error title=Restarts::Restarts: 16, above the limit of 15"),
  });
});

test.each([401, 403])("says that the token may have expired on HTTP %i", async (status) => {
  failures = METRIC_CHECKS.map(() => status);
  const { code, output } = await run();
  expect(code).toBe(1);
  expect(output).toContain("may have expired");
  expect(output).toContain("docs/deploying.md");
  expect(output).not.toContain("fm2_");
  expect(requests.length).toBeLessThanOrEqual(METRIC_CHECKS.length);
});

test.each([429, 503])("tries again after HTTP %i", async (status) => {
  failures = [status, status];
  expect(await run()).toEqual({ code: 0, output: ALL_OK });
  expect(requests).toHaveLength(METRIC_CHECKS.length + 2);
});

test("gives up on a query after three tries", async () => {
  failures = METRIC_CHECKS.flatMap(() => [503, 503, 503]);
  const { code, output } = await run();
  expect(code).toBe(1);
  expect(output).toContain("PROBLEM: Restarts: the query failed (HTTP 503)\n");
  expect(requests).toHaveLength(METRIC_CHECKS.length * 3);
});

test("does not try again when the query itself is refused", async () => {
  failures = METRIC_CHECKS.map(() => 422);
  const { code, output } = await run();
  expect(code).toBe(1);
  expect(output).toContain("PROBLEM: Restarts: the query failed (HTTP 422)\n");
  expect(requests).toHaveLength(METRIC_CHECKS.length);
});

test("reports a server that cannot be reached", async () => {
  const { code, output } = await run({ METRICS_URL: "http://127.0.0.1:1" });
  expect(code).toBe(1);
  expect(output).toContain("PROBLEM: Restarts: the query failed (TypeError)\n");
});

test("never prints a token that cannot be sent", async () => {
  const { code, output } = await run({ FLY_METRICS_TOKEN: "FlyV1 fm2_first\nfm2_second" });
  expect(code).toBe(1);
  expect(output).not.toContain("fm2_");
});

test("asks for a token when there is none", async () => {
  const { code, output } = await run({ FLY_METRICS_TOKEN: "" });
  expect(code).toBe(1);
  expect(output).toContain("Set FLY_METRICS_TOKEN");
  expect(requests).toEqual([]);
});
