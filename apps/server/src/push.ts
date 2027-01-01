import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  type KeyObject,
  sign,
} from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { logError } from "./log.ts";
import { pushNotifications } from "./metrics.ts";

/** "gone" means that the address no longer works. */
export type NotifyResult = "sent" | "failed" | "gone";
/** Never rejects. */
export type NotifyTurn = (endpoint: string) => Promise<NotifyResult>;

/** Identifies this server to push services (VAPID, RFC 8292). */
export interface PushKey {
  readonly privateKey: KeyObject;
  /** In the form that browsers and push services expect. */
  readonly publicKey: string;
}

/** Push services ask for a way to reach whoever runs the server. */
const CONTACT = "https://gaggle.cc";
/** After this long without a signal, a phone is better off without the notification. */
const TTL_SECONDS = 5 * 60;
const TOKEN_SECONDS = 60 * 60;
const TIMEOUT_MS = 10_000;

/**
 * Keeps the key next to the rooms, because browsers accept notifications only from the key
 * they signed up with. Without a directory, the key lasts until the server stops.
 */
export async function loadPushKey(dataDir?: string): Promise<PushKey> {
  if (!dataDir) return newKey();
  const path = join(dataDir, "push-key.json");
  try {
    return keyFrom(
      createPrivateKey({ key: JSON.parse(await readFile(path, "utf8")), format: "jwk" }),
    );
  } catch {
    // Missing or damaged. Phones sign up again with the new key when they next connect.
    const key = newKey();
    await mkdir(dataDir, { recursive: true });
    await writeFile(path, JSON.stringify(key.privateKey.export({ format: "jwk" })), {
      mode: 0o600,
    });
    return key;
  }
}

const newKey = () => keyFrom(generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey);

function keyFrom(privateKey: KeyObject): PushKey {
  const { x = "", y = "" } = createPublicKey(privateKey).export({ format: "jwk" });
  const point = [Buffer.of(4), Buffer.from(x, "base64url"), Buffer.from(y, "base64url")];
  return { privateKey, publicKey: Buffer.concat(point).toString("base64url") };
}

/**
 * Sends notifications with no content, so push services learn nothing about the game. The
 * service worker in `apps/web/public/sw.js` supplies the words.
 */
export function turnNotifier(key: PushKey, send: typeof fetch = fetch): NotifyTurn {
  return async (endpoint) => {
    // The rest of the endpoint is secret, and so must not be logged.
    const service = URL.parse(endpoint)?.host;
    try {
      const response = await send(endpoint, {
        method: "POST",
        headers: {
          Authorization: `vapid t=${tokenFor(endpoint, key)}, k=${key.publicKey}`,
          TTL: String(TTL_SECONDS),
          Urgency: "high",
          // A phone that was unreachable gets only the latest.
          Topic: "turn",
        },
        redirect: "error",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      await response.body?.cancel();
      if (response.status === 404 || response.status === 410) {
        pushNotifications.increment("gone");
        return "gone";
      }
      if (response.ok) {
        pushNotifications.increment("sent");
        return "sent";
      }
      pushNotifications.increment("refused");
      logError("push-refused", undefined, { service, status: response.status });
    } catch (error) {
      pushNotifications.increment("failed");
      logError("push-failed", error, { service });
    }
    return "failed";
  };
}

function tokenFor(endpoint: string, { privateKey }: PushKey): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const content = `${encode({ typ: "JWT", alg: "ES256" })}.${encode({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + TOKEN_SECONDS,
    sub: CONTACT,
  })}`;
  const signature = sign("sha256", Buffer.from(content), {
    key: privateKey,
    dsaEncoding: "ieee-p1363",
  });
  return `${content}.${signature.toString("base64url")}`;
}
