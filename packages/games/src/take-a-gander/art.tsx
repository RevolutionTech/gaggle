import { HighlightFrame } from "@gaggle/game-kit/ui";
import type { CSSProperties, ReactNode } from "react";
import type { Material } from "./shared.ts";

export const MATERIAL_NAMES: Record<Material, string> = {
  wood: "Wood",
  metal: "Metal",
  plastic: "Plastic",
  cardboard: "Cardboard",
};

const CORNERS: Record<Material, string> = {
  wood: "rounded-sm",
  metal: "rounded-lg",
  plastic: "rounded-t-sm rounded-b-2xl",
  cardboard: "rounded-none",
};

/** The corners inside a box's border, for a frame drawn there. */
const INNER_CORNERS: Record<Material, string> = {
  wood: "rounded-xs",
  metal: "rounded-md",
  plastic: "rounded-t-xs rounded-b-[0.875rem]",
  cardboard: "rounded-none",
};

const rivet = (at: string) =>
  `radial-gradient(circle at ${at}, var(--color-navy) 1.5px, #0000 2px)`;

/** Each has its own pattern as well as its own colour. */
const SURFACES: Record<Material, CSSProperties> = {
  // Planks of cherry, much redder than the cardboard.
  wood: {
    backgroundColor: "#b04a3a",
    backgroundImage: "repeating-linear-gradient(#0000 0 10px, #6d261c 10px 12px)",
  },
  metal: {
    backgroundColor: "#b9c5cf",
    backgroundImage: [
      rivet("5px 5px"),
      rivet("calc(100% - 5px) 5px"),
      rivet("5px calc(100% - 5px)"),
      rivet("calc(100% - 5px) calc(100% - 5px)"),
      "linear-gradient(120deg, #0000 35%, #ffffffb3 35% 50%, #0000 50%)",
    ].join(", "),
  },
  // A clear storage tub: a teal lid, and light catching its side.
  plastic: {
    backgroundColor: "#e4f5f8",
    backgroundImage: [
      "linear-gradient(var(--color-teal) 0 6px, var(--color-navy) 6px 8px, #0000 8px)",
      "linear-gradient(90deg, #0000 4px, #ffffff 4px 8px, #0000 8px)",
      "linear-gradient(#0000 60%, #4eb5c440)",
    ].join(", "),
  },
  // A strip of tape down the middle.
  cardboard: {
    backgroundColor: "#e3c08f",
    backgroundImage:
      "linear-gradient(90deg, #0000 calc(50% - 7px), #b98d55 calc(50% - 7px) calc(50% - 5px), #f4e2c4 calc(50% - 5px) calc(50% + 5px), #b98d55 calc(50% + 5px) calc(50% + 7px), #0000 calc(50% + 7px))",
  },
};

/** A small sample of a material, to go next to its name. */
export const Swatch = ({
  material,
  className = "",
}: {
  material: Material;
  className?: string;
}) => (
  <span
    aria-hidden="true"
    className={`inline-block border-2 border-navy ${CORNERS[material]} ${className}`}
    style={SURFACES[material]}
  />
);

/** A box, with whatever its near side says. */
export function Box({
  material,
  selected = false,
  children,
}: {
  material: Material;
  selected?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={`relative flex h-full w-full flex-col justify-center gap-1 border-2 border-navy px-2.5 py-3 ${CORNERS[material]}`}
      style={SURFACES[material]}
    >
      {children}
      {selected && (
        <HighlightFrame color="navy" className={`inset-0 border-4 ${INNER_CORNERS[material]}`} />
      )}
    </span>
  );
}

/** The side of a box that everyone but its owner sees. */
export function Label({ material, children }: { material: Material; children: ReactNode }) {
  return (
    <span className="flex flex-1 flex-col justify-center rounded border-2 border-navy bg-white px-1 py-1 text-center leading-tight">
      <span className="text-xs">{MATERIAL_NAMES[material]}</span>
      <span className="font-extrabold">{children}</span>
    </span>
  );
}

/** The side that its owner sees, with no label. */
export function Back({ material, children }: { material: Material; children?: ReactNode }) {
  return (
    <span className="flex flex-1 flex-col items-center justify-center gap-1 text-center leading-tight">
      <span className="rounded-full bg-white/90 px-3 py-0.5 font-bold">
        {MATERIAL_NAMES[material]}
      </span>
      {children}
    </span>
  );
}
