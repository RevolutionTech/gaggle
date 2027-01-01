import { createPublicKey, verify } from "node:crypto";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { loadPushKey, turnNotifier } from "./push.ts";

const ENDPOINT = "https://fcm.googleapis.com/fcm/send/secret-id";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "gaggle-push-"));
});
afterEach(() => rm(dir, { recursive: true }));

test("keeps its key across restarts, readable only by the server's user", async () => {
  const dataDir = join(dir, "new");
  const { publicKey } = await loadPushKey(dataDir);
  expect(Buffer.from(publicKey, "base64url")).toHaveLength(65);
  expect((await loadPushKey(dataDir)).publicKey).toBe(publicKey);
  const path = join(dataDir, "push-key.json");
  expect((await stat(path)).mode & 0o777).toBe(0o600);

  await writeFile(path, "{");
  const replaced = await loadPushKey(dataDir);
  expect(replaced.publicKey).not.toBe(publicKey);
  expect((await loadPushKey(dataDir)).publicKey).toBe(replaced.publicKey);
});

test("sends an empty message, signed for the push service", async () => {
  const key = await loadPushKey();
  const send = vi.fn<typeof fetch>(async () => new Response(null, { status: 201 }));
  expect(await turnNotifier(key, send)(ENDPOINT)).toBe("sent");

  const [url, init] = send.mock.calls[0] ?? [];
  expect(url).toBe(ENDPOINT);
  expect(init?.body).toBeUndefined();
  const { authorization = "" } = Object.fromEntries(new Headers(init?.headers));
  const [, header = "", claims = "", signature = "", k] =
    /^vapid t=(.+)\.(.+)\.(.+), k=(.+)$/.exec(authorization) ?? [];
  expect(k).toBe(key.publicKey);
  const decode = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString());
  expect(decode(header)).toEqual({ typ: "JWT", alg: "ES256" });
  expect(decode(claims).aud).toBe("https://fcm.googleapis.com");
  const hours = (decode(claims).exp - Date.now() / 1000) / 3600;
  expect(hours).toBeGreaterThan(0);
  // Push services refuse anything longer.
  expect(hours).toBeLessThan(24);
  const valid = verify(
    "sha256",
    Buffer.from(`${header}.${claims}`),
    { key: createPublicKey(key.privateKey), dsaEncoding: "ieee-p1363" },
    Buffer.from(signature, "base64url"),
  );
  expect(valid).toBe(true);
});

test("tells gone addresses from failed sends, and never logs an address", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const key = await loadPushKey();
  const answer = (status: number) =>
    turnNotifier(key, async () => new Response("", { status }))(ENDPOINT);
  expect(await Promise.all([404, 410, 429, 500].map(answer))).toEqual([
    "gone",
    "gone",
    "failed",
    "failed",
  ]);
  const offline = turnNotifier(key, async (url) => {
    throw new TypeError(`Cannot reach ${url}`);
  });
  expect(await offline(ENDPOINT)).toBe("failed");
  expect(log).toHaveBeenCalledTimes(3);
  expect(JSON.stringify(log.mock.calls)).not.toContain("secret-id");
  log.mockRestore();
});
