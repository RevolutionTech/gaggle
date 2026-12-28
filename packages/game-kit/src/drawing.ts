import { z } from "zod";

/** Drawings live on a square of this many units a side, whatever the size of the screen. */
export const DRAWING_SIZE = 1000;
export const MAX_STROKES = 300;
/** Keeps the largest drawing well inside the limit on one message. */
export const MAX_POINTS = 5000;

/** Positions in the palette. The UI decides how they look. */
export const COLOUR_COUNT = 6;
export const PEN_COUNT = 2;

const unit = z.number().int().min(0).max(DRAWING_SIZE);
const pointsSchema = z
  .array(unit)
  .min(2)
  .max(MAX_POINTS * 2)
  .refine((points) => points.length % 2 === 0, "Points come in pairs");

const strokeSchema = z.object({
  colour: z
    .number()
    .int()
    .min(0)
    .max(COLOUR_COUNT - 1),
  pen: z
    .number()
    .int()
    .min(0)
    .max(PEN_COUNT - 1),
  /** x, y, x, y and so on, which is far smaller than a list of objects. */
  points: pointsSchema,
});
export type Stroke = z.infer<typeof strokeSchema>;

export const drawingSchema = z
  .array(strokeSchema)
  .max(MAX_STROKES)
  .refine((strokes) => pointCount(strokes) <= MAX_POINTS, "Too many points");
export type Drawing = z.infer<typeof drawingSchema>;

export function pointCount(drawing: readonly Stroke[]): number {
  return drawing.reduce((sum, stroke) => sum + stroke.points.length / 2, 0);
}

/** One step of a drawing in progress, streamed to people watching it. */
export const drawingChunkSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("start"), stroke: strokeSchema }),
  /** Adds to the last stroke. */
  z.object({ type: z.literal("extend"), points: pointsSchema }),
  z.object({ type: z.literal("undo") }),
  /** Replaces everything, to clear the drawing or to catch up after a disconnect. */
  z.object({ type: z.literal("set"), drawing: drawingSchema }),
]);
export type DrawingChunk = z.infer<typeof drawingChunkSchema>;

export function applyChunk(drawing: Drawing, chunk: DrawingChunk): Drawing {
  switch (chunk.type) {
    case "start":
      return [...drawing, chunk.stroke];
    case "extend": {
      const last = drawing.at(-1);
      if (!last) return drawing;
      return [...drawing.slice(0, -1), { ...last, points: [...last.points, ...chunk.points] }];
    }
    case "undo":
      return drawing.slice(0, -1);
    case "set":
      return chunk.drawing;
  }
}
