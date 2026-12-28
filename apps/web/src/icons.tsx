import type { ReactNode } from "react";

/** Decorative: whatever holds an icon must name itself in words. */
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-6 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const TOOTH_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

export function SettingsIcon() {
  return (
    <Icon>
      <circle cx={12} cy={12} r={6.5} />
      <circle cx={12} cy={12} r={2.5} />
      {TOOTH_ANGLES.map((angle) => (
        <path key={angle} d="M12 5.5v-3" strokeWidth={3.5} transform={`rotate(${angle} 12 12)`} />
      ))}
    </Icon>
  );
}
