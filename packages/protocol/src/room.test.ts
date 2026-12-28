import { expect, test } from "vitest";
import {
  PROTOCOL_VERSION,
  parseClientMessage,
  playerNameSchema,
  pushEndpointSchema,
} from "./index.ts";

test.each([
  ["  Ann   Lee ", "Ann Lee"],
  ["Zoë 🦆", "Zoë 🦆"],
  ["\u202Eevil", "evil"],
])("cleans the name %j", (raw, clean) => {
  expect(playerNameSchema.parse(raw)).toBe(clean);
});

test.each(["", "   ", "\u200B\u200B", "a".repeat(17)])("rejects the name %j", (raw) => {
  expect(playerNameSchema.safeParse(raw).success).toBe(false);
});

test("understands hello from any version, so old pages can be told to reload", () => {
  for (const protocolVersion of [1, PROTOCOL_VERSION, 99]) {
    const hello = { type: "hello", protocolVersion } as const;
    expect(parseClientMessage(JSON.stringify(hello))).toEqual(hello);
  }
});

test.each([
  "https://fcm.googleapis.com/fcm/send/abc:def",
  "https://updates.push.services.mozilla.com/wpush/v2/abc",
  "https://web.push.apple.com/abc",
  "https://wns2-by3p.notify.windows.com/w/?token=abc",
])("accepts the push service at %s", (url) => {
  expect(pushEndpointSchema.safeParse(url).success).toBe(true);
});

test.each([
  "http://fcm.googleapis.com/abc",
  "https://localhost/abc",
  "https://169.254.169.254/abc",
  "https://evil.example/fcm.googleapis.com",
  "https://fcm.googleapis.com.evil.example/abc",
  "https://evilpush.apple.com/abc",
  "https://fcm.googleapis.com@evil.example/abc",
])("never lets a client make the server call %s", (url) => {
  expect(pushEndpointSchema.safeParse(url).success).toBe(false);
});
