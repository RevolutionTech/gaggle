import { z } from "zod";
import { roomCodeSchema } from "./room.ts";

export const CLIENT_ERRORS_PATH = "/api/client-errors";

export const MAX_CLIENT_ERROR_POSITIONS = 10;

/** A git commit's full name. */
export const releaseSchema = z.string().regex(/^[0-9a-f]{40}$/);

/** A place in one of the web app's built scripts: path, line and column. */
export const scriptPositionSchema = z
  .string()
  .regex(/^\/assets\/[\w.-]{1,100}\.js:\d{1,7}:\d{1,7}$/);

/**
 * What a browser says about an error that nothing caught. It has no room for a message or an
 * address, which could quote what a player typed.
 */
export const clientErrorSchema = z.strictObject({
  /** The error's name, such as TypeError. */
  type: z.string().regex(/^[A-Z][A-Za-z]{0,39}$/),
  release: releaseSchema.optional(),
  room: roomCodeSchema.optional(),
  positions: z.array(scriptPositionSchema).max(MAX_CLIENT_ERROR_POSITIONS),
});
export type ClientError = z.infer<typeof clientErrorSchema>;
