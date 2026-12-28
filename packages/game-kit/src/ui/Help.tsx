import type { ReactNode } from "react";

/** Says in a sentence or two what players are trying to do. Goes first. */
export function HelpIntro({ children }: { children: ReactNode }) {
  return <p className="text-lg">{children}</p>;
}

/** One part of the rules. Each child is an `<li>` with a single point. */
export function HelpSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-bold text-xl">{title}</h2>
      <ul className="flex list-disc flex-col gap-2 pl-5">{children}</ul>
    </section>
  );
}

/** Shows the rules at work, in a box. Each child is a `<p>`. */
export function HelpExample({ children }: { children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 rounded-xl border-2 border-navy px-4 py-3">
      <h2 className="font-bold text-xl">Example</h2>
      {children}
    </section>
  );
}
