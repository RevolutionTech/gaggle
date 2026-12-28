import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import type { Stream } from "../client.ts";
import { applyChunk, type Drawing, type DrawingChunk } from "../drawing.ts";
import type { PlayerId } from "../game.ts";

/** A drawing in progress, as streamed by whoever is making it. */
export function useStreamedDrawing(stream: Stream, artist: PlayerId): Drawing {
  const chunks = useSyncExternalStore(stream.subscribe, () => stream.read(artist));
  // The server has checked every chunk against `drawingChunkSchema`.
  return useMemo(() => (chunks as readonly DrawingChunk[]).reduce(applyChunk, []), [chunks]);
}

/** Lets this player draw while others watch. Pass the result to `DrawingPad`. */
export function useLiveDrawing(stream: Stream, you: PlayerId, online: boolean) {
  const drawing = useStreamedDrawing(stream, you);
  const latest = useRef(drawing);
  useEffect(() => {
    latest.current = drawing;
  });
  // Strokes made while disconnected were never sent, so catch everyone up on return.
  useEffect(() => {
    if (online && latest.current.length > 0) {
      stream.send({ type: "set", drawing: latest.current }, { reset: true });
    }
  }, [online, stream]);

  const onChunk = (chunk: DrawingChunk) => stream.send(chunk, { reset: chunk.type === "set" });
  return { drawing, onChunk };
}
