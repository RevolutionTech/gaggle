import { z } from "zod";
import {
  gameIdSchema,
  MAX_PLAYERS,
  noticeReasonSchema,
  playerIdSchema,
  playerNameSchema,
  pushEndpointSchema,
  roomCodeSchema,
  roomViewSchema,
  seatTokenSchema,
} from "./room.ts";

export * from "./room.ts";

/** Bump whenever an older client could no longer talk to the server correctly. */
export const PROTOCOL_VERSION = 8;

export const SOCKET_PATH = "/ws";

/** Largest message the server accepts from a client. */
export const MAX_CLIENT_MESSAGE_BYTES = 64 * 1024;

/** Never change this message: outdated clients must still parse to be told to reload. */
const helloMessage = z.object({
  type: z.literal("hello"),
  protocolVersion: z.number().int(),
});

const pingMessage = z.object({
  type: z.literal("ping"),
  id: z.number().int().nonnegative(),
});

/** Opens a room. A token that already holds a seat there gets it back. */
const enterMessage = z.object({
  type: z.literal("enter"),
  code: roomCodeSchema,
  token: seatTokenSchema,
});

const roomMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("join"), name: playerNameSchema }),
  z.object({ type: z.literal("leave") }),
  /** Asks the host for an existing seat, for a player whose device lost its token. */
  z.object({ type: z.literal("claim"), playerId: playerIdSchema.nullable() }),
  /** A move in the current match. The game itself checks `action`. */
  z.object({
    type: z.literal("act"),
    matchId: z.string().max(64),
    phaseKey: z.string().max(200),
    action: z.unknown(),
  }),
  /** A quick update, such as a pen stroke, passed on without changing the game. */
  z.object({
    type: z.literal("stream"),
    matchId: z.string().max(64),
    phaseKey: z.string().max(200),
    /** Forget what this player sent before. */
    reset: z.boolean(),
    chunk: z.unknown(),
  }),
  /** Whether this page is on screen. Assumed true until the client says otherwise. */
  z.object({ type: z.literal("visible"), visible: z.boolean() }),
  /** Where to send this player's turn notifications, or null for none. */
  z.object({ type: z.literal("notify"), endpoint: pushEndpointSchema.nullable() }),
  // Host only:
  z.object({ type: z.literal("chooseGame"), gameId: gameIdSchema }),
  /** Starts the chosen game. */
  z.object({
    type: z.literal("startGame"),
    playerIds: z.array(playerIdSchema).max(MAX_PLAYERS),
  }),
  z.object({ type: z.literal("endGame") }),
  z.object({ type: z.literal("resolveClaim"), claimId: z.string().max(64), approve: z.boolean() }),
  z.object({ type: z.literal("remove"), playerId: playerIdSchema }),
  z.object({ type: z.literal("makeHost"), playerId: playerIdSchema }),
]);
/** Messages that act on the room the client has entered. */
export type RoomMessage = z.infer<typeof roomMessageSchema>;

export const clientMessageSchema = z.discriminatedUnion("type", [
  helloMessage,
  pingMessage,
  enterMessage,
  roomMessageSchema,
]);
export type ClientMessage = z.infer<typeof clientMessageSchema>;

export const serverMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("welcome") }),
  z.object({ type: z.literal("pong"), id: z.number().int().nonnegative() }),
  /** The client is out of date and must load the current version of the page. */
  z.object({ type: z.literal("reload") }),
  /** The full room as this client may see it, sent after every change. */
  z.object({ type: z.literal("room"), view: roomViewSchema }),
  z.object({
    type: z.literal("stream"),
    matchId: z.string(),
    phaseKey: z.string(),
    from: playerIdSchema,
    reset: z.boolean(),
    chunks: z.array(z.unknown()),
  }),
  z.object({ type: z.literal("noRoom") }),
  z.object({ type: z.literal("notice"), reason: noticeReasonSchema }),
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
