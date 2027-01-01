import type { GameUiProps } from "@gaggle/game-kit/client";
import { HighlightFrame } from "@gaggle/game-kit/ui";
import { type ReactNode, useEffect, useState } from "react";
import { ArrowIcon, Picture, StoneFace } from "./art.tsx";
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
  type Shift,
  type Stone,
  scoreOf,
  shiftPond,
  shiftsOf,
  showing,
  stoneOn,
  THINGS,
  type Thing,
  turnsOf,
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
  const yourSeat = you === null ? null : (view.players.indexOf(you) as Seat);
  const { step, isReplaying } = useReplay(view, yourSeat);
  // Kept on this phone until the player skips a stone, so that they can undo a shift.
  const [draft, setDraft] = useState<Draft>({ moves: view.moves, shift: null, stone: null });

  // Everyone sees the pond from their own side. Spectators sit with player 0.
  const nearSeat: Seat = yourSeat ?? 0;
  const farSeat: Seat = nearSeat === 0 ? 1 : 0;
  const yourTurn = view.turn !== null && view.turn === yourSeat && !isReplaying;
  // A draft belongs to one turn, so a new turn clears it.
  const { shift, stone: pickedStone } =
    yourTurn && draft.moves === view.moves ? draft : { shift: null, stone: null };
  const pond = shift ? shiftPond(step.pond, shift) : step.pond;
  const stone = pickedStone === null ? undefined : pond.stones[pickedStone];
  const targets = stone ? destinations(pond, stone) : [];
  const turns = yourTurn ? turnsOf(step.pond, yourSeat) : [];
  // Leaves out a shift after which the stone could not move.
  const shifts =
    stone && !shift
      ? shiftsOf(pond, stone).filter((s) =>
          turns.some(
            (t) =>
              t.stone === pickedStone &&
              t.shift?.cell === s.cell &&
              t.shift.direction === s.direction,
          ),
        )
      : [];

  const nameOf = (seat: Seat) =>
    players.find((p) => p.id === view.players[seat])?.name ?? "Someone";
  const collectedBy = (seat: Seat) =>
    view.collected[seat].filter((card) => !step.pending.includes(card.id));

  function tap(card: Card) {
    const index = pond.stones.findIndex((s) => s.card === card.id && s.seat === yourSeat);
    if (index !== -1) {
      // A shift goes with the stone it was made for, so this also undoes it.
      setDraft({ moves: view.moves, shift: null, stone: index === pickedStone ? null : index });
    } else if (pickedStone !== null) {
      act({ shift, stone: pickedStone, card: card.id });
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
        <p>
          {note()}
          {shift && (
            <button
              type="button"
              onClick={() => setDraft({ ...draft, shift: null })}
              className="-my-3 min-h-11 px-2 font-bold underline"
            >
              Undo shift
            </button>
          )}
        </p>
      </div>

      {panel(farSeat)}

      <div className="-mx-2 rounded-2xl border-2 border-navy bg-teal/25 p-1">
        <div className="relative aspect-5/4 w-full">
          {pond.cards.map((card) => {
            const on = stoneOn(pond, card);
            const isTarget = targets.includes(card);
            const isYours = on !== undefined && on.seat === yourSeat;
            const stuck = !turns.some((t) => pond.stones[t.stone] === on);
            const isPicked = stone !== undefined && on === stone;
            const isLeaving = step.leaving.includes(card.id);
            return (
              <Spot key={card.id} cell={card.cell} turned={nearSeat === 1}>
                <button
                  type="button"
                  aria-label={label(card, on)}
                  aria-pressed={isYours ? on === stone : undefined}
                  disabled={!online || !yourTurn || (isYours ? stuck : !isTarget)}
                  onClick={() => tap(card)}
                  className={`pointer-events-auto relative block size-full rounded-lg transition duration-300 motion-reduce:transition-none ${
                    isLeaving ? "scale-0 opacity-0" : ""
                  }`}
                >
                  <Flip
                    flipped={card.up === 1}
                    front={<Face shown={card.sides[0]} hidden={card.sides[1]} covered={!!on} />}
                    back={<Face shown={card.sides[1]} hidden={card.sides[0]} covered={!!on} />}
                  />
                  {!isLeaving &&
                    (isPicked ? (
                      <HighlightFrame color="navy" className="inset-0 rounded-lg border-5" />
                    ) : (
                      (step.matched.includes(card.id) || isTarget) && (
                        // Inset, so that the card's own border still shows around it.
                        <HighlightFrame color="yellow" className="inset-0.5 rounded-md border-4" />
                      )
                    ))}
                </button>
              </Spot>
            );
          })}
          {shifts.map((s) => (
            <Spot key={`${s.cell}-${s.direction}`} cell={s.cell} turned={nearSeat === 1}>
              <Arrow
                label={shiftLabel(s)}
                direction={nearSeat === 1 ? OPPOSITE[s.direction] : s.direction}
                disabled={!online}
                onClick={() => setDraft({ ...draft, shift: s })}
              />
            </Spot>
          ))}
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
      if (last.seat === yourSeat) return "You skip a stone";
      return `${nameOf(last.seat)} ${step.shifting ? "shifts the pond" : "skips a stone"}`;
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
    if (shift) return "Now tap a highlighted card.";
    if (stone && shifts.length === 0) return "Now tap a highlighted card to skip to.";
    if (stone && targets.length === 0) return "Tap an arrow to shift a row or column first.";
    if (stone) return "Tap a highlighted card, or first an arrow to shift a row or column.";
    const recap = last ? recapOf(last.seat, last.collected) : "";
    return yourTurn ? `${recap} Tap one of your stones.`.trim() : recap;
  }

  function recapOf(seat: Seat, cards: readonly Collected[]): string {
    const who = seat === yourSeat ? "You" : nameOf(seat);
    const [first] = cards;
    return `${who} collected ${first ? count(cards.length, first.thing) : "nothing"}.`;
  }

  function placeOf(at: number) {
    const cell = turn(at, nearSeat === 1);
    return { row: Math.floor(cell / COLUMNS) + 1, column: (cell % COLUMNS) + 1 };
  }

  function shiftLabel({ cell, direction }: Shift): string {
    const { row, column } = placeOf(cell);
    const way = nearSeat === 1 ? OPPOSITE[direction] : direction;
    return way === "left" || way === "right"
      ? `Shift row ${row} ${way} into column ${column}`
      : `Shift column ${column} ${way} into row ${row}`;
  }

  function label(card: Card, on: Stone | undefined): string {
    const { row, column } = placeOf(card.cell);
    const place = `Row ${row}, column ${column}`;
    const sides = `${showing(card)}, ${card.sides[card.up === 0 ? 1 : 0]} underneath`;
    if (!on) return `${place}: ${sides}`;
    const owner = on.seat === yourSeat ? "your" : `${nameOf(on.seat)}'s`;
    return `${place}: ${sides}, ${owner} ${on.ripple ? "ripple" : "smooth"} stone`;
  }
}

const turn = (cell: number, turned: boolean) => (turned ? COLUMNS * ROWS - 1 - cell : cell);

const count = (n: number, thing: Thing) =>
  n === 1 ? `1 ${thing}` : thing === "fish" ? `${n} fish` : `${n} ${thing}s`;

/** What the player has chosen for their turn so far. */
interface Draft {
  /** The turn it is for. */
  moves: number;
  shift: Shift | null;
  /** A position in `Pond.stones`. */
  stone: number | null;
}

interface Step {
  pond: Pond;
  /** Cards to point out because they are about to be collected. */
  matched: readonly number[];
  /** Cards that are disappearing. */
  leaving: readonly number[];
  /** Cards that the score already includes, but that are still on the pond in this step. */
  pending: readonly number[];
  /** Whether this step shows a row or column shifting. */
  shifting: boolean;
  ms: number;
}

/** Plays each new turn one step at a time, so that people can follow what it did. */
function useReplay(view: View, yourSeat: Seat | null): { step: Step; isReplaying: boolean } {
  const [played, setPlayed] = useState({ moves: view.moves, steps: Infinity });
  const steps = stepsOf(view, yourSeat);
  const done = played.moves === view.moves ? played.steps : 0;
  const current = prefersReducedMotion() ? undefined : steps[done];
  const ms = current?.ms;

  useEffect(() => {
    if (ms === undefined) return;
    const timer = setTimeout(() => setPlayed({ moves: view.moves, steps: done + 1 }), ms);
    return () => clearTimeout(timer);
  }, [view.moves, done, ms]);

  const settled: Step = { ...PLAIN, pond: view.pond };
  return { step: current ?? settled, isReplaying: current !== undefined };
}

const PLAIN = { matched: [], leaving: [], pending: [], shifting: false, ms: 0 };

function stepsOf({ last }: View, yourSeat: Seat | null): Step[] {
  if (!last) return [];
  const { shifted, moved, flipped, collected } = last;
  const pending = collected.map((card) => card.id);
  const step = { ...PLAIN, pending };
  const steps: Step[] = [];
  // Whoever shifted the pond has seen it already.
  if (shifted && last.seat !== yourSeat) {
    steps.push({ ...step, pond: shifted, shifting: true, ms: 900 });
  }
  steps.push({ ...step, pond: moved, ms: 600 }, { ...step, pond: flipped, ms: 700 });
  if (pending.length > 0) {
    steps.push({ ...step, pond: flipped, matched: pending, ms: 700 });
    steps.push({ ...step, pond: flipped, leaving: pending, ms: 300 });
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

/** Each arrow has a quarter of the empty cell, on the side that the cards would come from. */
const ARROWS: Record<Direction, { area: string; clip: string; rotate: string }> = {
  down: {
    area: "inset-x-0 top-0 h-1/2 items-start justify-center",
    clip: "polygon(0 0, 100% 0, 50% 100%)",
    rotate: "rotate-180",
  },
  up: {
    area: "inset-x-0 bottom-0 h-1/2 items-end justify-center",
    clip: "polygon(50% 0, 100% 100%, 0 100%)",
    rotate: "",
  },
  right: {
    area: "inset-y-0 left-0 w-1/2 items-center justify-start",
    clip: "polygon(0 0, 100% 50%, 0 100%)",
    rotate: "rotate-90",
  },
  left: {
    area: "inset-y-0 right-0 w-1/2 items-center justify-end",
    clip: "polygon(100% 0, 100% 100%, 0 50%)",
    rotate: "-rotate-90",
  },
};

function Arrow({
  label,
  direction,
  disabled,
  onClick,
}: {
  label: string;
  direction: Direction;
  disabled: boolean;
  onClick(): void;
}) {
  const { area, clip, rotate } = ARROWS[direction];
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      style={{ clipPath: clip }}
      className={`pointer-events-auto absolute flex active:bg-yellow disabled:opacity-40 ${area}`}
    >
      <ArrowIcon className={`size-6 ${rotate}`} />
    </button>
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
