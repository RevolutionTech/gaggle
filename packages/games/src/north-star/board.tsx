import type { PointerEvent, ReactNode, RefObject } from "react";
import { AsToken, GuessIcon, NorthStarIcon } from "./art.tsx";
import { type Board, isStar, SLOTS } from "./shared.ts";

export type Kind = "adjective" | "guess";

/** A card by its position in the board's list of adjectives or guesses. */
export interface CardRef {
  kind: Kind;
  index: number;
}

/** What the Guide can do with the board on their turn. */
export interface Editing {
  selected: CardRef | null;
  /** While joining two cards with tokens, those picked so far. */
  isPicked(card: CardRef): boolean;
  /** Where a dragged card would land. */
  target: { kind: Kind; slot: number } | null;
  columns: Record<Kind, RefObject<HTMLUListElement | null>>;
  onCard(card: CardRef): void;
  onSlot(kind: Kind, slot: number): void;
  dragHandlers(card: CardRef, label: string): DragHandlers;
}

export interface DragHandlers {
  onPointerDown(event: PointerEvent): void;
  onPointerMove(event: PointerEvent): void;
  onPointerUp(event: PointerEvent): void;
  onPointerCancel(): void;
}

const SLOT_HEIGHT = 36;
const SPECTRUM = { adjective: "Blue spectrum", guess: "Yellow spectrum" };
const LINE = { adjective: "bg-teal", guess: "bg-yellow" };

/** Both spectrums, side by side on the night sky. Read only without `editing`. */
export function Spectrums({
  board,
  guesses,
  editing,
}: {
  board: Board;
  guesses: readonly string[];
  editing?: Editing;
}) {
  const column = (kind: Kind, cards: { label: string; slot: number }[]) => (
    <Column kind={kind} cards={cards} board={board} editing={editing} />
  );
  const slotOf = (adjective: string) =>
    board.adjectives.find(({ word }) => word === adjective)?.slot ?? 0;
  return (
    <section
      aria-label="Spectrums"
      className="grid grid-cols-[1fr_1.75rem_1fr] rounded-2xl border-2 border-navy bg-navy p-1.5 text-center font-extrabold text-white leading-tight"
    >
      <End kind="adjective" up>
        IS
      </End>
      <NorthStarIcon className="w-7 self-center" />
      <End kind="guess" up>
        MORE RELEVANT
      </End>

      {column(
        "adjective",
        board.adjectives.map(({ word, slot }) => ({ label: word, slot })),
      )}
      <svg
        viewBox={`0 0 10 ${SLOTS}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        className="size-full"
        stroke="#ffffff"
        strokeWidth="3"
        strokeDasharray="5 5"
      >
        {board.links.map(({ adjective, guess }) => (
          <path
            key={`${guess} ${adjective}`}
            d={`M0 ${slotOf(adjective) + 0.5}L10 ${(board.guesses[guess] ?? 0) + 0.5}`}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      {column(
        "guess",
        board.guesses.map((slot, i) => ({ label: guesses[i] ?? "", slot })),
      )}

      <End kind="adjective">IS NOT</End>
      <span />
      <End kind="guess">LESS RELEVANT</End>
    </section>
  );
}

function End({ kind, up = false, children }: { kind: Kind; up?: boolean; children: ReactNode }) {
  const arrow = (
    <span aria-hidden="true" className={kind === "adjective" ? "text-teal" : "text-yellow"}>
      {up ? "▲" : "▼"}
    </span>
  );
  return (
    <p className="flex flex-col items-center justify-center text-sm">
      {!up && arrow}
      {children}
      {up && arrow}
    </p>
  );
}

function Column({
  kind,
  cards,
  board,
  editing,
}: {
  kind: Kind;
  cards: { label: string; slot: number }[];
  board: Board;
  editing: Editing | undefined;
}) {
  const taken = cards.map(({ slot }) => slot);
  const open = editing?.selected?.kind === kind;
  return (
    <ul
      ref={editing?.columns[kind]}
      aria-label={
        kind === "adjective"
          ? "Blue spectrum, from IS to IS NOT"
          : "Yellow spectrum, from more to less relevant"
      }
      style={{ height: SLOTS * SLOT_HEIGHT }}
      className="relative"
    >
      <li
        aria-hidden="true"
        className={`absolute inset-y-0 left-1/2 w-3 -translate-x-1/2 ${LINE[kind]}`}
      />
      {/* The middle, to judge positions against. */}
      <li
        aria-hidden="true"
        className="absolute inset-x-0 top-1/2 border-white/70 border-t-2 border-dashed"
      />
      {Array.from({ length: SLOTS }, (_, slot) => {
        const isTarget = editing?.target?.kind === kind && editing.target.slot === slot;
        if (!isTarget && (!open || taken.includes(slot))) return null;
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: a slot is its position.
          <li key={slot} style={slotStyle(slot)} className="absolute inset-x-0 py-0.5">
            <button
              type="button"
              aria-label={`${SPECTRUM[kind]}, place ${slot + 1} of ${SLOTS}`}
              onClick={() => editing?.onSlot(kind, slot)}
              className={`size-full rounded-lg border-2 border-white border-dashed ${isTarget ? "bg-white/70" : "bg-white/15"}`}
            />
          </li>
        );
      })}
      {cards.map(({ label, slot }, index) => (
        <li
          key={label}
          style={slotStyle(slot)}
          className="absolute inset-x-0 py-0.5 transition-[top]"
        >
          <Card
            card={{ kind, index }}
            label={label}
            slot={slot}
            tokens={board.links.flatMap((link, pair) =>
              (kind === "adjective" ? link.adjective === label : link.guess === index)
                ? [pair]
                : [],
            )}
            editing={editing}
          />
        </li>
      ))}
    </ul>
  );
}

const slotStyle = (slot: number) => ({ top: slot * SLOT_HEIGHT, height: SLOT_HEIGHT });

function Card({
  card,
  label,
  slot,
  tokens,
  editing,
}: {
  card: CardRef;
  label: string;
  slot: number;
  tokens: readonly number[];
  editing: Editing | undefined;
}) {
  const content = (
    <>
      <CardLabel card={card} label={label} />
      <span className="sr-only">
        , place {slot + 1} of {SLOTS}
      </span>
      {tokens.length > 0 && (
        <span
          className={`absolute inset-y-0 flex items-center ${card.kind === "adjective" ? "-right-3.5 flex-row-reverse" : "-left-3.5"}`}
        >
          {tokens.map((pair) => (
            <AsToken key={pair} pair={pair} className="not-first:-mx-1.5 size-6" />
          ))}
        </span>
      )}
    </>
  );
  // Keeps the text clear of the tokens, which overlap each other and the edge of the card.
  const room = tokens.length > 0 ? 4 + 12 * tokens.length : undefined;
  const style = card.kind === "adjective" ? { paddingRight: room } : { paddingLeft: room };
  const look = `relative flex size-full items-center justify-center gap-1 rounded-lg border-2 bg-white px-1.5 text-navy ${card.kind === "adjective" ? "border-teal" : "border-yellow"}`;
  if (!editing)
    return (
      <div style={style} className={look}>
        {content}
      </div>
    );
  const { selected } = editing;
  const active =
    editing.isPicked(card) || (selected?.kind === card.kind && selected.index === card.index);
  return (
    <button
      type="button"
      style={style}
      aria-pressed={active}
      onClick={() => editing.onCard(card)}
      {...editing.dragHandlers(card, label)}
      className={`${look} touch-none select-none aria-pressed:bg-yellow aria-pressed:outline-3 aria-pressed:outline-coral`}
    >
      {content}
    </button>
  );
}

/** The word, and for a guess which one it was. */
export function CardLabel({ card: { kind, index }, label }: { card: CardRef; label: string }) {
  // Guesses share their card with a number and icon, and can be longer.
  const length = label.length + (kind === "guess" ? 3 : 0);
  const size = length <= 11 ? "text-base" : length <= 13 ? "text-sm" : "text-xs";
  return (
    <>
      {kind === "guess" && (
        <span className="flex shrink-0 items-center text-xs">
          <span className="sr-only">Guess </span>
          {index + 1}
          <GuessIcon star={isStar(index)} className="size-3.5" />{" "}
        </span>
      )}
      <span className={`min-w-0 leading-none ${size}`}>{label}</span>
    </>
  );
}
