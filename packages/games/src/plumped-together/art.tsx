import type { ReactNode } from "react";

const NAVY = "var(--color-navy)";
const CHECK = "color-mix(in srgb, var(--color-coral) 50%, transparent)";
const half = (angle: number) => `linear-gradient(${angle}deg, ${CHECK} 50%, transparent 50%)`;

/** A gingham picnic blanket. Put cards on it, because text would be hard to read. */
export function Blanket({ children }: { children: ReactNode }) {
  return (
    <div
      style={{ background: `${half(90)} 0 0 / 24px 24px, ${half(0)} 0 0 / 24px 24px, #ffffff` }}
      className="flex flex-col gap-3 rounded-2xl border-2 border-navy p-3"
    >
      {children}
    </div>
  );
}

export function Basket({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      className={className}
      stroke={NAVY}
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M10 22C10 2 38 2 38 22" fill="none" />
      <path d="M6 24H42L38 43H10Z" fill="#b9793f" />
      <path d="M17 28L19 40M31 28L29 40M24 28V40M10 34H38" fill="none" strokeWidth="2" />
      <path d="M4 18H44V25H4Z" fill="var(--color-yellow)" />
    </svg>
  );
}

export function Ant({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 32"
      aria-hidden="true"
      className={className}
      fill={NAVY}
      stroke={NAVY}
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <ellipse cx="11" cy="15" rx="9" ry="7" />
      <circle cx="25" cy="16" r="5" />
      <circle cx="36" cy="13" r="6" />
      <path d="M22 20L16 29M25 21V29M28 20L34 29M38 8L41 2M40 9L46 5" fill="none" />
      <path d="M38 12h.1" stroke="#ffffff" strokeWidth="3" />
    </svg>
  );
}
