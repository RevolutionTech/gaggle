import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CLIENT_ERRORS_PATH } from "@gaggle/protocol";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createApp } from "./app.ts";
import { AddressLimits } from "./limits.ts";
import { RoomRegistry } from "./rooms.ts";
import { type RunningServer, startServer } from "./server.ts";

const RELEASE = "0123456789abcdef0123456789abcdef01234567";
const INDEX = "<html><head><title>Gaggle</title></head><body></body></html>";

const REPORT = {
  type: "TypeError",
  release: RELEASE,
  room: "BCDF",
  positions: ["/assets/index-abc123.js:1:200", "/assets/index-abc123.js:3:40"],
};

const log = vi.spyOn(console, "error").mockImplementation(() => {});
const logged = () => log.mock.calls.map(([line]) => JSON.parse(line));

let webRoot: string;
let server: RunningServer;

beforeEach(async () => {
  log.mockClear();
  webRoot = await mkdtemp(join(tmpdir(), "gaggle-"));
  await writeFile(join(webRoot, "index.html"), INDEX);
  server = await startServer({ port: 0, webRoot, metricsPort: 0 });
});

afterEach(async () => {
  await server.close();
  await rm(webRoot, { recursive: true });
});

const send = (body: string, contentType = "application/json") =>
  fetch(`http://localhost:${server.port}${CLIENT_ERRORS_PATH}`, {
    method: "POST",
    headers: {
      "Content-Type": contentType,
      "User-Agent": "Zebedee's phone",
      Referer: "https://gaggle.cc/BCDF",
    },
    body,
  });

async function countedErrors(): Promise<number> {
  const response = await fetch(`http://localhost:${server.metricsPort}/metrics`);
  const sample = /^gaggle_errors_total\{event="browser-error"\} (\d+)$/m.exec(
    await response.text(),
  );
  return Number(sample?.[1]);
}

test("logs and counts a report, with nothing else about the request", async () => {
  const before = await countedErrors();
  expect((await send(JSON.stringify(REPORT))).status).toBe(204);

  expect(logged()).toEqual([
    {
      level: "error",
      event: "browser-error",
      error: "TypeError",
      pageRelease: RELEASE,
      room: "BCDF",
      positions: REPORT.positions,
    },
  ]);
  expect(await countedErrors()).toBe(before + 1);
});

test.each([
  ["a message", JSON.stringify({ ...REPORT, message: "Zebedee" })],
  ["a position elsewhere", JSON.stringify({ ...REPORT, positions: ["https://x.test/Zebedee"] })],
  ["text that is not JSON", "Zebedee"],
])("refuses %s and logs nothing", async (_name, body) => {
  expect((await send(body)).status).toBe(400);
  expect(logged()).toEqual([]);
});

test.each(["text/plain", "text/plain;application/json", "application/x-www-form-urlencoded"])(
  "refuses a report sent as %s, which another site could send",
  async (contentType) => {
    expect((await send(JSON.stringify(REPORT), contentType)).status).toBe(415);
    expect(logged()).toEqual([]);
  },
);

test("does not allow other sites to send JSON", async () => {
  const response = await fetch(`http://localhost:${server.port}${CLIENT_ERRORS_PATH}`, {
    method: "OPTIONS",
    headers: { Origin: "https://x.test", "Access-Control-Request-Method": "POST" },
  });
  expect(response.headers.get("access-control-allow-origin")).toBeNull();
});

test("refuses a report that is too large", async () => {
  const body = JSON.stringify(REPORT) + " ".repeat(4 * 1024);
  expect((await send(body)).status).toBe(413);
  expect(logged()).toEqual([]);
});

test("limits how many reports one address can send", async () => {
  const statuses: number[] = [];
  for (let i = 0; i < 31; i++) statuses.push((await send(JSON.stringify(REPORT))).status);

  expect(statuses).toEqual([...Array(30).fill(204), 429]);
  expect(logged()).toHaveLength(30);
});

async function pageFrom(release: string | undefined): Promise<string> {
  const app = createApp(webRoot, new RoomRegistry([]), new AddressLimits(), "", release);
  const response = await app.request("/", {}, { incoming: { headers: {}, socket: {} } });
  return response.text();
}

test("tells the page which commit it belongs to", async () => {
  expect(await pageFrom(RELEASE)).toContain(`<meta name="release" content="${RELEASE}" />`);
});

test.each([undefined, '"><script>'])(
  "leaves the page alone for the release %j",
  async (release) => {
    expect(await pageFrom(release)).toBe(INDEX);
  },
);
