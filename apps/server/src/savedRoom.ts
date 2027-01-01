import { playerIdSchema, roomCodeSchema } from "@gaggle/protocol";
import { z } from "zod";

/** Change `version` when older files can no longer be read. Their rooms are then dropped. */
export const savedRoomSchema = z.object({
  version: z.literal(1),
  code: roomCodeSchema,
  hostId: playerIdSchema.nullable(),
  /** The game this room plays. Missing from files saved before December 29, 2026. */
  gameId: z.string().optional(),
  players: z.array(
    z.object({
      id: playerIdSchema,
      name: z.string(),
      token: z.string(),
      /** Missing from files saved before there were notifications. */
      pushEndpoint: z.string().nullable().default(null),
      /** Missing from files saved before January 1, 2027. */
      hasPendingNotification: z.boolean().default(false),
    }),
  ),
  match: z
    .object({
      id: z.string(),
      gameId: z.string(),
      stateVersion: z.number(),
      /** Everyone who started the match, for their names. */
      players: z.array(z.object({ id: playerIdSchema, name: z.string() })),
      /** Those who have not left it. */
      playing: z.array(playerIdSchema),
      state: z.unknown(),
      /** Missing from files saved before there were daily totals, like `isFinished`. */
      startedAt: z.number().optional(),
      isFinished: z.boolean().optional(),
    })
    .nullable(),
});
export type SavedRoom = z.infer<typeof savedRoomSchema>;
