import type { GameUiProps } from "@gaggle/game-kit/client";
import { Button } from "@gaggle/game-kit/ui";
import { type PointerEvent, type ReactNode, useRef, useState } from "react";
import { AsToken } from "./art.tsx";
import { CardLabel, type CardRef, type Editing, type Kind, Spectrums } from "./board.tsx";
import { placeAt } from "./placing.ts";
import {
  type Action,
  type Board,
  cluesToPlay,
  HAND_SIZE,
  SLOTS,
  TOKEN_PAIRS,
  type View,
} from "./shared.ts";

/** How far a finger moves before a tap becomes a drag. */
const DRAG_DISTANCE = 8;

interface Drag {
  card: CardRef;
  label: string;
  startX: number;
  startY: number;
  x: number;
  y: number;
  moving: boolean;
}

/**
 * The Guide arranges a copy of the board, and everyone sees it once they finish. Give this a
 * `key` for the turn, so that the next one starts from the new board.
 */
export function GuideTurn({ view, online, act }: GameUiProps<View, Action>) {
  const hand = view.yourHand ?? [];
  const playing = view.phase === "clue";
  const newGuess = view.guesses.length - 1;
  const [board, setBoard] = useState<Board>(view.board);
  const [selected, setSelected] = useState<CardRef | null>(
    playing ? null : { kind: "guess", index: newGuess },
  );
  /** The adjective in hand that is selected. Its place in `board` is the next one free. */
  const [fromHand, setFromHand] = useState<string | null>(null);
  const [swap, setSwap] = useState<readonly string[]>([]);
  const [joining, setJoining] = useState<{ adjective?: string; guess?: number } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const justDragged = useRef(false);
  const columns = {
    adjective: useRef<HTMLUListElement>(null),
    guess: useRef<HTMLUListElement>(null),
  };

  const played = board.adjectives.slice(view.board.adjectives.length).map(({ word }) => word);
  const toPlay = playing ? cluesToPlay(view.board) - played.length : 0;
  const guessPlaced = board.guesses.length === view.guesses.length;
  const ready = toPlay === 0 && guessPlaced;
  const nextAdjective: CardRef = { kind: "adjective", index: board.adjectives.length };

  const clearSelection = () => {
    setSelected(null);
    setFromHand(null);
  };

  function place({ kind, index }: CardRef, label: string, slot: number) {
    clearSelection();
    if (kind === "guess") {
      setBoard({ ...board, guesses: placeAt(board.guesses, index, slot) });
      return;
    }
    const slots = placeAt(
      board.adjectives.map((adjective) => adjective.slot),
      index,
      slot,
    );
    const words = [...board.adjectives.map(({ word }) => word)];
    words[index] = label;
    setBoard({ ...board, adjectives: words.map((word, i) => ({ word, slot: slots[i] ?? 0 })) });
    setSwap(swap.filter((word) => word !== label));
  }

  function takeBack(word: string) {
    clearSelection();
    setSwap([]);
    setJoining(null);
    setBoard({
      ...board,
      adjectives: board.adjectives.filter((adjective) => adjective.word !== word),
      links: board.links.filter((link) => link.adjective !== word),
    });
  }

  function onHand(word: string) {
    if (tapWasDrag()) return;
    setJoining(null);
    if (played.includes(word)) takeBack(word);
    else if (toPlay === 0) {
      setSwap(swap.includes(word) ? swap.filter((other) => other !== word) : [...swap, word]);
    } else if (fromHand === word) clearSelection();
    else {
      setFromHand(word);
      setSelected(nextAdjective);
    }
  }

  function onCard(card: CardRef) {
    if (tapWasDrag()) return;
    const { kind, index } = card;
    if (joining) {
      const next =
        kind === "adjective"
          ? { ...joining, adjective: board.adjectives[index]?.word }
          : { ...joining, guess: index };
      const { adjective, guess } = next;
      if (adjective === undefined || guess === undefined) {
        setJoining(next as typeof joining);
        return;
      }
      setJoining(null);
      if (!board.links.some((link) => link.adjective === adjective && link.guess === guess)) {
        setBoard({ ...board, links: [...board.links, { adjective, guess }] });
      }
      return;
    }
    if (selected?.kind !== kind) {
      setFromHand(null);
      setSelected(card);
    } else if (selected.index === index) clearSelection();
    else onSlot(kind, slotOf(board, card));
  }

  function onSlot(kind: Kind, slot: number) {
    if (selected?.kind !== kind) return;
    place(selected, fromHand ?? board.adjectives[selected.index]?.word ?? "", slot);
  }

  /** A drag ends with a click, which must not count as a tap as well. */
  function tapWasDrag() {
    const dragged = justDragged.current;
    justDragged.current = false;
    return dragged;
  }

  function targetOf({ card: { kind }, x, y }: Drag) {
    const area = columns[kind].current?.getBoundingClientRect();
    if (!area || x < area.left || x > area.right) return null;
    // Letting go on the label at either end means the last place there.
    const margin = 40;
    if (y < area.top - margin || y > area.bottom + margin) return null;
    const slot = Math.floor(((y - area.top) / area.height) * SLOTS);
    return { kind, slot: Math.min(SLOTS - 1, Math.max(0, slot)) };
  }

  const dragHandlers: Editing["dragHandlers"] = (card, label) => ({
    onPointerDown({ clientX, clientY, isPrimary, currentTarget, pointerId }: PointerEvent) {
      if (!isPrimary) return;
      justDragged.current = false;
      currentTarget.setPointerCapture(pointerId);
      const at = { startX: clientX, startY: clientY, x: clientX, y: clientY };
      setDrag({ card, label, ...at, moving: false });
    },
    onPointerMove({ clientX: x, clientY: y }: PointerEvent) {
      if (!drag) return;
      const far = Math.hypot(x - drag.startX, y - drag.startY) > DRAG_DISTANCE;
      setDrag({ ...drag, x, y, moving: drag.moving || far });
    },
    onPointerUp() {
      setDrag(null);
      if (!drag?.moving) return;
      justDragged.current = true;
      const target = targetOf(drag);
      if (target) place(card, label, target.slot);
    },
    onPointerCancel: () => setDrag(null),
  });

  const editing: Editing = {
    selected,
    isPicked: ({ kind, index }) =>
      joining !== null &&
      (kind === "adjective"
        ? board.adjectives[index]?.word === joining.adjective
        : index === joining.guess),
    target: drag?.moving ? targetOf(drag) : null,
    columns,
    onCard,
    onSlot,
    dragHandlers,
  };

  const chip =
    "relative flex min-h-11 touch-none select-none items-center justify-center gap-1 rounded-lg border-2 border-navy bg-white px-2 py-1 font-extrabold leading-tight aria-pressed:bg-yellow aria-pressed:outline-3 aria-pressed:outline-coral";

  return (
    <>
      {/* Stays in sight while scrolling down the board. */}
      <div
        className={`${playing || !guessPlaced ? "sticky" : ""} top-0 z-10 -mx-1 flex flex-col gap-2 bg-white px-1 py-2`}
      >
        {playing ? (
          <>
            <p className="text-center font-medium">
              {toPlay > 0
                ? `Tap ${played.length > 0 ? "another" : "an"} adjective, then its place.`
                : "Tap any you want to swap for new ones."}
            </p>
            <ul aria-label="Your adjectives" className="grid grid-cols-2 gap-2">
              {hand.map((word) => {
                const onBoard = played.includes(word);
                const swapping = swap.includes(word);
                return (
                  <li key={word} className="flex">
                    <button
                      type="button"
                      aria-pressed={fromHand === word || swapping}
                      onClick={() => onHand(word)}
                      {...(!onBoard && toPlay > 0 ? dragHandlers(nextAdjective, word) : {})}
                      className={`${chip} w-full flex-col ${onBoard ? "border-dashed" : ""}`}
                    >
                      {word}
                      {onBoard && <span className="font-medium text-xs">Take back</span>}
                      {swapping && <span className="font-medium text-xs">Will be swapped</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        ) : guessPlaced ? (
          <p className="text-center font-medium">You can still move any card.</p>
        ) : (
          <>
            <p className="text-center font-medium">Tap its place on the right, or drag it.</p>
            <button
              type="button"
              aria-pressed={selected?.kind === "guess" && selected.index === newGuess}
              onClick={() => {
                if (!tapWasDrag()) setSelected({ kind: "guess", index: newGuess });
              }}
              {...dragHandlers({ kind: "guess", index: newGuess }, view.guesses[newGuess] ?? "")}
              className={`${chip} self-center px-5`}
            >
              <CardLabel
                card={{ kind: "guess", index: newGuess }}
                label={view.guesses[newGuess] ?? ""}
              />
            </button>
          </>
        )}
      </div>

      <Spectrums board={board} guesses={view.guesses} editing={editing} />

      <Links
        board={board}
        guesses={view.guesses}
        onRemove={(pair) => {
          setBoard({ ...board, links: board.links.filter((_, i) => i !== pair) });
        }}
      />
      {joining ? (
        <div className="flex flex-col gap-2 rounded-xl border-2 border-navy border-dashed p-3 text-center">
          <p aria-live="polite">
            Tap an adjective and a guess:{" "}
            <strong>
              as {joining.adjective ?? "…"} as{" "}
              {joining.guess === undefined ? "…" : view.guesses[joining.guess]}
            </strong>
          </p>
          <Button variant="secondary" onClick={() => setJoining(null)}>
            Cancel
          </Button>
        </div>
      ) : (
        board.guesses.length > 0 &&
        board.adjectives.length > 0 &&
        board.links.length < TOKEN_PAIRS && (
          <Button
            variant="secondary"
            onClick={() => {
              clearSelection();
              setJoining({});
            }}
          >
            Add “as” tokens ({TOKEN_PAIRS - board.links.length} left)
          </Button>
        )
      )}

      <Button
        disabled={!online || !ready}
        onClick={() => act({ type: "arrange", board, swap: [...swap] })}
      >
        {ready
          ? swap.length > 0
            ? `Swap ${swap.length} and finish`
            : "Finish turn"
          : playing
            ? `${toPlay} ${toPlay === 1 ? "adjective" : "adjectives"} to place`
            : "Place the guess"}
      </Button>
      {playing && toPlay === 0 && (
        <p className="-mt-2 text-center text-sm">You will draw back up to {HAND_SIZE}.</p>
      )}

      {drag?.moving && (
        <div
          style={{ left: drag.x, top: drag.y }}
          className="pointer-events-none fixed z-20 -translate-x-1/2 -translate-y-[120%] rounded-lg border-2 border-navy bg-yellow px-3 py-1 font-extrabold"
        >
          {drag.label}
        </div>
      )}
    </>
  );
}

const slotOf = (board: Board, { kind, index }: CardRef) =>
  (kind === "adjective" ? board.adjectives[index]?.slot : board.guesses[index]) ?? 0;

/** Spells out what each pair of tokens says. */
export function Links({
  board,
  guesses,
  onRemove,
}: {
  board: Board;
  guesses: readonly string[];
  onRemove?: (pair: number) => void;
}): ReactNode {
  if (board.links.length === 0) return null;
  return (
    <ul aria-label="Comparisons" className="flex flex-col gap-1">
      {board.links.map(({ adjective, guess }, pair) => (
        <li key={`${guess} ${adjective}`} className="flex items-center gap-2">
          <AsToken pair={pair} className="size-8 shrink-0" />
          <span className="min-w-0 flex-1">
            as <strong>{adjective}</strong> as <strong>{guesses[guess]}</strong>
          </span>
          {onRemove && (
            <button
              type="button"
              aria-label={`Remove “as ${adjective} as ${guesses[guess]}”`}
              onClick={() => onRemove(pair)}
              className="min-h-11 px-2 font-bold underline"
            >
              Remove
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
