import { cleanText, type PlayerId } from "@gaggle/game-kit";
import type { GameUiProps } from "@gaggle/game-kit/client";
import { Button, HighlightFrame, TextField } from "@gaggle/game-kit/ui";
import { Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import { designOf } from "./designs.ts";
import { boardWordIn } from "./matching.ts";
import {
  type Action,
  type BoardResult,
  guessSchema,
  isOpen,
  MAX_GUESS_LENGTH,
  MIN_WORDS,
  moveNumber,
  type View,
} from "./shared.ts";

type Props = GameUiProps<View, Action>;

const SAVE_DELAY_MS = 600;

export function Surfwords(props: Props) {
  const { view, you } = props;
  const guessing = you !== null && view.waiting.includes(you);
  useScrollToTop(`${view.phase}-${guessing}`);
  return (
    <div className="flex flex-col gap-5">
      {view.phase === "over" ? (
        <Reveal {...props} />
      ) : view.phase === "place" || guessing ? (
        // One component for both phases, so that nobody is interrupted while typing.
        <Play {...props} />
      ) : (
        <WaitForGuesses {...props} />
      )}
    </div>
  );
}

/** Shows the headline of each new screen to people who had scrolled down the last one. */
function useScrollToTop(screen: string) {
  const shown = useRef(screen);
  useEffect(() => {
    if (shown.current === screen) return;
    shown.current = screen;
    // Someone in the middle of typing a name should not lose their place.
    if (document.activeElement instanceof HTMLInputElement) return;
    window.scrollTo(0, 0);
  }, [screen]);
}

function Play(props: Props) {
  const { view, you, online, act } = props;
  const saved = view.yourGuesses ?? [];
  const [guesses, setGuesses] = useState(saved);
  const [picked, setPicked] = useState<string | null>(null);
  useSaved(guesses, saved, online, () => act({ type: "save", guesses: [...guesses] }));

  const placing = view.phase === "place";
  const yourTurn = view.turn !== null && view.turn === you;
  // The word may have gone since it was picked.
  const word = picked !== null && yourTurn ? view.display.indexOf(picked) : -1;
  const clashes = guesses.map((guess, board) => boardWordIn(guess, view.boards[board] ?? []));
  const missing = guesses.filter((guess) => !guessSchema.safeParse(guess).success).length;
  const toFix = clashes.filter((clash) => clash !== undefined).length;
  const canFinish = !placing && online && missing + toFix === 0;

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (canFinish) act({ type: "finish", guesses: [...guesses] });
      }}
    >
      {placing ? (
        <PlaceHeader {...props} picked={word === -1 ? null : picked} onPick={setPicked} />
      ) : (
        <div className="flex flex-col gap-1 text-center">
          <Headline>Name every board</Headline>
          <p>
            Try to write the same thing as everyone else, without using any word on the board. No
            talking!
          </p>
        </div>
      )}

      <div className="flex flex-col gap-3">
        {view.boards.map((words, board) => {
          const open = isOpen(view.boards, board);
          const canPlace = word !== -1 && online && open;
          return (
            <Board
              // biome-ignore lint/suspicious/noArrayIndexKey: a board is its position
              key={board}
              board={board}
              highlighted={canPlace}
              className={open ? "" : "opacity-50"}
            >
              {placing && (
                // Covers the whole board. The name comes later so that it stays on top.
                <button
                  type="button"
                  aria-label={`Board ${board + 1}: ${words.join(", ") || "empty"}`}
                  disabled={!canPlace}
                  onClick={() => act({ type: "place", move: moveNumber(view.boards), word, board })}
                  className="absolute inset-0 rounded-[inherit]"
                />
              )}
              {you !== null && words.length > 0 && (
                // With a word in hand, a tap anywhere on the board places it.
                <div className={`relative ${canPlace ? "pointer-events-none" : ""}`}>
                  <TextField
                    label="Name"
                    labelPosition="beside"
                    aria-label={`Name for board ${board + 1}`}
                    value={guesses[board] ?? ""}
                    maxLength={MAX_GUESS_LENGTH}
                    aria-invalid={clashes[board] !== undefined}
                    aria-describedby={`clash-${board}`}
                    onChange={(event) => setGuesses(guesses.with(board, event.target.value))}
                  />
                  <p
                    id={`clash-${board}`}
                    aria-live="polite"
                    className="font-medium text-coral-deep"
                  >
                    {clashes[board] && `You can't use “${clashes[board]}”: it's on this board.`}
                  </p>
                </div>
              )}
              <Words words={words} last={placing ? view.lastMove?.word : undefined} />
              {placing && words.length < MIN_WORDS && (
                <p className="text-sm">
                  {open
                    ? `Needs ${MIN_WORDS - words.length} more`
                    : `Opens once board ${board} has a word`}
                </p>
              )}
            </Board>
          );
        })}
      </div>

      {!placing && (
        <Button type="submit" disabled={!canFinish}>
          {missing > 0
            ? `${missing} ${missing === 1 ? "board" : "boards"} to go`
            : toFix > 0
              ? `${toFix} ${toFix === 1 ? "name" : "names"} to fix`
              : "I'm done"}
        </Button>
      )}
    </form>
  );
}

function PlaceHeader(props: Props & { picked: string | null; onPick(word: string | null): void }) {
  const { view, you, online, picked, onPick } = props;
  const nameOf = nameFinder(props);
  const yourTurn = view.turn !== null && view.turn === you;
  const ready = view.boards.filter((words) => words.length >= MIN_WORDS).length;
  const { lastMove } = view;
  return (
    <>
      <div className="flex flex-col gap-1 text-center">
        <Headline>{yourTurn ? "Your turn" : `${nameOf(view.turn ?? "")}'s turn`}</Headline>
        <p>
          {yourTurn
            ? picked === null
              ? "Pick a word to add to a board."
              : `Now tap a board for “${picked}”.`
            : you === null
              ? "They are adding a word to a board."
              : "While you wait, you can start naming boards."}
        </p>
      </div>
      <ul aria-label="Words" className="flex flex-wrap justify-center gap-2">
        {view.display.map((text) => (
          <li key={text}>
            <button
              type="button"
              aria-pressed={picked === text}
              disabled={!yourTurn || !online}
              onClick={() => onPick(picked === text ? null : text)}
              className="min-h-11 rounded-xl border-2 border-navy px-3 font-bold aria-pressed:bg-navy aria-pressed:text-white disabled:border-navy/40"
            >
              {text}
            </button>
          </li>
        ))}
      </ul>
      <p className="text-center">
        {lastMove && (
          <span className="block">
            {lastMove.player === you ? "You" : nameOf(lastMove.player)} put “{lastMove.word}” on
            board {lastMove.board + 1}.
          </span>
        )}
        <span className="block font-medium">
          {ready} of {view.boards.length} boards have {MIN_WORDS} or more words
        </span>
      </p>
    </>
  );
}

/** Keeps the server's copy up to date shortly after typing stops, or on leaving the screen. */
function useSaved(
  guesses: readonly string[],
  saved: readonly string[],
  online: boolean,
  save: () => void,
) {
  const changed = online && guesses.some((guess, i) => cleanText(guess) !== saved[i]);
  const latest = useRef({ changed, save });
  useEffect(() => {
    latest.current = { changed, save };
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: typing more restarts the wait
  useEffect(() => {
    if (!changed) return;
    const timer = setTimeout(() => latest.current.save(), SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [changed, guesses]);
  useEffect(
    () => () => {
      if (latest.current.changed) latest.current.save();
    },
    [],
  );
}

function WaitForGuesses(props: Props) {
  const { view, you, online, act } = props;
  return (
    <>
      <div className="flex flex-col gap-1 text-center">
        <Headline>{you === null ? "Names are coming in" : "Your names are in"}</Headline>
        <p>Waiting for {view.waiting.map(nameFinder(props)).join(", ")}…</p>
      </div>
      {you !== null && (
        <Button variant="secondary" disabled={!online} onClick={() => act({ type: "edit" })}>
          Change my names
        </Button>
      )}
      {view.boards.map((words, board) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a board is its position
        <Board key={board} board={board}>
          {view.yourGuesses && <p className="font-bold text-lg">“{view.yourGuesses[board]}”</p>}
          <Words words={words} />
        </Board>
      ))}
    </>
  );
}

function Reveal(props: Props) {
  const { boards, result } = props.view;
  if (!result) {
    return (
      <div className="flex flex-col gap-1 text-center">
        <Headline>Game over</Headline>
        <p>Too many players left to finish this one.</p>
      </div>
    );
  }
  return (
    <>
      <div className="flex flex-col gap-1 text-center">
        <Headline>
          The team scored {result.score} out of {result.maxScore}
        </Headline>
        <p>Two matching names on a board earn 1 point, three earn 2, and so on.</p>
      </div>
      {boards.map((words, board) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a board is its position
        <Board key={board} board={board}>
          <div className="flex items-baseline justify-between gap-2">
            <Words words={words} />
            <Points points={result.boards[board]?.points ?? 0} />
          </div>
          <Groups groups={result.boards[board]?.groups ?? []} nameOf={nameFinder(props)} />
        </Board>
      ))}
    </>
  );
}

function Groups({
  groups,
  nameOf,
}: {
  groups: BoardResult["groups"];
  nameOf(id: PlayerId): string;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {groups.map((group) => (
        <li
          key={group[0]?.player}
          className={`rounded-xl border-2 px-3 py-1.5 ${group.length > 1 ? "border-navy bg-yellow" : "border-navy/20"}`}
        >
          {/* Matching names may be spelled differently. */}
          <p className="font-bold">
            {[...new Set(group.map(({ guess }) => guess))].map((guess) => `“${guess}”`).join(" ")}
          </p>
          <p>
            {group.length > 1 && "Match: "}
            {group.map(({ player }) => nameOf(player)).join(", ")}
          </p>
        </li>
      ))}
    </ul>
  );
}

/** A surfboard on its side, with its number at the tail and its nose on the right. */
function Board({
  board,
  highlighted = false,
  className = "",
  children,
}: {
  board: number;
  highlighted?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={`Board ${board + 1}`}
      style={designOf(board)}
      className={`relative flex items-center gap-2 rounded-l-2xl rounded-r-[3rem_min(50%,6rem)] border-2 border-navy py-2 pr-8 pl-2 ${className}`}
    >
      <span
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-navy bg-white font-extrabold text-xl"
      >
        {board + 1}
      </span>
      <div className="flex min-w-0 grow flex-col gap-1 rounded-xl border-2 border-navy bg-white px-3 py-2">
        {children}
      </div>
      {highlighted && (
        <HighlightFrame
          color="yellow"
          className="inset-0 rounded-l-[0.875rem] rounded-r-[calc(3rem-2px)_min(50%,calc(6rem-2px))] border-4"
        />
      )}
    </section>
  );
}

function Words({ words, last }: { words: readonly string[]; last?: string | undefined }) {
  if (words.length === 0) return null;
  return (
    <p className="font-medium text-lg">
      {words.map((word, i) => (
        <Fragment key={word}>
          {i > 0 && " · "}
          <span className={word === last ? "font-bold underline" : ""}>{word}</span>
        </Fragment>
      ))}
    </p>
  );
}

const Points = ({ points }: { points: number }) => (
  <p className="shrink-0 font-extrabold">
    {points} {points === 1 ? "point" : "points"}
  </p>
);

function Headline({ children }: { children: ReactNode }) {
  return (
    <h2 aria-live="polite" className="text-balance font-extrabold text-2xl">
      {children}
    </h2>
  );
}

const nameFinder = (props: Props) => (id: PlayerId) =>
  props.players.find((p) => p.id === id)?.name ?? "Someone";
