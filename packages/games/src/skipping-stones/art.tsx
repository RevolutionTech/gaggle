import type { ReactNode } from "react";
import type { Seat, Thing } from "./shared.ts";

/** Each thing has its own outline, so that they can be told apart without colour. */
const DRAWINGS: Record<Thing, ReactNode> = {
  frog: (
    <>
      <circle cx="13" cy="14" r="8" fill="#a5d84f" />
      <circle cx="35" cy="14" r="8" fill="#a5d84f" />
      <path
        d="M24 13C38 13 45 21 45 29C45 38 36 43 24 43S3 38 3 29C3 21 10 13 24 13Z"
        fill="#a5d84f"
      />
      <path d="M12 30Q24 39 36 30" fill="none" />
      <path d="M13 14v1M35 14v1" strokeWidth="6" />
    </>
  ),
  "lily pad": (
    <>
      <path d="M24 26L31 5A21 21 0 1 0 44 18Z" fill="#2f8f5b" />
      <path d="M24 26L8 19M24 26L11 38M24 26L27 43M24 26L41 33" fill="none" strokeWidth="2" />
    </>
  ),
  flower: (
    <>
      <path d="M24 41C10 42 3 33 2 22C12 21 20 28 24 41Z" fill="#f6a5b5" />
      <path d="M24 41C38 42 45 33 46 22C36 21 28 28 24 41Z" fill="#f6a5b5" />
      <path d="M24 41C12 34 9 21 13 11C21 16 25 28 24 41Z" fill="#fff" />
      <path d="M24 41C36 34 39 21 35 11C27 16 23 28 24 41Z" fill="#fff" />
      <path d="M24 41C15 30 16 14 24 4C32 14 33 30 24 41Z" fill="#f6a5b5" />
    </>
  ),
  log: (
    <>
      <path d="M22 15L28 5L35 8L32 15" fill="#b9793f" />
      <path d="M11 14H39C44 14 46 20 46 26S44 38 39 38H11Z" fill="#b9793f" />
      <ellipse cx="11" cy="26" rx="8.5" ry="12" fill="#f3d3a2" />
      <ellipse cx="11" cy="26" rx="3" ry="5" fill="none" strokeWidth="2" />
      <path d="M26 22H37M24 30H33" fill="none" strokeWidth="2" />
    </>
  ),
  fish: (
    <>
      <path d="M31 24L46 11Q42 24 46 37Z" fill="#ff9a3c" />
      <path d="M2 24Q11 9 23 9T38 24Q34 39 23 39T2 24Z" fill="#ff9a3c" />
      <path d="M19 11Q26 24 19 37" fill="none" />
      <path d="M11 20v1" strokeWidth="5" />
    </>
  ),
};

export function Picture({ thing, className = "" }: { thing: Thing; className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      className={className}
      stroke="#18304a"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {DRAWINGS[thing]}
    </svg>
  );
}

/** Player 0 has round white stones, and player 1 has square navy ones. */
export function StoneFace({
  seat,
  ripple,
  className = "",
}: {
  seat: Seat;
  ripple: boolean;
  className?: string;
}) {
  const [fill, line] = seat === 0 ? ["#fff", "#18304a"] : ["#18304a", "#fff"];
  const ring = (radius: number, width: number) =>
    seat === 0 ? (
      <circle cx="20" cy="20" r={radius} strokeWidth={width} />
    ) : (
      <rect
        x={20 - radius}
        y={20 - radius}
        width={radius * 2}
        height={radius * 2}
        rx={radius * 0.4}
        strokeWidth={width}
      />
    );
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className={className} fill="none" stroke={line}>
      {/* The outermost edge contrasts with both the stone and the water. */}
      <g stroke={seat === 0 ? "#18304a" : "#fff"} fill={fill}>
        {ring(17, 3)}
      </g>
      {ripple ? (
        // Grey, so that the stone still looks mostly white or mostly navy.
        <g stroke={seat === 0 ? "#a3adb8" : "#74818f"}>
          {ring(11, 2.5)}
          {ring(5, 2.5)}
        </g>
      ) : (
        <path d="M11 17Q13 11 19 10" strokeWidth="3" strokeLinecap="round" />
      )}
    </svg>
  );
}

/** Points up. */
export function ArrowIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        d="M12 3L20 12H15V20H9V12H4Z"
        fill="#ffc152"
        stroke="#18304a"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
