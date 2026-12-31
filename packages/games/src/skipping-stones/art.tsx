import type { ReactNode } from "react";
import frog from "./frog.svg";
import type { Seat, Thing } from "./shared.ts";

/** Each thing has its own outline, so that they can be told apart without colour. */
const DRAWINGS: Record<Exclude<Thing, "frog">, ReactNode> = {
  "lily pad": (
    <g transform="translate(1 1) scale(.958)" strokeWidth="1" fill="#18304a">
      <path
        d="M24,3C11.7,3,0.3,13,0,24c-0.1,3.8,1.1,7.5,3.6,11.1c0.2,0.3,0.5,0.4,0.8,0.4c0.3,0,0.6-0.1,0.8-0.4c1.7-2,4.7-4.8,9.1-6.2 c1.8-0.6,3.7-0.9,5.7-1c0,1.9-0.4,3.9-1,5.7c-1,3-2.6,5.7-4.8,8c-0.2,0.2-0.3,0.6-0.3,0.9s0.3,0.6,0.6,0.7c3,1.1,6.2,1.7,9.4,1.7 c13.2,0,24-9.4,24-21C48,12,35.3,3,24,3z"
        fill="#2f8f5b"
      />
      <path d="M24,3C11.7,3,0.3,13,0,24c-0.1,3.8,1.1,7.5,3.6,11.1c0.2,0.3,0.5,0.4,0.8,0.4c0.3,0,0.6-0.1,0.8-0.4c1.7-2,4.7-4.8,9.1-6.2 c1.8-0.6,3.7-0.9,5.7-1c0,1.9-0.4,3.9-1,5.7c-1,3-2.6,5.7-4.8,8c-0.2,0.2-0.3,0.6-0.3,0.9s0.3,0.6,0.6,0.7c3,1.1,6.2,1.7,9.4,1.7 c13.2,0,24-9.4,24-21C48,12,35.3,3,24,3z M24,43c-2.5,0-5-0.4-7.3-1.1c1.9-2.2,3.4-4.9,4.3-7.6c0.8-2.4,1.1-4.8,1-7.3 c0-0.5-0.4-1-1-1c-2.5-0.1-5,0.3-7.3,1c-4.2,1.4-7.2,3.8-9.1,5.8C2.8,30,1.9,27,2,24C2.3,14.2,13,5,24,5c10.4,0,22,8.1,22,19 C46,34.5,36.1,43,24,43z" />
      <path d="M29.8,21c-1.4-0.2-2.7,0.1-3.7,0.5c0.4-0.6,0.9-1.2,1.6-1.8c1-0.9,2.2-1.5,3.6-1.8c0.5-0.1,0.9-0.7,0.8-1.2 c-0.1-0.5-0.7-0.9-1.2-0.8c-1.6,0.4-3.2,1.1-4.4,2.2c-1.3,1.1-2.1,2.4-2.6,3.5c-0.5-0.9-0.8-2.1-0.7-3.4c0.2-1.6,1-2.9,1.7-3.7 c0.4-0.4,0.3-1-0.1-1.4c-0.4-0.4-1-0.3-1.4,0.1c-1.3,1.5-2,3.1-2.2,4.8c-0.1,1.4,0.1,2.7,0.5,3.7c-0.6-0.4-1.2-0.9-1.8-1.6 c-0.9-1-1.5-2.2-1.8-3.6c-0.1-0.5-0.7-0.9-1.2-0.8c-0.5,0.1-0.9,0.7-0.8,1.2c0.4,1.6,1.1,3.2,2.2,4.4c1.7,2,3.9,2.9,5.2,3.2 c0.7,0.9,1.8,2.6,1.5,4.7c-0.2,1.6-1,2.9-1.7,3.7c-0.4,0.4-0.3,1,0.1,1.4c0.2,0.2,0.4,0.2,0.7,0.2c0.3,0,0.6-0.1,0.8-0.3 c1.3-1.5,2-3.1,2.2-4.8c0.1-1.4-0.1-2.7-0.5-3.7c0.6,0.4,1.2,0.9,1.8,1.6c1.1,1.3,1.6,2.6,1.8,3.6c0.1,0.5,0.5,0.8,1,0.8 c0.1,0,0.1,0,0.2,0c0.5-0.1,0.9-0.7,0.8-1.2c-0.4-1.6-1.1-3.2-2.2-4.4c-1.1-1.3-2.4-2.1-3.5-2.6c0.9-0.5,2.1-0.8,3.4-0.7 c1.6,0.2,2.9,1,3.7,1.7c0.4,0.4,1,0.3,1.4-0.1c0.4-0.4,0.3-1-0.1-1.4C33.2,22,31.5,21.2,29.8,21z" />
    </g>
  ),
  flower: (
    <g transform="scale(2)" strokeWidth="2" fill="#f6a5b5">
      {/* Fills the gaps between the petals. */}
      <path d="M5.6 6L9.7 8.3H14.3L18.4 6L18.6 10.6L12 20L5.4 10.6Z" stroke="none" />
      <path d="M12 20c0-5.5-4.5-10-10-10c0 5.5 4.5 10 10 10" />
      <path d="M9.7 8.3c-1.8-2-3.8-3.1-3.8-3.1s-.8 2.5-.5 5.4" />
      <path d="M15 12.9V12c0-4.4-3-8-3-8s-3 3.6-3 8v.9" />
      <path d="M18.6 10.6c.3-2.9-.5-5.4-.5-5.4s-2 1-3.8 3.1" />
      <path d="M12 20c5.5 0 10-4.5 10-10c-5.5 0-10 4.5-10 10" />
    </g>
  ),
  log: (
    <>
      <path
        d="M10 15l9-.5l-1.765-6.001c-.401-1.363.417-2.795 1.831-2.935c.39-.04.794-.064 1.184-.064c.562 0 1.15.052 1.69.122c1.329.172 2.443 1.03 3.123 2.185L29 14.5l9 .5c3.866 0 7 5.82 7 13s-3.134 13-7 13c0 0-5 .5-14 .5S10 41 10 41"
        fill="#b9793f"
      />
      <path d="M17 28c0 7.18-3.134 13-7 13s-7-5.82-7-13s3.134-13 7-13s7 5.82 7 13" fill="#f3d3a2" />
      <path d="M44 22H30m-5 13h-9m28.5-4H39" fill="none" />
    </>
  ),
  fish: (
    <g transform="scale(2)" strokeWidth="2" fill="#ff9a3c">
      <path d="M6.5 12c.94-3.46 4.94-6 8.5-6s6.06 2.54 7 6c-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6M18 12v.5" />
      <path d="M16 17.93a9.77 9.77 0 0 1 0-11.86m-9 4.6C7 8 5.58 5.97 2.73 5.5c-1 1.5-1 5 .23 6.5c-1.24 1.5-1.24 5-.23 6.5C5.58 18.03 7 16 7 13.33" />
      <path d="M10.46 7.26C10.2 5.88 9.17 4.24 8 3h5.8a2 2 0 0 1 1.98 1.67l.23 1.4m0 11.86l-.23 1.4A2 2 0 0 1 13.8 21H9.5a5.96 5.96 0 0 0 1.49-3.98" />
    </g>
  ),
};

export function Picture({ thing, className = "" }: { thing: Thing; className?: string }) {
  if (thing === "frog") return <img src={frog} alt="" className={className} />;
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
        d="M9 19a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1v-6a1 1 0 0 1 1-1h3.293a.707.707 0 0 0 .5-1.207l-7.086-7.086a1 1 0 0 0-1.414 0l-7.086 7.086a.707.707 0 0 0 .5 1.207H8a1 1 0 0 1 1 1z"
        fill="#ffc152"
        stroke="#18304a"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
