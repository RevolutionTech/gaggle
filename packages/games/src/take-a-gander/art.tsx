import type { ReactNode } from "react";
import type { Fruit } from "./shared.ts";

export const FRUIT_NAMES: Record<Fruit, string> = {
  mango: "Mango",
  pineapple: "Pineapple",
  coconut: "Coconut",
  dragonfruit: "Dragon fruit",
};

const TINTS: Record<Fruit, string> = {
  mango: "bg-yellow",
  pineapple: "bg-teal",
  coconut: "bg-[#c99b73]",
  dragonfruit: "bg-coral",
};

export function FruitIcon({ fruit, className = "" }: { fruit: Fruit; className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="var(--color-navy)"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {fruit === "mango" && (
        <>
          <path d="M29 11C43 14 47 28 38 38C29 47 10 46 5 34C1 23 15 8 29 11Z" fill="#ff9a3c" />
          <path
            d="M36 18C42 25 40 33 34 38"
            stroke="var(--color-coral)"
            strokeWidth="5"
            opacity=".8"
          />
          <path d="M29 11C28 5 19 2 12 5C15 12 22 14 29 11Z" fill="#7cc576" />
        </>
      )}
      {fruit === "pineapple" && (
        <>
          <path
            d="M24 18C20 15 13 14 9 9C14 8 17 9 19 10C18 6 21 3 24 1C27 3 30 6 29 10C31 9 34 8 39 9C35 14 28 15 24 18Z"
            fill="#7cc576"
          />
          <ellipse cx="24" cy="31" rx="12" ry="15" fill="var(--color-yellow)" />
          <path d="M14 25L30 43M20 18L35 34M34 25L18 43M28 18L13 34" strokeWidth="2" />
        </>
      )}
      {fruit === "coconut" && (
        <>
          <circle cx="24" cy="25" r="20" fill="#8a5a3b" />
          <ellipse cx="24" cy="21" rx="15" ry="12" fill="#ffffff" />
          <ellipse cx="24" cy="22" rx="8" ry="6" fill="#dff1f4" strokeWidth="2" />
        </>
      )}
      {fruit === "dragonfruit" && (
        <>
          <path
            d="M24 3L29 11L38 8L37 17L45 22L38 28L40 37L31 38L24 46L17 38L8 37L10 28L3 22L11 17L10 8L19 11Z"
            fill="var(--color-coral)"
          />
          <ellipse cx="24" cy="25" rx="10" ry="12" fill="#ffffff" strokeWidth="2" />
          <path d="M21 20v.1M27 19v.1M24 25v.1M20 29v.1M28 29v.1M24 33v.1" />
        </>
      )}
    </svg>
  );
}

/** A carton of fruit, with whatever its near side says. */
export function Crate({
  fruit,
  selected = false,
  children,
}: {
  fruit: Fruit;
  selected?: boolean;
  children: ReactNode;
}) {
  return (
    <span className="flex h-full w-full flex-col">
      <span aria-hidden="true" className="-mb-2 flex justify-center">
        {["left", "middle", "right"].map((place) => (
          <FruitIcon key={place} fruit={fruit} className="-mx-0.5 size-8" />
        ))}
      </span>
      <span
        className={`relative flex flex-1 flex-col justify-center gap-1 rounded-lg border-2 border-navy p-1.5 ${TINTS[fruit]} ${
          selected ? "ring-4 ring-navy" : ""
        }`}
      >
        {children}
      </span>
    </span>
  );
}

/** The side of a carton that everyone but its owner sees. */
export function Label({ fruit, children }: { fruit: Fruit; children: ReactNode }) {
  return (
    <span className="flex flex-1 flex-col justify-center rounded border-2 border-navy bg-white px-1 py-1 text-center leading-tight">
      <span className="text-xs">{FRUIT_NAMES[fruit]}</span>
      <span className="font-extrabold">{children}</span>
    </span>
  );
}

/** The side that its owner sees: bare slats. */
export function Back({ fruit, children }: { fruit: Fruit; children?: ReactNode }) {
  return (
    <span className="flex flex-1 flex-col justify-center gap-1 text-center leading-tight">
      <span className="border-navy/40 border-y-2 py-1 font-bold">{FRUIT_NAMES[fruit]}</span>
      {children}
    </span>
  );
}
