import { cleanText, isSingleWord, type PlayerId } from "@gaggle/game-kit";
import type { GameUiProps } from "@gaggle/game-kit/client";
import { Button, TextField } from "@gaggle/game-kit/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Back, Box, Label, MATERIAL_NAMES, Swatch } from "./art.tsx";
import {
  type Action,
  type Box as BoxInfo,
  type BoxRef,
  type Clue,
  type Count,
  countMaterials,
  MAX_CLUE_LENGTH,
  type Material,
  type Seat,
  sameWord,
  type View,
} from "./shared.ts";

type Props = GameUiProps<View, Action>;

interface Draft {
  word: string;
  boxes: readonly BoxRef[];
}
const EMPTY_DRAFT: Draft = { word: "", boxes: [] };

export function TakeAGander(props: Props) {
  const { view, you } = props;
  // Kept here so that a clue in the making survives someone else giving theirs first.
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const picking = view.phase === "pick" ? view.clues.at(-1) : undefined;
  const yoursIsOut = picking !== undefined && picking.giver === you;
  useEffect(() => {
    if (yoursIsOut) setDraft(EMPTY_DRAFT);
  }, [yoursIsOut]);
  useScrollToTop(`${view.phase}-${view.clues.length}`);

  const cluesLeft = view.seats.reduce((sum, seat) => sum + seat.ownClues, view.sharedClues);
  return (
    <div className="flex flex-col gap-5">
      {(view.phase === "clue" || view.phase === "pick") && (
        <p className="-mb-3 text-center font-medium">
          {cluesLeft === 0
            ? "This is the last clue"
            : `${cluesLeft} ${cluesLeft === 1 ? "clue" : "clues"} left to give`}
        </p>
      )}
      {picking ? (
        <Picking key={view.clues.length} {...props} clue={picking} />
      ) : view.phase === "clue" ? (
        <Giving {...props} draft={draft} setDraft={setDraft} />
      ) : view.phase === "guess" ? (
        <Guessing {...props} />
      ) : (
        <Results {...props} />
      )}
      <ClueLog {...props} />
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
function Giving(props: Props & { draft: Draft; setDraft(draft: Draft): void }) {
  const { view, you, online, act, draft, setDraft } = props;
  const nameOf = nameFinder(props);
  const yours = view.seats.find(({ player }) => player === you);
  const others = view.seats.filter(({ player }) => player !== you);
  const canGive = yours !== undefined && yours.ownClues + view.sharedClues > 0;
  const holders = view.seats.filter(({ ownClues }) => ownClues > 0);
  const word = cleanText(draft.word);
  // Someone may have left since their box was tapped.
  const boxes = draft.boxes.filter((ref) => others.some(({ player }) => player === ref.player));
  const isTapped = (ref: BoxRef) => boxes.some((box) => isSame(box, ref));
  const toggle = (ref: BoxRef) =>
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
          ? `Anyone with a clue can go next. You can use ${cluesText(yours.ownClues, view.sharedClues)}.`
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
            if (ready && online) act({ type: "clue", word, boxes });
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
      <YourBoxes {...props} />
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
      <Market {...props} isMarked={(ref) => clue.boxes?.some((box) => isSame(box, ref)) ?? false} />
      {isGiver && <YourBoxes {...props} />}
    </>
  );
}

function Guessing(props: Props) {
  const { view, you, online, act } = props;
  const nameOf = nameFinder(props);
  const boxes = view.seats.find(({ player }) => player === you)?.boxes ?? [];
  const [words, setWords] = useState<readonly (string | null)[]>(
    view.yourGuess ?? boxes.map(() => null),
  );
  const [open, setOpen] = useState(0);
  const deciding = you !== null && view.waiting.includes(you);
  const shown = deciding ? words : (view.yourGuess ?? []);
  const guess = words.filter((word) => word !== null);

  function choose(word: string) {
    const next = words.map((other, i) =>
      i === open ? (other === word ? null : word) : other === word ? null : other,
    );
    setWords(next);
    const empty = next.indexOf(null);
    if (next[open] !== null && empty !== -1) setOpen(empty);
  }

  return (
    <>
      <Intro title={deciding ? "What do your labels say?" : "Everyone is guessing"}>
        {deciding
          ? `Tap a box, then its word. ${boxes.length} of these words are yours.`
          : `Waiting for ${joinNames(view.waiting.map(nameOf))}…`}
      </Intro>
      {you !== null && (
        <ul aria-label="Your boxes" className="grid grid-cols-2 gap-3">
          {boxes.map(({ material }, i) => (
            <li key={material}>
              <button
                type="button"
                aria-pressed={deciding && open === i}
                disabled={!deciding}
                onClick={() => setOpen(i)}
                className="h-full w-full"
              >
                <Box material={material} selected={deciding && open === i}>
                  <Label material={material}>{shown[i] ?? "?"}</Label>
                  <Notes {...props} material={material} />
                </Box>
              </button>
            </li>
          ))}
        </ul>
      )}
      {deciding && (
        <>
          <ul aria-label="Words" className="grid grid-cols-2 gap-2">
            {view.yourOptions?.map((word) => {
              const box = boxes[words.indexOf(word)];
              return (
                <li key={word}>
                  <button
                    type="button"
                    aria-pressed={box !== undefined}
                    onClick={() => choose(word)}
                    className="flex min-h-11 w-full items-center justify-center gap-1 rounded-xl border-2 border-navy px-1 font-bold aria-pressed:bg-yellow"
                  >
                    {box && <Swatch material={box.material} className="size-5 shrink-0" />}
                    <span className="min-w-0">{word}</span>
                    {box && <span className="sr-only">, on {MATERIAL_NAMES[box.material]}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          <Button
            disabled={!online || guess.length < boxes.length}
            onClick={() => act({ type: "guess", words: guess })}
          >
            {guess.length < boxes.length
              ? `Choose ${boxes.length - guess.length} more`
              : "Lock in my guess"}
          </Button>
        </>
      )}
      {you !== null && !deciding && (
        <Button variant="secondary" disabled={!online} onClick={() => act({ type: "edit" })}>
          Change my guess
        </Button>
      )}
    </>
  );
}

function Results(props: Props) {
  const { view, you } = props;
  const nameOf = nameFinder(props);
  if (view.cutShort) {
    return <Intro title="Game over">Too many players left to finish this one.</Intro>;
  }
  const all = view.seats.flatMap(({ boxes }) => boxes);
  const right = all.filter(isRight).length;
  return (
    <>
      <Intro title={`You scored ${right} out of ${all.length}!`}>
        {right === all.length
          ? "Every label right. The whole market is honking!"
          : "One point for each label that its owner got right."}
      </Intro>
      <ul aria-label="Answers" className="flex flex-col gap-4">
        {view.seats.map(({ player, boxes }) => (
          <li key={player} className="flex flex-col gap-1">
            <h3 className="font-bold">
              {nameOf(player)}
              {player === you && " (you)"}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              {boxes.map((box) => (
                <Box key={box.material} material={box.material}>
                  <Label material={box.material}>{box.word}</Label>
                  <span className="rounded bg-white px-1 text-center text-sm">
                    {isRight(box) ? <strong>✓ Right</strong> : `✗ Guessed ${box.guess}`}
                  </span>
                </Box>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

const isRight = ({ word, guess }: BoxInfo) => word !== null && word === guess;

/** Everyone else's boxes, with their labels showing. */
function Market({
  isMarked,
  onTap,
  children,
  ...props
}: Props & {
  isMarked(ref: BoxRef): boolean;
  onTap?: ((ref: BoxRef) => void) | undefined;
  children?: ReactNode;
}) {
  const { view, you } = props;
  const nameOf = nameFinder(props);
  const stall = ({ player, boxes }: Seat) =>
    boxes.map((box) => {
      const ref = { player, material: box.material };
      const marked = isMarked(ref);
      const crate = (
        <Box key={box.material} material={box.material} selected={marked}>
          {box.word === null ? (
            <Back material={box.material} />
          ) : (
            <Label material={box.material}>
              {marked && "✓ "}
              {box.word}
            </Label>
          )}
        </Box>
      );
      return onTap ? (
        <button
          key={box.material}
          type="button"
          aria-pressed={marked}
          onClick={() => onTap(ref)}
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
      {you === null && <p>The labels stay hidden from anyone watching until the end.</p>}
      <ul aria-label="Market" className="flex flex-col gap-3">
        {view.seats
          .filter(({ player }) => player !== you)
          .map((seat) => (
            <li key={seat.player} className="flex flex-col gap-0.5">
              <p className="font-medium">
                {nameOf(seat.player)}
                {view.phase === "clue" && (
                  <span className="text-sm">
                    {" "}
                    · {seat.ownClues} own {seat.ownClues === 1 ? "clue" : "clues"} left
                  </span>
                )}
              </p>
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
  ...props
}: Props & {
  picked?: readonly Material[];
  /** While picking, the materials in the clue. The others cannot be picked. */
  inClue?: readonly Material[];
  onTap?: ((material: Material) => void) | undefined;
}) {
  const { view, you } = props;
  const seat = view.seats.find(({ player }) => player === you);
  if (!seat) return null;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-bold text-xl">Your boxes</h3>
      <ul aria-label="Your boxes" className="grid grid-cols-2 gap-3">
        {seat.boxes.map(({ material }) => {
          const isPicked = picked.includes(material);
          const isOut = inClue !== undefined && !inClue.includes(material);
          const crate = (
            <Box material={material} selected={isPicked}>
              <Back material={material}>
                {isOut && (
                  <span className="rounded-full bg-white px-3 text-sm">Not in this clue</span>
                )}
                {isPicked && <strong className="rounded-full bg-white px-3">✓ Picked</strong>}
              </Back>
              <Notes {...props} material={material} />
            </Box>
          );
          return (
            <li key={material}>
              {onTap && !isOut ? (
                <button
                  type="button"
                  aria-pressed={isPicked}
                  onClick={() => onTap(material)}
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
    </section>
  );
}

/** What the clues you picked a box for say about it. */
function Notes({ view, you, material }: Props & { material: Material }) {
  const notes = view.clues.flatMap(({ word, tallies }, i) => {
    const tally = tallies?.find((entry) => entry.material === material);
    if (!tally || you === null || !tally.pickers.includes(you)) return [];
    const { right, pickers } = tally;
    const verdict =
      right === pickers.length
        ? { mark: "✓", means: "yes" }
        : right === 0
          ? { mark: "✗", means: "no" }
          : { mark: "?", means: `${right} of ${pickers.length} right` };
    return [{ word, key: i, ...verdict }];
  });
  if (notes.length === 0) return null;
  return (
    <span className="flex flex-col rounded bg-white px-1.5 py-0.5 text-left text-sm">
      {notes.map(({ key, word, mark, means }) => (
        <span key={key}>
          <strong>{mark}</strong> {word}: {means}
        </span>
      ))}
    </span>
  );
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
  const { you, view } = props;
  const nameOf = nameFinder(props);
  const name = (id: PlayerId) => (id === you ? "You" : nameOf(id));
  return (
    <>
      <p>
        <strong className="text-lg">{clue.word}</strong> ({countsText(clue.counts)}) from{" "}
        {clue.giver === you ? "you" : nameOf(clue.giver)}
      </p>
      {clue.tallies &&
        clue.counts.map(({ material }) => {
          const tally = clue.tallies?.find((entry) => entry.material === material);
          return (
            <p key={material} className="flex items-center gap-2">
              <Swatch material={material} className="size-6 shrink-0" />
              <span className="min-w-0">
                {tally ? (
                  <>
                    <strong>
                      {MATERIAL_NAMES[material]}: {tally.right} of {tally.pickers.length} right
                    </strong>{" "}
                    ({tally.pickers.map(name).join(", ")})
                  </>
                ) : (
                  `${MATERIAL_NAMES[material]}: nobody picked it`
                )}
              </span>
            </p>
          );
        })}
      {clue.boxes && (
        <p className="text-sm">
          It was about{" "}
          {joinNames(
            clue.boxes.map((ref) => {
              const word = view.seats
                .find(({ player }) => player === ref.player)
                ?.boxes.find(({ material }) => material === ref.material)?.word;
              return (
                word ?? `${nameOf(ref.player)}'s ${MATERIAL_NAMES[ref.material].toLowerCase()}`
              );
            }),
          )}
          .
        </p>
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

const cluesText = (own: number, shared: number) =>
  [own > 0 && `${own} of your own`, shared > 0 && `${shared} shared`].filter(Boolean).join(" and ");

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
