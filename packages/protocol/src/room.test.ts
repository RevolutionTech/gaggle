import { expect, test } from "vitest";
import { PROTOCOL_VERSION, parseClientMessage, playerNameSchema } from "./index.ts";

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
