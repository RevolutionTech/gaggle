import { cleanText, isSingleWord, type PlayerId } from "@gaggle/game-kit";
import type { GameUiProps } from "@gaggle/game-kit/client";
import { Button, TextField } from "@gaggle/game-kit/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Back, Box, ClueIcon, Label, MATERIAL_NAMES, Swatch, WordHint } from "./art.tsx";
import {
  type Action,
  type Box as BoxInfo,
  type BoxRef,
  type Clue,
  type ClueBox,
  type Count,
  countMaterials,
  fitsHint,
  type Hint,
  MATERIALS,
  MAX_CLUE_LENGTH,
  MAX_GUESS_LENGTH,
  MAX_STRIKES,
  type Material,
  type Seat,
  sameWord,
  type Tally,
  type View,
  wrongWords,
} from "./shared.ts";

type Props = GameUiProps<View, Action>;

interface Draft {
  word: string;
  /** Each with the word that it had when tapped. */
  boxes: readonly ClueBox[];
}
const EMPTY_DRAFT: Draft = { word: "", boxes: [] };

/** A guess being typed for one of your own boxes. */
interface Attempt {
  text: string;
  /** How many words the box had solved, which tells one of its words from the next. */
  wordNumber: number;
}

interface Guesser {
  open: Material | null;
  setOpen(material: Material | null): void;
  attempts: Partial<Record<Material, Attempt>>;
  setAttempt(material: Material, attempt: Attempt): void;
}

export function TakeAGander(props: Props) {
  const { view, you } = props;
  // Kept here so that a clue in the making survives someone else giving theirs first.
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  // Kept here too, so that typed guesses survive other players' moves.
  const [open, setOpen] = useState<Material | null>(null);
  const [attempts, setAttempts] = useState<Guesser["attempts"]>({});
  const guesser: Guesser = {
    open,
    setOpen,
    attempts,
    setAttempt: (material, attempt) => setAttempts({ ...attempts, [material]: attempt }),
  };
  const picking = view.phase === "pick" ? view.clues.at(-1) : undefined;
  const yoursIsOut = picking !== undefined && picking.giver === you;
  useEffect(() => {
    if (yoursIsOut) setDraft(EMPTY_DRAFT);
  }, [yoursIsOut]);
  useScrollToTop(`${view.phase}-${view.clues.length}`);

  return (
    <div className="flex flex-col gap-5">
      <Status {...props} />
      {picking ? (
        <Picking key={view.clues.length} {...props} clue={picking} />
      ) : view.phase === "clue" ? (
        <Giving {...props} draft={draft} setDraft={setDraft} guesser={guesser} />
      ) : view.phase === "guess" ? (
        <Guessing {...props} guesser={guesser} />
      ) : (
        <Results {...props} />
      )}
      <ClueLog {...props} />
    </div>
  );
}

/** The counts that the team shares, and what the latest guesses found. */
function Status(props: Props) {
  const { view, you } = props;
  const nameOf = nameFinder(props);
  const giving = view.phase === "clue" || view.phase === "pick";
  const cluesLeft = view.seats.reduce((sum, seat) => sum + seat.ownClues, view.sharedClues);
  const latest = view.guesses
    .map((guess, i) => ({
      ...guess,
      number: i,
      strike: view.guesses.slice(0, i + 1).filter(({ right }) => !right).length,
    }))
    .filter(({ cluesBefore }) => cluesBefore === view.clues.length)
    .reverse();

  return (
    <div className="flex flex-col gap-2 text-center">
      {view.phase !== "over" && (
        <p className="flex flex-wrap items-center justify-center gap-x-4 font-bold">
          {giving && (
            <span className="flex items-center gap-1">
              <ClueIcon />
              <span aria-hidden="true">{view.sharedClues} shared</span>
              <span className="sr-only">
                {view.sharedClues} shared {view.sharedClues === 1 ? "clue" : "clues"} left
              </span>
            </span>
          )}
          <span>Score: {view.score}</span>
          <span>
            Strikes: {view.strikes} of {MAX_STRIKES}
          </span>
        </p>
      )}
      {view.phase === "pick" && cluesLeft === 0 && (
        <p className="font-medium">This is the last clue</p>
      )}
      {view.phase === "clue" && cluesLeft === 1 && (
        <p className="font-medium">The next clue is the last one</p>
      )}
      <ul aria-label="Latest guesses" aria-live="polite" className="flex flex-col gap-1">
        {latest.map(({ number, player, material, word, right, strike }) => (
          <li key={number} className="rounded-xl border-2 border-navy px-3 py-1">
            {player === you ? "You" : nameOf(player)} guessed <strong>{word}</strong> for{" "}
            {MATERIAL_NAMES[material].toLowerCase()}:{" "}
            <strong className="whitespace-nowrap">
              {right ? "✓ right! +1" : `✗ wrong, strike ${strike}`}
            </strong>
          </li>
        ))}
      </ul>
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

/** Nobody has a turn: whoever thinks of a good clue first gives it. */
function Giving(props: Props & { draft: Draft; setDraft(draft: Draft): void; guesser: Guesser }) {
  const { view, you, online, act, draft, setDraft, guesser } = props;
  const nameOf = nameFinder(props);
  const yours = view.seats.find(({ player }) => player === you);
  const others = view.seats.filter(({ player }) => player !== you);
  const canGive = yours !== undefined && yours.ownClues + view.sharedClues > 0;
  const holders = view.seats.filter(({ ownClues }) => ownClues > 0);
  const word = cleanText(draft.word);
  // A player may have left, or a label changed, since its box was tapped.
  const boxes = draft.boxes.filter((ref) =>
    others.some(
      (seat) => seat.player === ref.player && seat.boxes.some((box) => box.word === ref.word),
    ),
  );
  const isTapped = (ref: BoxRef) => boxes.some((box) => isSame(box, ref));
  const toggle = (ref: ClueBox) =>
    setDraft({
      ...draft,
      boxes: isTapped(ref) ? boxes.filter((c) => !isSame(c, ref)) : [...boxes, ref],
    });
  const onLabel = others.some((seat) =>
    seat.boxes.some((box) => box.word !== null && sameWord(box.word, word)),
  );
  const problem =
    word === ""
      ? null
      : !isSingleWord(word)
        ? "A clue is a single word."
        : onLabel
          ? "That word is on a label you can see."
          : null;
  const ready = word !== "" && problem === null && boxes.length > 0;

  return (
    <>
      <Intro title={canGive ? "Who has a clue?" : "Waiting for a clue"}>
        {canGive
          ? "Anyone with a clue can go next."
          : view.sharedClues > 0
            ? "Anyone who is playing can give the next one."
            : `${joinNames(
                holders.map(({ player }) => nameOf(player)),
                "or",
              )} can give the next one.`}
      </Intro>
      <LastClue {...props} />
      <Market {...props} isMarked={isTapped} onTap={canGive ? toggle : undefined}>
        {canGive && "Tap every box that your clue is about."}
      </Market>
      {canGive && (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (ready && online)
              act({
                type: "clue",
                word,
                boxes: boxes.map(({ player, material }) => ({ player, material })),
              });
          }}
        >
          <TextField
            label="Your one-word clue"
            value={draft.word}
            maxLength={MAX_CLUE_LENGTH}
            onChange={(event) => setDraft({ ...draft, word: event.target.value })}
          />
          {problem && (
            <p role="alert" className="font-medium text-coral-deep">
              {problem}
            </p>
          )}
          {boxes.length > 0 && (
            <p className="text-center">
              Everyone will be told: <strong>{countsText(countMaterials(boxes))}</strong>
            </p>
          )}
          <Button type="submit" disabled={!online || !ready}>
            {boxes.length === 0
              ? "Tap the boxes it fits"
              : word === ""
                ? "Type a clue"
                : `Give clue for ${boxes.length} ${boxes.length === 1 ? "box" : "boxes"}`}
          </Button>
        </form>
      )}
      <YourBoxes {...props} guesser={guesser} />
    </>
  );
}

function Picking(props: Props & { clue: Clue }) {
  const { view, you, online, act, clue } = props;
  const [picked, setPicked] = useState<readonly Material[]>(view.yourPicks ?? []);
  const nameOf = nameFinder(props);
  const yours = view.seats.find(({ player }) => player === you);
  const isGiver = clue.giver === you;
  const deciding = you !== null && view.waiting.includes(you);
  const inClue = clue.counts.map(({ material }) => material);
  const possible = yours?.boxes.some(({ material }) => inClue.includes(material)) ?? false;
  const chosen = deciding ? picked : (view.yourPicks ?? []);

  return (
    <>
      <div
        aria-live="polite"
        className="rounded-2xl border-2 border-navy bg-yellow px-4 py-3 text-center"
      >
        <p>{isGiver ? "Your clue" : `${nameOf(clue.giver)}'s clue`}</p>
        <h2 className="font-extrabold text-3xl">{clue.word}</h2>
        <ul aria-label="Boxes in this clue" className="mt-2 flex flex-wrap justify-center gap-2">
          {clue.counts.map((entry) => (
            <li
              key={entry.material}
              className="flex items-center gap-2 rounded-full border-2 border-navy bg-white px-3 py-1 font-bold"
            >
              <Swatch material={entry.material} className="size-5 shrink-0" />
              {countsText([entry])}
            </li>
          ))}
        </ul>
      </div>
      {deciding ? (
        <p className="-my-2 text-center font-medium">
          Is it about any of your boxes? Tap each one it fits.
        </p>
      ) : (
        <p className="-my-2 text-center">
          {!isGiver && yours && !possible && "None of your boxes are made of these. "}
          Waiting for {joinNames(view.waiting.map(nameOf))}…
        </p>
      )}
      {!isGiver && yours && (
        <>
          <YourBoxes
            {...props}
            picked={chosen}
            inClue={inClue}
            onTap={
              deciding
                ? (material) =>
                    setPicked(
                      picked.includes(material)
                        ? picked.filter((other) => other !== material)
                        : [...picked, material],
                    )
                : undefined
            }
          />
          {deciding ? (
            <Button
              disabled={!online}
              onClick={() => act({ type: "pick", materials: [...picked] })}
            >
              {picked.length === 0
                ? "It's about none of mine"
                : `Pick ${joinNames(picked.map((material) => MATERIAL_NAMES[material].toLowerCase()))}`}
            </Button>
          ) : (
            possible && (
              <Button variant="secondary" disabled={!online} onClick={() => act({ type: "edit" })}>
                Change my answer
              </Button>
            )
          )}
        </>
      )}
      <Market
        {...props}
        without={isGiver ? undefined : clue.giver}
        isMarked={(ref) => clue.boxes?.some((box) => isSame(box, ref)) ?? false}
      />
      {isGiver ? (
        <YourBoxes {...props} note="You gave this clue, so it is not about these." />
      ) : (
        <GiverBoxes {...props} giver={clue.giver} />
      )}
    </>
  );
}

/** The clue is never about its giver's boxes, so they are set apart from the ones to weigh up. */
function GiverBoxes({ giver, ...props }: Props & { giver: PlayerId }) {
  const nameOf = nameFinder(props);
  const seat = props.view.seats.find(({ player }) => player === giver);
  if (!seat) return null;
  const name = nameOf(giver);
  return (
    <section
      aria-label={`${name}'s boxes`}
      className="flex flex-col gap-2 rounded-2xl border-2 border-navy border-dashed px-3 py-2 text-sm"
    >
      <SeatHeading {...props} seat={seat} title={`${name}'s boxes`} />
      <p>{name} gave this clue, so it is not about these.</p>
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {seat.boxes.map((box) => (
          <li key={box.material} className="flex items-center gap-1">
            <Swatch material={box.material} className="size-4 shrink-0" />
            {MATERIAL_NAMES[box.material]}:{" "}
            {box.hint ? <WordHint hint={box.hint} /> : <strong>{box.word}</strong>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function SeatHeading({
  seat,
  title,
  view,
}: Props & {
  seat: Seat;
  title: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <h4 className="min-w-0 font-bold">{title}</h4>
      {(view.phase === "clue" || view.phase === "pick") && (
        <p className="flex shrink-0 items-center gap-1 font-bold">
          <ClueIcon />
          <span aria-hidden="true">{seat.ownClues}</span>
          <span className="sr-only">
            {seat.ownClues} own {seat.ownClues === 1 ? "clue" : "clues"} left
          </span>
        </p>
      )}
    </div>
  );
}

function Guessing(props: Props & { guesser: Guesser }) {
  const { view, you, online, act, guesser } = props;
  const nameOf = nameFinder(props);
  const yours = view.seats.find(({ player }) => player === you);
  const unsolved = yours?.boxes.some(({ solved }) => !solved) ?? false;
  const deciding = you !== null && view.waiting.includes(you);

  return (
    <>
      <Intro title="Last guesses">
        {deciding
          ? "Tap a box to guess its word. One guess at a time!"
          : yours && !unsolved
            ? "All your words are solved."
            : "The clues have run out."}{" "}
        Still guessing: {joinNames(view.waiting.map((id) => (id === you ? "you" : nameOf(id))))}.
      </Intro>
      <YourBoxes {...props} guesser={deciding ? guesser : undefined} />
      {deciding ? (
        <Button disabled={!online} onClick={() => act({ type: "done" })}>
          I'm done guessing
        </Button>
      ) : (
        yours &&
        unsolved && (
          <Button variant="secondary" disabled={!online} onClick={() => act({ type: "edit" })}>
            Keep guessing
          </Button>
        )
      )}
      <Market {...props} isMarked={() => false} />
    </>
  );
}

function Results(props: Props) {
  const { view, you } = props;
  const nameOf = nameFinder(props);
  if (view.cutShort) {
    return <Intro title="Game over">Too many players left to finish this one.</Intro>;
  }
  const solved = view.guesses.filter(({ right }) => right);
  // Someone who left may still have solved words.
  const players = new Set([
    ...view.seats.map(({ player }) => player),
    ...solved.map(({ player }) => player),
  ]);
  return (
    <>
      <Intro title={`You scored ${view.score} ${view.score === 1 ? "point" : "points"}!`}>
        {view.strikes >= MAX_STRIKES
          ? `${MAX_STRIKES} strikes ended the game.`
          : "Everyone has finished guessing."}
      </Intro>
      <ul aria-label="Answers" className="flex flex-col gap-4">
        {[...players].map((player) => {
          const unsolved =
            view.seats.find((seat) => seat.player === player)?.boxes.filter((box) => !box.solved) ??
            [];
          const answers = [...solved.filter((guess) => guess.player === player), ...unsolved].sort(
            (a, b) => MATERIALS.indexOf(a.material) - MATERIALS.indexOf(b.material),
          );
          return (
            <li key={player} className="flex flex-col gap-1">
              <h3 className="font-bold">
                {nameOf(player)}
                {player === you && " (you)"}
              </h3>
              <div className="grid grid-cols-2 gap-3">
                {answers.map((answer) => (
                  <Answer
                    key={answer.word}
                    material={answer.material}
                    word={answer.word}
                    verdict={"player" in answer ? "✓ Solved" : "✗ Not solved"}
                  />
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Answer({
  material,
  word,
  verdict,
}: {
  material: Material;
  word: string | null;
  verdict: string;
}) {
  return (
    <Box material={material}>
      <Label material={material}>{word}</Label>
      <strong className="rounded bg-white px-1 text-center text-sm">{verdict}</strong>
    </Box>
  );
}

/** Everyone else's boxes, with their labels showing. */
function Market({
  isMarked,
  onTap,
  without,
  children,
  ...props
}: Props & {
  isMarked(ref: BoxRef): boolean;
  onTap?: ((box: ClueBox) => void) | undefined;
  /** A player whose boxes are shown elsewhere. */
  without?: PlayerId | undefined;
  children?: ReactNode;
}) {
  const { view, you } = props;
  const nameOf = nameFinder(props);
  const stall = ({ player, boxes }: Seat) =>
    boxes.map((box) => {
      const { material, word, solved } = box;
      const marked = isMarked({ player, material });
      const crate = (
        <Box key={material} material={material} selected={marked}>
          {word === null ? (
            <Back material={material}>{box.hint && <WordHint hint={box.hint} />}</Back>
          ) : (
            <Label material={material}>
              {marked && "✓ "}
              {word}
            </Label>
          )}
          {solved && <span className="rounded bg-white px-1 text-center text-sm">✓ Solved</span>}
        </Box>
      );
      return onTap && word !== null && !solved ? (
        <button
          key={material}
          type="button"
          aria-pressed={marked}
          onClick={() => onTap({ player, material, word })}
          className="h-full"
        >
          {crate}
        </button>
      ) : (
        crate
      );
    });
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-bold text-xl">{you === null ? "The market" : "Everyone else's"}</h3>
      {children && <p>{children}</p>}
      {you === null && <p>The words stay hidden from anyone watching until the end.</p>}
      <ul aria-label="Market" className="flex flex-col gap-3">
        {view.seats
          .filter(({ player }) => player !== you && player !== without)
          .map((seat) => (
            <li key={seat.player} className="flex flex-col gap-0.5">
              <SeatHeading {...props} seat={seat} title={nameOf(seat.player)} />
              <div className="grid grid-cols-2 gap-3">{stall(seat)}</div>
            </li>
          ))}
      </ul>
    </section>
  );
}

function YourBoxes({
  picked = [],
  inClue,
  onTap,
  guesser,
  note,
  ...props
}: Props & {
  picked?: readonly Material[];
  /** While picking, the materials in the clue. The others cannot be picked. */
  inClue?: readonly Material[];
  onTap?: ((material: Material) => void) | undefined;
  /** Given while you may guess your words. */
  guesser?: Guesser | undefined;
  note?: string;
}) {
  const { view, you } = props;
  const seat = view.seats.find(({ player }) => player === you);
  if (!seat) return null;
  const guessing = seat.boxes.find(({ material, solved }) => material === guesser?.open && !solved);
  return (
    <section className="flex flex-col gap-2">
      <SeatHeading {...props} seat={seat} title="Your boxes" />
      {note && <p className="text-sm">{note}</p>}
      {guesser && view.phase === "clue" && (
        <p className="text-sm">Know a word? Tap its box to guess it.</p>
      )}
      <ul aria-label="Your boxes" className="grid grid-cols-2 gap-3">
        {seat.boxes.map((box) => {
          const { material, solved } = box;
          const isPicked = picked.includes(material);
          const isOut = inClue !== undefined && (solved || !inClue.includes(material));
          const isOpen = guessing?.material === material;
          const crate = (
            <Box material={material} selected={isPicked || isOpen}>
              {box.hint ? (
                <Back material={material}>
                  <WordHint hint={box.hint} />
                  {isOut && (
                    <span className="rounded-full bg-white px-3 text-sm">Not in this clue</span>
                  )}
                  {isPicked && <strong className="rounded-full bg-white px-3">✓ Picked</strong>}
                </Back>
              ) : (
                <>
                  <Label material={material}>{box.word}</Label>
                  <span className="rounded bg-white px-1 text-center text-sm">✓ Solved</span>
                </>
              )}
              <Notes {...props} box={box} />
            </Box>
          );
          const tap =
            onTap && !isOut
              ? () => onTap(material)
              : guesser && !solved
                ? () => guesser.setOpen(isOpen ? null : material)
                : undefined;
          return (
            <li key={material}>
              {tap ? (
                <button
                  type="button"
                  aria-pressed={isPicked || isOpen}
                  onClick={tap}
                  className="h-full w-full"
                >
                  {crate}
                </button>
              ) : (
                crate
              )}
            </li>
          );
        })}
      </ul>
      {guesser && guessing && (
        <GuessForm key={guessing.material} {...props} box={guessing} guesser={guesser} />
      )}
    </section>
  );
}

function GuessForm({
  box: { material, hint },
  guesser,
  ...props
}: Props & { box: BoxInfo; guesser: Guesser }) {
  const { view, you, online, act } = props;
  if (you === null || hint === null) return null;
  const wordNumber = view.guesses.filter(
    (guess) => guess.right && guess.player === you && guess.material === material,
  ).length;
  const attempt = guesser.attempts[material];
  const text = attempt?.wordNumber === wordNumber ? attempt.text : "";
  const word = cleanText(text);
  const problem =
    word === "" ? null : guessProblem(word, hint, wrongWords(view.guesses, you, material));
  const ready = word !== "" && problem === null;
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && online) act({ type: "guess", material, word });
      }}
    >
      <TextField
        label={`Guess your ${MATERIAL_NAMES[material].toLowerCase()} word`}
        value={text}
        maxLength={MAX_GUESS_LENGTH}
        onChange={(event) => guesser.setAttempt(material, { text: event.target.value, wordNumber })}
      />
      <p aria-live="polite" className="font-medium text-coral-deep empty:hidden">
        {problem}
      </p>
      <p className="text-sm">A wrong guess costs a strike.</p>
      <Button type="submit" disabled={!online || !ready}>
        Guess
      </Button>
    </form>
  );
}

function guessProblem(word: string, hint: Hint, tried: readonly string[]) {
  if (word.charAt(0).toUpperCase() !== hint.first) return `It starts with ${hint.first}.`;
  if (!fitsHint(word, hint)) return `It needs ${hint.length} letters.`;
  if (tried.some((other) => sameWord(other, word))) return "You already tried that.";
  return null;
}

/** What has been learned about the word that your box has now. */
function Notes({ view, you, box }: Props & { box: BoxInfo }) {
  const { material, labelledAt, solved } = box;
  if (you === null || solved) return null;
  const notes = view.clues.slice(labelledAt).flatMap(({ word, tallies }, i) => {
    const tally = tallies?.find((entry) => entry.material === material);
    const verdict = tally && verdictFor(tally, you);
    return verdict ? [{ word, key: i, ...verdict }] : [];
  });
  const wrong = wrongWords(view.guesses, you, material);
  if (notes.length === 0 && wrong.length === 0) return null;
  return (
    <span className="flex flex-col rounded bg-white px-1.5 py-0.5 text-left text-sm">
      {notes.map(({ key, word, mark, means }) => (
        <span key={key}>
          <strong>{mark}</strong> {word}: {means}
        </span>
      ))}
      {wrong.map((word) => (
        <span key={word}>
          <strong>✗</strong> Not {word}
        </span>
      ))}
    </span>
  );
}

/** What a clue's tally says about your box of that material, if anything. */
function verdictFor({ pickers, right, passers, missed }: Tally, you: PlayerId) {
  if (pickers.includes(you)) {
    if (right === pickers.length) return { mark: "✓", means: "yes" };
    if (right === 0) return { mark: "✗", means: "no" };
    return { mark: "?", means: `${right} of ${pickers.length} right` };
  }
  if (!passers.includes(you) || missed === 0) return null;
  if (missed === passers.length) return { mark: "✓", means: "not picked, but yes" };
  return { mark: "?", means: `not picked, ${missed} of ${passers.length} missed` };
}

function LastClue(props: Props) {
  const clue = props.view.clues.at(-1);
  if (!clue) return null;
  return (
    <section
      aria-label="Last clue"
      className="flex flex-col gap-1 rounded-2xl border-2 border-navy px-4 py-3"
    >
      <ClueResult {...props} clue={clue} />
    </section>
  );
}

function ClueLog(props: Props) {
  const { view } = props;
  const finished = view.clues.filter(({ tallies }) => tallies !== null);
  // The latest is already shown on its own while someone thinks of the next.
  const earlier = view.phase === "clue" ? finished.slice(0, -1) : finished;
  if (earlier.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-bold text-xl">{view.phase === "clue" ? "Earlier clues" : "Clues"}</h3>
      <ol aria-label="Clues" className="flex flex-col">
        {earlier.toReversed().map((clue, i) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: counts from the oldest, so it never changes
            key={earlier.length - i}
            className="flex flex-col gap-1 border-navy/20 border-b-2 py-2 last:border-b-0"
          >
            <ClueResult {...props} clue={clue} />
          </li>
        ))}
      </ol>
    </section>
  );
}

function ClueResult({ clue, ...props }: Props & { clue: Clue }) {
  const { you } = props;
  const nameOf = nameFinder(props);
  const name = (id: PlayerId) => (id === you ? "You" : nameOf(id));
  return (
    <>
      <p>
        <strong className="text-lg">{clue.word}</strong> ({countsText(clue.counts)}) from{" "}
        {clue.giver === you ? "you" : nameOf(clue.giver)}
      </p>
      {clue.tallies?.map(({ material, pickers, right, passers, missed }) => (
        <p key={material} className="flex items-center gap-2">
          <Swatch material={material} className="size-6 shrink-0" />
          <span className="min-w-0">
            {pickers.length > 0 ? (
              <>
                <strong>
                  {MATERIAL_NAMES[material]}: {right} of {pickers.length} right
                </strong>{" "}
                ({pickers.map(name).join(", ")})
              </>
            ) : (
              `${MATERIAL_NAMES[material]}: nobody picked it`
            )}
            {missed > 0 &&
              `. ${missed} missed (${joinNames(
                passers.map(name),
                missed === passers.length ? "and" : "or",
              )})`}
          </span>
        </p>
      ))}
      {clue.boxes && (
        <p className="text-sm">It was about {joinNames(clue.boxes.map(({ word }) => word))}.</p>
      )}
    </>
  );
}

function Intro({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div aria-live="polite" className="flex flex-col gap-1 text-center">
      <h2 className="text-balance font-extrabold text-2xl">{title}</h2>
      <p>{children}</p>
    </div>
  );
}

/** Says a clue's materials, such as "1 metal, 2 wood". */
const countsText = (counts: readonly Count[]) =>
  counts
    .map(({ material, count }) => `${count} ${MATERIAL_NAMES[material].toLowerCase()}`)
    .join(", ");

const isSame = (a: BoxRef, b: BoxRef) => a.player === b.player && a.material === b.material;

const joinNames = (names: readonly string[], word = "and") =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} ${word} ${names.at(-1)}`;

const nameFinder = (props: Props) => (id: PlayerId) =>
  props.players.find((p) => p.id === id)?.name ?? "Someone";
