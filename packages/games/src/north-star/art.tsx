const NAVY = "var(--color-navy)";

export function NorthStarIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="var(--color-yellow)">
      <path d="M12 0L14 10L24 12L14 14L12 24L10 14L0 12L10 10Z" />
      <path d="M5 5L12 9.5L19 5L14.5 12L19 19L12 14.5L5 19L9.5 12Z" />
    </svg>
  );
}

/** Marks a guess as the first or second of its round. */
export function GuessIcon({ star, className = "" }: { star: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
      fill={star ? "var(--color-yellow)" : "var(--color-teal)"}
      stroke={NAVY}
      strokeWidth="2.5"
      strokeLinejoin="round"
    >
      {star ? (
        <path d="M12 2L15 9L22 12L15 15L12 22L9 15L2 12L9 9Z" />
      ) : (
        <path d="M15 3A9.5 9.5 0 1 0 21 17A8 8 0 0 1 15 3Z" />
      )}
    </svg>
  );
}

/** The shapes and colours of the printed tokens, so that each pair can be told apart. */
const TOKENS = [
  { fill: "var(--color-coral)", path: "M15 2A13 13 0 1 1 15 28A13 13 0 1 1 15 2Z" },
  {
    fill: "var(--color-yellow)",
    path: "M15 1L19 7L27 8L24 15L27 22L19 23L15 29L11 23L3 22L6 15L3 8L11 7Z",
  },
  { fill: "#ffffff", path: "M10 2H20L28 10V20L20 28H10L2 20V10Z" },
  { fill: "var(--color-teal)", path: "M15 0L30 15L15 30L0 15Z" },
] as const;

export function AsToken({ pair, className = "" }: { pair: number; className?: string }) {
  const { fill, path } = TOKENS[pair % TOKENS.length] ?? TOKENS[0];
  return (
    <svg viewBox="-1 -1 32 32" aria-hidden="true" className={className}>
      <path d={path} fill={fill} stroke={NAVY} strokeWidth="2" strokeLinejoin="round" />
      <text x="15" y="19.5" textAnchor="middle" fontSize="14" fontWeight="800" fill={NAVY}>
        as
      </text>
    </svg>
  );
}
