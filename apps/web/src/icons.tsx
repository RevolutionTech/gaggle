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

export function HelpIcon() {
  return (
    <Icon>
      <circle cx={12} cy={12} r={10} />
      <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-2.9 2.6-2.9 4M12 17.5v0" />
    </Icon>
  );
}

/** An arrow going out of a door. */
export function LeaveIcon() {
  return (
    <Icon>
      <path d="M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5M16 17l5-5-5-5M21 12H9" />
    </Icon>
  );
}

/** Three joined dots, which mean sharing on most phones and sites. */
export function ShareIcon() {
  return (
    <Icon>
      <path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4" />
      <g fill="currentColor">
        <circle cx={18} cy={5} r={2.5} />
        <circle cx={6} cy={12} r={2.5} />
        <circle cx={18} cy={19} r={2.5} />
      </g>
    </Icon>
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
