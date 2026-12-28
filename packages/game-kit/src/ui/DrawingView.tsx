import { type Ref, useEffect, useImperativeHandle, useLayoutEffect, useRef } from "react";
import { DRAWING_SIZE, type Drawing, type Stroke } from "../drawing.ts";

/** Indexed by a stroke's `colour`. The last one is the paper, so it erases. */
export const COLOURS = [
  { name: "Navy", value: "#18304a" },
  { name: "Red", value: "#c0344a" },
  { name: "Yellow", value: "#ffc152" },
  { name: "Green", value: "#2f8f4e" },
  { name: "Blue", value: "#4eb5c4" },
  { name: "Eraser", value: "#ffffff" },
] as const;

/** Indexed by a stroke's `pen`, in drawing units. */
export const PENS = [
  { name: "Thin pen", width: 10 },
  { name: "Thick pen", width: 36 },
] as const;

interface Props {
  drawing: Drawing;
  label: string;
  ref?: Ref<HTMLCanvasElement>;
}

/** A square picture that fills the width it is given. */
export function DrawingView({ drawing, label, ref }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const latest = useRef(drawing);
  useImperativeHandle(ref, () => canvasRef.current as HTMLCanvasElement);

  // Paints before the screen updates, so that ink keeps up with the finger.
  useLayoutEffect(() => {
    latest.current = drawing;
    if (canvasRef.current) paint(canvasRef.current, drawing);
  }, [drawing]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => {
      const size = Math.round(canvas.clientWidth * devicePixelRatio);
      if (canvas.width === size) return;
      // Resizing a canvas also clears it.
      canvas.width = size;
      canvas.height = size;
      paint(canvas, latest.current);
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={label}
      className="block aspect-square w-full rounded-xl bg-white outline-2 outline-navy"
    />
  );
}

function paint(canvas: HTMLCanvasElement, drawing: Drawing): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.scale(canvas.width / DRAWING_SIZE, canvas.height / DRAWING_SIZE);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const stroke of drawing) paintStroke(ctx, stroke);
}

function paintStroke(ctx: CanvasRenderingContext2D, { colour, pen, points }: Stroke): void {
  const at = (i: number): [number, number] => [points[i * 2] ?? 0, points[i * 2 + 1] ?? 0];
  const count = points.length / 2;
  ctx.strokeStyle = COLOURS[colour]?.value ?? COLOURS[0].value;
  ctx.lineWidth = PENS[pen]?.width ?? PENS[0].width;
  ctx.beginPath();
  if (count === 1) {
    // A line without length would draw nothing.
    ctx.fillStyle = ctx.strokeStyle;
    ctx.arc(...at(0), ctx.lineWidth / 2, 0, 2 * Math.PI);
    ctx.fill();
    return;
  }
  ctx.moveTo(...at(0));
  // Curving through the midpoints hides the corners between points.
  for (let i = 1; i < count - 1; i++) {
    const [x, y] = at(i);
    const [nextX, nextY] = at(i + 1);
    ctx.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2);
  }
  ctx.lineTo(...at(count - 1));
  ctx.stroke();
}
