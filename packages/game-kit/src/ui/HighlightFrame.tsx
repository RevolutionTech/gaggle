const COLORS = {
  navy: "border-navy",
  yellow: "border-yellow",
  coral: "border-coral",
};

/**
 * A highlight drawn inside the nearest positioned parent, because Safari can leave traces of one
 * painted outside an element, such as a ring or a box shadow, after it is removed.
 */
export function HighlightFrame({
  color,
  className,
}: {
  color: keyof typeof COLORS;
  /** Position, corner radius and border width. */
  className: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute ${COLORS[color]} ${className}`}
    />
  );
}
