import { spawnSync } from "node:child_process";
import { afterEach, expect, test, vi } from "vitest";
import { createApp } from "./app.ts";
import { AddressLimits } from "./limits.ts";
import { logError } from "./log.ts";
import { RoomRegistry } from "./rooms.ts";

const SECRET = "Ann\n    at Ann's house";

const log = vi.spyOn(console, "error").mockImplementation(() => {});
afterEach(() => log.mockClear());
const logged = () => log.mock.calls.map(([line]) => JSON.parse(line));

test("logs an error on one line, with its context but not its message", () => {
  logError("message-failed", new TypeError(SECRET), { room: "BCDF" });
  expect(logged()).toEqual([
    {
      level: "error",
      event: "message-failed",
      room: "BCDF",
      error: "TypeError",
      stack: expect.arrayContaining([expect.stringContaining("log.test.ts")]),
    },
  ]);
  const [line] = log.mock.calls[0] ?? [];
  expect(line).not.toContain("Ann");
  expect(line).not.toContain("\n");
});

test("logs the code of an error or of its cause", () => {
  const cause = Object.assign(new Error(SECRET), { code: "ECONNREFUSED" });
  logError("push-failed", cause);
  logError("push-failed", new TypeError("fetch failed", { cause }));
  logError("request-failed", SECRET);
  expect(logged()).toMatchObject([
    { code: "ECONNREFUSED" },
    { error: "TypeError", code: "ECONNREFUSED" },
    { error: "string" },
  ]);
  expect(JSON.stringify(log.mock.calls)).not.toContain("Ann");
});

test("keeps the message of a failed page request out of the logs and the reply", async () => {
  const rooms = new RoomRegistry([]);
  vi.spyOn(rooms, "get").mockImplementation(() => {
    throw new Error(SECRET);
  });
  const app = createApp("apps/web", rooms, new AddressLimits(), "");
  const env = { incoming: { headers: {}, socket: {} } };
  const response = await app.request("/BCDF", {}, env);
  expect(response.status).toBe(500);
  expect(await response.text()).toBe("Internal Server Error");
  expect(logged()).toMatchObject([{ event: "request-failed", method: "GET", error: "Error" }]);
  expect(JSON.stringify(log.mock.calls)).not.toContain("Ann");
});

test.each([
  ["an uncaught error", `setTimeout(() => { throw new Error(secret) })`],
  ["a rejected promise", "Promise.reject(new Error(secret))"],
  ["a rejected promise without an error", "Promise.reject(secret)"],
])("exits after %s without printing its message", (_name, code) => {
  const script = `
    import { exitOnCrash } from ${JSON.stringify(new URL("./log.ts", import.meta.url).href)};
    exitOnCrash();
    const secret = ${JSON.stringify(SECRET)};
    ${code};
    setTimeout(() => {}, 5_000);`;
  const args = ["--no-warnings", "--input-type=module", "--eval", script];
  const { status, stderr } = spawnSync(process.execPath, args, { encoding: "utf8" });
  expect(status).toBe(1);
  expect(JSON.parse(stderr)).toMatchObject({ level: "error", event: "crash" });
  expect(stderr).not.toContain("Ann");
});
