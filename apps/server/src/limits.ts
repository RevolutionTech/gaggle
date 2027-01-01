import type { IncomingHttpHeaders } from "node:http";
import { isIPv6 } from "node:net";
import { RateLimiter } from "./rateLimit.ts";

/** Room for a big venue on one Wi-Fi address, while leaving space for everyone else. */
export const MAX_CONNECTIONS_PER_ADDRESS = 200;

/**
 * Everyone at a party usually shares one address, so these limits only count things that a
 * group of friends does rarely. Joining a room that exists is never limited.
 */
export class AddressLimits {
  readonly createRoom = new RateLimiter(20, 1 / 30);
  /** Guessing every code at this rate would take days. */
  readonly wrongCode = new RateLimiter(30, 1 / 2);
  /** A bug can break every phone at a party at once, and each reports only a few errors. */
  readonly browserError = new RateLimiter(30, 1 / 10);
  readonly #connections = new Map<string, number>();

  connect(address: string): boolean {
    const count = this.#connections.get(address) ?? 0;
    if (count >= MAX_CONNECTIONS_PER_ADDRESS) return false;
    this.#connections.set(address, count + 1);
    return true;
  }

  disconnect(address: string): void {
    const count = (this.#connections.get(address) ?? 0) - 1;
    if (count > 0) this.#connections.set(address, count);
    else this.#connections.delete(address);
  }
}

/** Fly's proxy sets this header. Anywhere else, a client could set it to anything. */
export const BEHIND_FLY = process.env.FLY_APP_NAME !== undefined;

export function clientAddress(
  headers: IncomingHttpHeaders,
  remoteAddress: string | undefined,
): string {
  const flyAddress = headers["fly-client-ip"];
  const address = BEHIND_FLY && typeof flyAddress === "string" ? flyAddress : remoteAddress;
  return address ? networkOf(address) : "unknown";
}

/** One IPv6 customer controls a whole /64, so limits must cover all of it. */
export function networkOf(address: string): string {
  if (!isIPv6(address) || address.startsWith("::ffff:")) return address;
  const [head = "", tail] = address.split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const zeros = tail === undefined ? 0 : 8 - start.length - end.length;
  const groups = [...start, ...Array<string>(zeros).fill("0"), ...end];
  return groups
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(":");
}
