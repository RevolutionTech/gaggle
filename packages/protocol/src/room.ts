import { playerTextSchema } from "@gaggle/game-kit";
import { z } from "zod";

/** Consonants without Y, so codes rarely spell words. */
export const ROOM_CODE_ALPHABET = "BCDFGHJKLMNPQRSTVWXZ";
export const ROOM_CODE_LENGTH = 4;
export const MAX_PLAYERS = 12;
export const MAX_NAME_LENGTH = 16;

export const roomCodeSchema = z
  .string()
  .regex(new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`));

/** A secret made by the player's device. Whoever holds it holds the seat. */
export const seatTokenSchema = z.string().regex(/^[0-9a-f]{32}$/);

/**
 * Where a browser's push service accepts notifications for it. The server sends requests to
 * this address, so only the services that browsers really use are allowed. Treat it as secret.
 */
export const pushEndpointSchema = z
  .url({
    protocol: /^https$/,
    hostname:
      /^(fcm\.googleapis\.com|([\w-]+\.)*(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com))$/,
  })
  .max(2048);

export const playerIdSchema = z.string().min(1).max(64);

export const gameIdSchema = z.string().min(1).max(64);

export const playerNameSchema = playerTextSchema(MAX_NAME_LENGTH);

export const matchViewSchema = z.object({
  /** New for every match, so a rematch cannot receive a move from the last one. */
  id: z.string(),
  gameId: z.string(),
  /** Kept apart from the room's players, so that those who leave still have a name. */
  players: z.array(z.object({ id: playerIdSchema, name: z.string() })),
  phaseKey: z.string(),
  isOver: z.boolean(),
  /** Time left when this was sent, since clocks differ. Null while nothing is timed. */
  timeLeftMs: z.number().nullable(),
  /** The game's own view for this viewer. Its shape depends on the game. */
  view: z.unknown(),
});
export type MatchView = z.infer<typeof matchViewSchema>;

export const roomViewSchema = z.object({
  code: roomCodeSchema,
  /** The viewer's own seat, or null if they have not joined. */
  you: playerIdSchema.nullable(),
  hostId: playerIdSchema.nullable(),
  /** The game this room was created for, which may not have started. */
  gameId: gameIdSchema,
  /** In the order they joined. */
  players: z.array(z.object({ id: playerIdSchema, name: z.string(), connected: z.boolean() })),
  /** The seat the viewer has asked the host to give back. */
  pendingClaim: playerIdSchema.nullable(),
  /** Requests waiting for a decision. Always empty for anyone but the host. */
  claims: z.array(z.object({ id: z.string(), playerId: playerIdSchema })),
  /** The current or just-finished match. Always null for viewers without a seat. */
  match: matchViewSchema.nullable(),
});
export type RoomView = z.infer<typeof roomViewSchema>;

export const noticeReasonSchema = z.enum(["name-taken", "room-full", "claim-denied", "removed"]);
export type NoticeReason = z.infer<typeof noticeReasonSchema>;

export const createRoomRequestSchema = z.object({ gameId: gameIdSchema });
export const createRoomResponseSchema = z.object({ code: roomCodeSchema });
export const ROOMS_PATH = "/api/rooms";

/** The server's public key, which browsers need before they accept its notifications. */
export const pushKeyResponseSchema = z.object({ publicKey: z.string() });
export const PUSH_KEY_PATH = "/api/push-key";
