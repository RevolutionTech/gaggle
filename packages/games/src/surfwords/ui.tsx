import { cleanText, type PlayerId } from "@gaggle/game-kit";
import type { GameUiProps } from "@gaggle/game-kit/client";
import { Button, TextField } from "@gaggle/game-kit/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { designOf } from "./designs.ts";
import {
  type Action,
  type BoardResult,
  boardWordIn,
  guessSchema,
  MAX_GUESS_LENGTH,
  MIN_WORDS,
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
      {view.phase === "place" && <Place {...props} />}
      {view.phase === "guess" &&
        (guessing ? (
          <Guess {...props} saved={view.yourGuesses ?? []} />
        ) : (
          <WaitForGuesses {...props} />
        ))}
      {view.phase === "over" && <Reveal {...props} />}
    </div>
  );
}

/** Shows the headline of each new screen to people who had scrolled down the last one. */
function useScrollToTop(screen: string) {
  const shown = useRef(screen);
  useEffect(() => {
    if (shown.current === screen) return;
    shown.current = screen;
    window.scrollTo(0, 0);
  }, [screen]);
}

function Place(props: Props) {
  const { view, you, online, act } = props;
  const nameOf = nameFinder(props);
  const [picked, setPicked] = useState<string | null>(null);
  const yourTurn = view.turn !== null && view.turn === you;
  // The word may have gone since it was picked.
  const word = picked !== null && yourTurn ? view.display.indexOf(picked) : -1;
  const ready = view.boards.filter((words) => words.length >= MIN_WORDS).length;
  const { lastMove } = view;

  return (
    <>
      <div className="flex flex-col gap-1 text-center">
        <Headline>{yourTurn ? "Your turn" : `${nameOf(view.turn ?? "")}'s turn`}</Headline>
        <p>
          {!yourTurn
            ? "They are adding a word to a board."
            : word === -1
              ? "Pick a word to add to a board."
              : `Now tap a board for “${picked}”.`}
        </p>
      </div>

      <ul aria-label="Words" className="flex flex-wrap justify-center gap-2">
        {view.display.map((text) => (
          <li key={text}>
            <button
              type="button"
              aria-pressed={picked === text && yourTurn}
              disabled={!yourTurn || !online}
              onClick={() => setPicked(picked === text ? null : text)}
              className="min-h-11 rounded-xl border-2 border-navy px-3 font-bold aria-pressed:bg-navy aria-pressed:text-white disabled:border-navy/40"
            >
              {text}
            </button>
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-2">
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
        <ul aria-label="Boards" className="grid grid-cols-2 gap-3">
          {view.boards.map((words, board) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a board is its position
            <li key={board} className="flex">
              <button
                type="button"
                aria-label={`Board ${board + 1}: ${words.join(", ") || "empty"}`}
                disabled={word === -1 || !online}
                onClick={() => act({ type: "place", word, board })}
                style={designOf(board)}
                className={`flex min-h-36 w-full flex-col rounded-t-[50%_4rem] rounded-b-3xl border-2 border-navy px-3 pt-9 pb-3 enabled:active:scale-98 ${word === -1 ? "" : "ring-4 ring-yellow"}`}
              >
                <span className="flex w-full grow flex-col items-center rounded-xl border-2 border-navy bg-white px-1 py-1.5">
                  <span className="font-extrabold text-xl">{board + 1}</span>
                  {words.map((text) => (
                    <span
                      key={text}
                      className={text === lastMove?.word ? "font-bold underline" : "font-medium"}
                    >
                      {text}
                    </span>
                  ))}
                  {words.length < MIN_WORDS && (
                    <span className="mt-auto text-sm">needs {MIN_WORDS - words.length} more</span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

function Guess(props: Props & { saved: readonly string[] }) {
  const { view, online, act, saved } = props;
  const [guesses, setGuesses] = useState(saved);
  const missing = guesses.filter((guess) => !guessSchema.safeParse(guess).success).length;
  const clashes = guesses.map((guess, board) => boardWordIn(guess, view.boards[board] ?? []));
  const toFix = clashes.filter((word) => word !== undefined).length;
  useSaved(guesses, saved, online, () => act({ type: "save", guesses: [...guesses] }));

  return (
    <>
      <div className="flex flex-col gap-1 text-center">
        <Headline>What links each board?</Headline>
        <p>
          Try to write the same thing as everyone else, without using any word on the board. No
          talking!
        </p>
      </div>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          act({ type: "finish", guesses: [...guesses] });
        }}
      >
        {view.boards.map((words, board) => (
          <BoardCard key={words[0] ?? board} board={board} words={words}>
            <TextField
              label={`Your guess for board ${board + 1}`}
              value={guesses[board] ?? ""}
              maxLength={MAX_GUESS_LENGTH}
              aria-invalid={clashes[board] !== undefined}
              aria-describedby={`clash-${board}`}
              onChange={(event) => setGuesses(guesses.with(board, event.target.value))}
            />
            <p id={`clash-${board}`} aria-live="polite" className="font-medium text-coral-deep">
              {clashes[board] && `You can't use “${clashes[board]}”: it's on this board.`}
            </p>
          </BoardCard>
        ))}
        <Button type="submit" disabled={!online || missing + toFix > 0}>
          {missing > 0
            ? `${missing} ${missing === 1 ? "board" : "boards"} to go`
            : toFix > 0
              ? `${toFix} ${toFix === 1 ? "guess" : "guesses"} to fix`
              : "I'm done"}
        </Button>
      </form>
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
        <Headline>{you === null ? "Guesses are coming in" : "Your guesses are in"}</Headline>
        <p>Waiting for {view.waiting.map(nameFinder(props)).join(", ")}…</p>
      </div>
      {you !== null && (
        <Button variant="secondary" disabled={!online} onClick={() => act({ type: "edit" })}>
          Change my guesses
        </Button>
      )}
      {view.boards.map((words, board) => (
        <BoardCard key={words[0] ?? board} board={board} words={words}>
          {view.yourGuesses && <p className="font-bold text-lg">“{view.yourGuesses[board]}”</p>}
        </BoardCard>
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
        <p>Two matching guesses on a board earn 1 point, three earn 2, and so on.</p>
      </div>
      {boards.map((words, board) => (
        <BoardCard
          key={words[0] ?? board}
          board={board}
          words={words}
          points={result.boards[board]?.points ?? 0}
        >
          <Groups groups={result.boards[board]?.groups ?? []} nameOf={nameFinder(props)} />
        </BoardCard>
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
          {/* Matching guesses may be spelled differently. */}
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

function BoardCard({
  board,
  words,
  points,
  children,
}: {
  board: number;
  words: readonly string[];
  points?: number;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={`Board ${board + 1}`}
      className="overflow-hidden rounded-2xl border-2 border-navy"
    >
      <div aria-hidden="true" style={designOf(board)} className="h-8 border-navy border-b-2" />
      <div className="flex flex-col gap-2 p-3">
        <h3 className="flex items-baseline justify-between gap-3 font-extrabold text-lg">
          Board {board + 1}
          {points !== undefined && (
            <span className="shrink-0">
              {points} {points === 1 ? "point" : "points"}
            </span>
          )}
        </h3>
        <p>{words.join(" · ")}</p>
        {children}
      </div>
    </section>
  );
}

function Headline({ children }: { children: ReactNode }) {
  return (
    <h2 aria-live="polite" className="text-balance font-extrabold text-2xl">
      {children}
    </h2>
  );
}

const nameFinder = (props: Props) => (id: PlayerId) =>
  props.players.find((p) => p.id === id)?.name ?? "Someone";
