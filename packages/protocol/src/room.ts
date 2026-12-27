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

export const playerIdSchema = z.string().min(1).max(64);

/** Removes invisible control and text-direction characters, and tidies whitespace. */
export function cleanName(raw: string): string {
  return raw
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .replace(/[\p{Cc}\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu, "")
    .trim();
}

export const playerNameSchema = z
  .string()
  .max(200)
  .transform(cleanName)
  .refine((name) => /[\p{L}\p{N}\p{P}\p{S}]/u.test(name), "Name has no visible characters")
  .refine((name) => name.length <= MAX_NAME_LENGTH, "Name is too long");

export const matchViewSchema = z.object({
  /** New for every match, so a rematch cannot receive a move from the last one. */
  id: z.string(),
  gameId: z.string(),
  /** Names are kept from the start, so that players who leave still have one. */
  players: z.array(z.object({ id: playerIdSchema, name: z.string() })),
  phaseKey: z.string(),
  isOver: z.boolean(),
  /** The game's own view for this viewer. Its shape depends on the game. */
  view: z.unknown(),
});
export type MatchView = z.infer<typeof matchViewSchema>;

export const roomViewSchema = z.object({
  code: roomCodeSchema,
  /** The viewer's own seat, or null if they have not joined. */
  you: playerIdSchema.nullable(),
  hostId: playerIdSchema.nullable(),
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

export const createRoomResponseSchema = z.object({ code: roomCodeSchema });
export const ROOMS_PATH = "/api/rooms";
