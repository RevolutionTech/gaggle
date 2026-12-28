import { useEffect, useReducer, useRef } from "react";

const URGENT_SECONDS = 10;

/** Shows the time left. `endsAt` comes from the game's props. */
export function Countdown({ endsAt }: { endsAt: number }) {
  const [, tick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, []);

  const seconds = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
  const urgent = seconds <= URGENT_SECONDS;
  return (
    <span
      role="timer"
      aria-label="Time left"
      className={`rounded-lg border-2 px-3 py-1 font-bold tabular-nums ${urgent ? "border-coral-deep text-coral-deep text-xl" : "border-transparent text-lg"}`}
    >
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
    </span>
  );
}

/**
 * Calls back when time runs out, to hand in whatever is on screen. The server waits a moment
 * for it. May call again if a view arrives meanwhile, so the rules must refuse repeats.
 */
export function useTimeUp(endsAt: number | null, onTimeUp: () => void): void {
  const latest = useRef(onTimeUp);
  useEffect(() => {
    latest.current = onTimeUp;
  });
  useEffect(() => {
    if (endsAt === null) return;
    const timer = setTimeout(() => latest.current(), Math.max(0, endsAt - Date.now()));
    return () => clearTimeout(timer);
  }, [endsAt]);
}
