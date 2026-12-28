import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  applyChunk,
  DRAWING_SIZE,
  type Drawing,
  type DrawingChunk,
  MAX_POINTS,
  MAX_STROKES,
  pointCount,
} from "../drawing.ts";
import { Button } from "./controls.tsx";
import { COLOURS, DrawingView, PENS } from "./DrawingView.tsx";

/** Keeps a live drawing well under the server's limit on messages. */
const SEND_EVERY_MS = 100;
/** Fingers report far more points than a smooth line needs. */
const MIN_STEP = 5;

interface Props {
  drawing: Drawing;
  /**
   * Receives small steps to add with `applyChunk`. Use `useLiveDrawing` when others may
   * watch, or `useState` to keep the drawing on this phone until it is handed in.
   */
  onChunk(chunk: DrawingChunk): void;
}

type Pending = Extract<DrawingChunk, { type: "start" | "extend" }>;

export function DrawingPad({ drawing, onChunk }: Props) {
  const [colour, setColour] = useState(0);
  const [pen, setPen] = useState(0);
  /** Ink that is on screen but not yet passed on. */
  const [pending, setPending] = useState<Pending | null>(null);
  const pendingRef = useRef<Pending | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const flushTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const shown = pending ? applyChunk(drawing, pending) : drawing;
  const full = shown.length >= MAX_STROKES || pointCount(shown) >= MAX_POINTS;

  const flush = useEffectEvent(() => {
    clearTimeout(flushTimer.current);
    flushTimer.current = undefined;
    const chunk = pendingRef.current;
    if (!chunk) return;
    pendingRef.current = null;
    setPending(null);
    onChunk(chunk);
  });

  const add = useEffectEvent((chunk: Pending) => {
    const waiting = pendingRef.current;
    if (waiting && chunk.type === "start") flush();
    if (!pendingRef.current) pendingRef.current = chunk;
    else if (pendingRef.current.type === "extend") {
      const points = [...pendingRef.current.points, ...pointsOf(chunk)];
      pendingRef.current = { type: "extend", points };
    } else {
      const { stroke } = pendingRef.current;
      const points = [...stroke.points, ...pointsOf(chunk)];
      pendingRef.current = { type: "start", stroke: { ...stroke, points } };
    }
    setPending(pendingRef.current);
    flushTimer.current ??= setTimeout(() => flush(), SEND_EVERY_MS);
  });

  /** How many more points fit. */
  const pointsLeft = useEffectEvent(() => {
    const waiting = pendingRef.current ? pointsOf(pendingRef.current).length / 2 : 0;
    return MAX_POINTS - pointCount(drawing) - waiting;
  });
  const canStart = useEffectEvent(() => !full);
  const newStroke = useEffectEvent(
    (points: number[]): Pending => ({ type: "start", stroke: { colour, pen, points } }),
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    /** Only one finger draws, so a resting palm does nothing. */
    let pointer: number | null = null;
    let last = { x: 0, y: 0 };

    const locate = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      const unit = (offset: number, size: number) =>
        Math.round(Math.min(1, Math.max(0, offset / size)) * DRAWING_SIZE);
      return {
        x: unit(event.clientX - box.left, box.width),
        y: unit(event.clientY - box.top, box.height),
      };
    };
    const onDown = (event: PointerEvent) => {
      if (pointer !== null || event.button !== 0 || !canStart()) return;
      pointer = event.pointerId;
      // Keeps the stroke going when the finger slides off the edge.
      canvas.setPointerCapture(pointer);
      last = locate(event);
      add(newStroke([last.x, last.y]));
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return;
      const coalesced = event.getCoalescedEvents?.() ?? [];
      const points: number[] = [];
      for (const step of coalesced.length > 0 ? coalesced : [event]) {
        const next = locate(step);
        if (Math.hypot(next.x - last.x, next.y - last.y) < MIN_STEP) continue;
        last = next;
        points.push(next.x, next.y);
      }
      const allowed = points.slice(0, Math.max(0, pointsLeft()) * 2);
      if (allowed.length > 0) add({ type: "extend", points: allowed });
    };
    const onEnd = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return;
      pointer = null;
      flush();
    };
    // Stops iOS from scrolling, zooming or showing its magnifier.
    const onTouch = (event: TouchEvent) => event.preventDefault();

    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onEnd);
    canvas.addEventListener("pointercancel", onEnd);
    canvas.addEventListener("touchstart", onTouch, { passive: false });
    return () => {
      flush();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onEnd);
      canvas.removeEventListener("pointercancel", onEnd);
      canvas.removeEventListener("touchstart", onTouch);
    };
  }, []);

  function change(chunk: DrawingChunk) {
    flush();
    onChunk(chunk);
  }

  return (
    <div className="flex select-none flex-col gap-3">
      <DrawingView ref={canvasRef} drawing={shown} label="Your drawing" />
      {full && <p role="status">You're out of ink. Undo something to draw more.</p>}
      <fieldset className="grid grid-cols-6 gap-2">
        <legend className="sr-only">Colour</legend>
        {COLOURS.map(({ name, value }, i) => (
          <button
            key={name}
            type="button"
            aria-label={name}
            aria-pressed={colour === i}
            onClick={() => setColour(i)}
            style={{ backgroundColor: value }}
            className={`flex h-11 items-center justify-center rounded-lg border-2 border-navy font-bold text-xs ${colour === i ? "outline-4 outline-navy outline-offset-2" : ""}`}
          >
            {name === "Eraser" && "Erase"}
          </button>
        ))}
      </fieldset>
      <div className="grid grid-cols-4 gap-2">
        {PENS.map(({ name, width }, i) => (
          <button
            key={name}
            type="button"
            aria-label={name}
            aria-pressed={pen === i}
            onClick={() => setPen(i)}
            className={`flex min-h-12 items-center justify-center rounded-xl border-2 border-navy ${pen === i ? "bg-teal/25 outline-2 outline-navy" : ""}`}
          >
            <span
              className="rounded-full bg-navy"
              style={{ width: `${width / 1.8 + 2}px`, height: `${width / 1.8 + 2}px` }}
            />
          </button>
        ))}
        <Button
          variant="secondary"
          className="px-1!"
          disabled={shown.length === 0}
          onClick={() => change({ type: "undo" })}
        >
          Undo
        </Button>
        <Button
          variant="secondary"
          className="px-1!"
          disabled={shown.length === 0}
          onClick={() => change({ type: "set", drawing: [] })}
        >
          Clear
        </Button>
      </div>
    </div>
  );
}

const pointsOf = (chunk: Pending) => (chunk.type === "start" ? chunk.stroke.points : chunk.points);
