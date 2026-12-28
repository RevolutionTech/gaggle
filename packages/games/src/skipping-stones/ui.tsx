import type { GameUiProps } from "@gaggle/game-kit/client";
import { type ReactNode, useEffect, useState } from "react";
import { Picture, StoneFace } from "./art.tsx";
import {
  type Action,
  type Card,
  COLUMNS,
  type Collected,
  type Direction,
  destinations,
  type Pond,
  ROWS,
  type Seat,
  type Stone,
  scoreOf,
  showing,
  stoneOn,
  THINGS,
  type Thing,
  type View,
} from "./shared.ts";

type Props = GameUiProps<View, Action>;

const OPPOSITE: Record<Direction, Direction> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
};

export function SkippingStones({ view, you, players, online, act }: Props) {
  const { step, isReplaying } = useReplay(view);
  // Picking belongs to one moment of play, so a new move clears it.
  const [picked, setPicked] = useState<{ moves: number; stone: number } | null>(null);

  const { pond } = step;
  const yourSeat = you === null ? null : (view.players.indexOf(you) as Seat);
  // Everyone sees the pond from their own side. Spectators sit with player 0.
  const nearSeat: Seat = yourSeat ?? 0;
  const farSeat: Seat = nearSeat === 0 ? 1 : 0;
  const yourTurn = view.turn !== null && view.turn === yourSeat && !isReplaying;
  const pickedStone = yourTurn && picked?.moves === view.moves ? picked.stone : null;
  const stone = pickedStone === null ? undefined : pond.stones[pickedStone];
  const targets = stone ? destinations(pond, stone) : [];

  const nameOf = (seat: Seat) =>
    players.find((p) => p.id === view.players[seat])?.name ?? "Someone";
  const collectedBy = (seat: Seat) =>
    view.collected[seat].filter((card) => !step.pending.includes(card.id));

  function tap(card: Card) {
    const index = pond.stones.findIndex((s) => s.card === card.id && s.seat === yourSeat);
    if (index !== -1) {
      setPicked(index === pickedStone ? null : { moves: view.moves, stone: index });
    } else if (pickedStone !== null) {
      act({ stone: pickedStone, card: card.id });
    }
  }

  const panel = (seat: Seat) => (
    <Panel
      seat={seat}
      name={seat === yourSeat ? `${nameOf(seat)} (you)` : nameOf(seat)}
      collected={collectedBy(seat)}
      active={!isReplaying && view.turn === seat}
    />
  );

  return (
    <div className="flex flex-col gap-3">
      <div aria-live="polite" className="flex min-h-22 flex-col justify-center text-center">
        <h2 className="font-extrabold text-3xl">{headline()}</h2>
        <p>{note()}</p>
      </div>

      {panel(farSeat)}

      <div className="-mx-2 rounded-2xl border-2 border-navy bg-teal/25 p-1">
        <div className="relative aspect-5/4 w-full">
          {pond.cards.map((card) => {
            const on = stoneOn(pond, card);
            const isTarget = targets.includes(card);
            const isYours = on !== undefined && on.seat === yourSeat;
            const stuck = on !== undefined && destinations(pond, on).length === 0;
            return (
              <Spot key={card.id} cell={card.cell} turned={nearSeat === 1}>
                <button
                  type="button"
                  aria-label={label(card, on)}
                  aria-pressed={isYours ? on === stone : undefined}
                  disabled={!online || !yourTurn || (isYours ? stuck : !isTarget)}
                  onClick={() => tap(card)}
                  className={`pointer-events-auto block size-full rounded-lg transition duration-300 motion-reduce:transition-none ${
                    step.leaving.includes(card.id)
                      ? "scale-0 opacity-0"
                      : stone && on === stone
                        ? "ring-4 ring-navy"
                        : step.matched.includes(card.id) || isTarget
                          ? "ring-4 ring-yellow"
                          : ""
                  }`}
                >
                  <Flip
                    flipped={card.up === 1}
                    front={<Face shown={card.sides[0]} hidden={card.sides[1]} covered={!!on} />}
                    back={<Face shown={card.sides[1]} hidden={card.sides[0]} covered={!!on} />}
                  />
                </button>
              </Spot>
            );
          })}
          {pond.stones.map((s, i) => {
            const card = pond.cards.find((c) => c.id === s.card);
            return (
              card && (
                // biome-ignore lint/suspicious/noArrayIndexKey: a stone is its position
                <Spot key={i} cell={card.cell} turned={nearSeat === 1} className="z-10">
                  <div className="absolute right-1 bottom-1 size-1/2">
                    <Flip
                      flipped={s.ripple}
                      front={<StoneFace seat={s.seat} ripple={false} className="size-full" />}
                      back={<StoneFace seat={s.seat} ripple className="size-full" />}
                    />
                  </div>
                </Spot>
              )
            );
          })}
        </div>
      </div>

      {panel(nearSeat)}
    </div>
  );

  function headline(): string {
    const { result, turn, last } = view;
    if (isReplaying && last) {
      return last.seat === yourSeat ? "You skip a stone" : `${nameOf(last.seat)} skips a stone`;
    }
    if (result?.type === "draw") return "It's a draw";
    if (result) return result.winner === yourSeat ? "You win!" : `${nameOf(result.winner)} wins!`;
    if (yourTurn) return "Your turn";
    return turn === null ? "" : `${nameOf(turn)}'s turn`;
  }

  function note(): string {
    const { result, last } = view;
    if (isReplaying) return "";
    if (result?.type === "forfeit") return `${nameOf(result.winner === 0 ? 1 : 0)} left.`;
    if (result) {
      const stuck: Seat = view.moves % 2 === 0 ? 0 : 1;
      return stuck === yourSeat ? "You have no moves left." : `${nameOf(stuck)} has no moves left.`;
    }
    if (stone) return "Now tap a highlighted card to skip to.";
    const recap = last ? recapOf(last.seat, last.collected, last.drift) : "";
    return yourTurn ? `${recap} Tap one of your stones.`.trim() : recap;
  }

  function recapOf(seat: Seat, cards: readonly Collected[], drift: Direction | null): string {
    const who = seat === yourSeat ? "You" : nameOf(seat);
    const [first] = cards;
    if (!first || !drift) return `${who} collected nothing.`;
    const way = nearSeat === 1 ? OPPOSITE[drift] : drift;
    return `${who} collected ${count(cards.length, first.thing)}. The pond drifted ${way}.`;
  }

  function label(card: Card, on: Stone | undefined): string {
    const cell = turn(card.cell, nearSeat === 1);
    const place = `Row ${Math.floor(cell / COLUMNS) + 1}, column ${(cell % COLUMNS) + 1}`;
    const sides = `${showing(card)}, ${card.sides[card.up === 0 ? 1 : 0]} underneath`;
    if (!on) return `${place}: ${sides}`;
    const owner = on.seat === yourSeat ? "your" : `${nameOf(on.seat)}'s`;
    return `${place}: ${sides}, ${owner} ${on.ripple ? "ripple" : "smooth"} stone`;
  }
}

const turn = (cell: number, turned: boolean) => (turned ? COLUMNS * ROWS - 1 - cell : cell);

const count = (n: number, thing: Thing) =>
  n === 1 ? `1 ${thing}` : thing === "fish" ? `${n} fish` : `${n} ${thing}s`;

interface Step {
  pond: Pond;
  /** Cards to point out because they are about to be collected. */
  matched: readonly number[];
  /** Cards that are disappearing. */
  leaving: readonly number[];
  /** Cards that the score already includes, but that are still on the pond in this step. */
  pending: readonly number[];
  ms: number;
}

/** Plays each new move one step at a time, so that people can follow what it did. */
function useReplay(view: View): { step: Step; isReplaying: boolean } {
  const [played, setPlayed] = useState({ moves: view.moves, steps: Infinity });
  const steps = stepsOf(view);
  const done = played.moves === view.moves ? played.steps : 0;
  const current = prefersReducedMotion() ? undefined : steps[done];
  const ms = current?.ms;

  useEffect(() => {
    if (ms === undefined) return;
    const timer = setTimeout(() => setPlayed({ moves: view.moves, steps: done + 1 }), ms);
    return () => clearTimeout(timer);
  }, [view.moves, done, ms]);

  const settled = { pond: view.pond, matched: [], leaving: [], pending: [], ms: 0 };
  return { step: current ?? settled, isReplaying: current !== undefined };
}

function stepsOf({ last }: View): Step[] {
  if (!last) return [];
  const { moved, rippled, collected } = last;
  const pending = collected.map((card) => card.id);
  const step = { matched: [], leaving: [], pending };
  const steps: Step[] = [{ ...step, pond: moved, ms: 600 }];
  const pond = rippled ?? moved;
  if (rippled) steps.push({ ...step, pond, ms: 700 });
  if (pending.length > 0) {
    steps.push({ ...step, pond, matched: pending, ms: 700 });
    steps.push({ ...step, pond, leaving: pending, ms: 300 });
  }
  return steps;
}

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Holds something at a cell of the pond, and glides when the cell changes. */
function Spot({
  cell,
  turned,
  className = "",
  children,
}: {
  cell: number;
  turned: boolean;
  className?: string;
  children: ReactNode;
}) {
  const shown = turn(cell, turned);
  return (
    <div
      className={`pointer-events-none absolute h-1/4 w-1/5 p-1 transition-all duration-500 motion-reduce:transition-none ${className}`}
      style={{
        left: `${((shown % COLUMNS) * 100) / COLUMNS}%`,
        top: `${(Math.floor(shown / COLUMNS) * 100) / ROWS}%`,
      }}
    >
      {children}
    </div>
  );
}

/** Two sides, of which one shows. Turns over when `flipped` changes. */
function Flip({ flipped, front, back }: { flipped: boolean; front: ReactNode; back: ReactNode }) {
  return (
    <span
      className={`relative block size-full transition-transform duration-500 transform-3d motion-reduce:transition-none ${flipped ? "rotate-y-180" : ""}`}
    >
      <span className="absolute inset-0 backface-hidden">{front}</span>
      <span className="absolute inset-0 rotate-y-180 backface-hidden">{back}</span>
    </span>
  );
}

/** One side of a card: a thing on the water, with what is underneath in the corner. */
function Face({ shown, hidden, covered }: { shown: Thing; hidden: Thing; covered: boolean }) {
  return (
    <span className="relative block size-full overflow-hidden rounded-lg border-2 border-navy bg-teal">
      <svg
        viewBox="0 0 60 60"
        aria-hidden="true"
        className="absolute inset-0 size-full"
        fill="none"
        stroke="#fff"
        strokeOpacity="0.55"
        strokeWidth="2.5"
        strokeLinecap="round"
      >
        <path d="M4 10q5 -4 10 0t10 0M30 54q5 -4 10 0t10 0M2 50q4 -3 8 0M48 32q4 -3 8 0" />
      </svg>
      {/* Makes room for a stone, because what it is on decides what it collects. */}
      <Picture
        thing={shown}
        className={`absolute transition-all duration-300 motion-reduce:transition-none ${covered ? "top-[4%] left-[4%] size-[56%]" : "top-[24%] left-[8%] size-[70%]"}`}
      />
      <span className="absolute top-0 right-0 size-[38%] rounded-bl-lg border-navy border-b-2 border-l-2 bg-white">
        <Picture thing={hidden} className="absolute inset-[6%] size-[88%]" />
      </span>
    </span>
  );
}

function Panel({
  seat,
  name,
  collected,
  active,
}: {
  seat: Seat;
  name: string;
  collected: readonly Collected[];
  active: boolean;
}) {
  const { counts, cards, bonus, total } = scoreOf(collected);
  return (
    <section
      aria-label={name}
      className={`flex flex-col gap-1 rounded-xl border-2 px-3 py-1.5 ${active ? "border-navy" : "border-transparent"}`}
    >
      <div className="flex items-center gap-2">
        <StoneFace seat={seat} ripple={false} className="size-6 shrink-0" />
        <span className="min-w-0 truncate font-bold">{name}</span>
        <span className="ml-auto shrink-0">
          {cards} + {bonus} ={" "}
          <strong className="font-extrabold text-xl">
            {total} {total === 1 ? "point" : "points"}
          </strong>
        </span>
      </div>
      <ul className="flex justify-between">
        {THINGS.map((thing, i) => (
          <li
            key={thing}
            aria-label={count(counts[i] ?? 0, thing)}
            className={`flex items-center gap-1 rounded-lg px-1.5 ${bonus > 0 && counts[i] === bonus ? "bg-yellow font-extrabold" : ""}`}
          >
            <Picture thing={thing} className="size-6" />
            {counts[i]}
          </li>
        ))}
      </ul>
    </section>
  );
}
