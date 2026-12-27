import { z } from "zod";

/** Bump whenever an older client could no longer talk to the server correctly. */
export const PROTOCOL_VERSION = 1;

export const SOCKET_PATH = "/ws";

/** Largest message the server accepts from a client. */
export const MAX_CLIENT_MESSAGE_BYTES = 64 * 1024;

const helloMessage = z.object({
  type: z.literal("hello"),
  protocolVersion: z.number().int(),
});

const pingMessage = z.object({
  type: z.literal("ping"),
  id: z.number().int().nonnegative(),
});

export const clientMessageSchema = z.discriminatedUnion("type", [helloMessage, pingMessage]);
export type ClientMessage = z.infer<typeof clientMessageSchema>;

export const serverMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("welcome") }),
  z.object({ type: z.literal("pong"), id: z.number().int().nonnegative() }),
  /** The client is out of date and must load the current version of the page. */
  z.object({ type: z.literal("reload") }),
]);
export type ServerMessage = z.infer<typeof serverMessageSchema>;

/** Returns null for anything that is not a valid client message. */
export function parseClientMessage(raw: string): ClientMessage | null {
  return parseWith(clientMessageSchema, raw);
}

/** Returns null for anything that is not a valid server message. */
export function parseServerMessage(raw: string): ServerMessage | null {
  return parseWith(serverMessageSchema, raw);
}

function parseWith<T>(schema: z.ZodType<T>, raw: string): T | null {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const result = schema.safeParse(json);
  return result.success ? result.data : null;
}
