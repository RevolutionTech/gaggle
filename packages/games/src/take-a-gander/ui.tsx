import { cleanText, isSingleWord, type PlayerId } from "@gaggle/game-kit";
import type { GameUiProps } from "@gaggle/game-kit/client";
import { Button, TextField } from "@gaggle/game-kit/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Back, Crate, FRUIT_NAMES, FruitIcon, Label } from "./art.tsx";
import {
  type Action,
  type Carton,
  type CartonRef,
  type Clue,
  type Fruit,
  MAX_CLUE_LENGTH,
  type Seat,
  sameWord,
  type View,
} from "./shared.ts";

type Props = GameUiProps<View, Action>;

interface Draft {
  word: string;
  cartons: readonly CartonRef[];
}
const EMPTY_DRAFT: Draft = { word: "", cartons: [] };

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

  const cluesLeft = view.seats.reduce((sum, seat) => sum + seat.cluesLeft, 0);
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
  const canGive = yours !== undefined && yours.cluesLeft > 0;
  const holders = view.seats.filter(({ cluesLeft }) => cluesLeft > 0);
  const word = cleanText(draft.word);
  // Someone may have left since their carton was tapped.
  const cartons = draft.cartons.filter((ref) => others.some(({ player }) => player === ref.player));
  const isTapped = (ref: CartonRef) => cartons.some((carton) => isSame(carton, ref));
  const toggle = (ref: CartonRef) =>
    setDraft({
      ...draft,
      cartons: isTapped(ref) ? cartons.filter((c) => !isSame(c, ref)) : [...cartons, ref],
    });
  const onLabel = others.some((seat) =>
    seat.cartons.some((carton) => carton.word !== null && sameWord(carton.word, word)),
  );
  const problem =
    word === ""
      ? null
      : !isSingleWord(word)
        ? "A clue is a single word."
        : onLabel
          ? "That word is on a label you can see."
          : null;
  const ready = word !== "" && problem === null && cartons.length > 0;

  return (
    <>
      <Intro title={canGive ? "Who has a clue?" : "Waiting for a clue"}>
        {canGive
          ? `Anyone can go next. You have ${yours.cluesLeft} ${yours.cluesLeft === 1 ? "clue" : "clues"} left.`
          : `${joinNames(
              holders.map(({ player }) => nameOf(player)),
              "or",
            )} can give the next one.`}
      </Intro>
      <LastClue {...props} />
      <Market {...props} isMarked={isTapped} onTap={canGive ? toggle : undefined}>
        {canGive && "Tap every carton that your clue is about."}
      </Market>
      {canGive && (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (ready && online) act({ type: "clue", word, cartons });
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
          <Button type="submit" disabled={!online || !ready}>
            {cartons.length === 0
              ? "Tap the cartons it fits"
              : word === ""
                ? "Type a clue"
                : `Give clue for ${cartons.length} ${cartons.length === 1 ? "carton" : "cartons"}`}
          </Button>
        </form>
      )}
      <YourCartons {...props} />
    </>
  );
}

function Picking(props: Props & { clue: Clue }) {
  const { view, you, online, act, clue } = props;
  const [picked, setPicked] = useState<readonly Fruit[]>(view.yourPicks ?? []);
  const nameOf = nameFinder(props);
  const yours = view.seats.find(({ player }) => player === you);
  const isGiver = clue.giver === you;
  const deciding = you !== null && view.waiting.includes(you);
  const chosen = deciding ? picked : (view.yourPicks ?? []);

  return (
    <>
      <div
        aria-live="polite"
        className="rounded-2xl border-2 border-navy bg-yellow px-4 py-3 text-center"
      >
        <p>{isGiver ? "Your clue" : `${nameOf(clue.giver)}'s clue`}</p>
        <h2 className="font-extrabold text-3xl">{clue.word}</h2>
      </div>
      {deciding ? (
        <p className="-my-2 text-center font-medium">
          Is it about your cartons? Tap one, both or neither.
        </p>
      ) : (
        <p className="-my-2 text-center">Waiting for {joinNames(view.waiting.map(nameOf))}…</p>
      )}
      {!isGiver && yours && (
        <>
          <YourCartons
            {...props}
            picked={chosen}
            onTap={
              deciding
                ? (fruit) =>
                    setPicked(
                      picked.includes(fruit)
                        ? picked.filter((other) => other !== fruit)
                        : [...picked, fruit],
                    )
                : undefined
            }
          />
          {deciding ? (
            <Button disabled={!online} onClick={() => act({ type: "pick", fruits: [...picked] })}>
              {picked.length === 0
                ? "It's about neither"
                : `Pick ${joinNames(picked.map((fruit) => FRUIT_NAMES[fruit].toLowerCase()))}`}
            </Button>
          ) : (
            <Button variant="secondary" disabled={!online} onClick={() => act({ type: "edit" })}>
              Change my answer
            </Button>
          )}
        </>
      )}
      <Market
        {...props}
        isMarked={(ref) => clue.cartons?.some((carton) => isSame(carton, ref)) ?? false}
      />
      {isGiver && <YourCartons {...props} />}
    </>
  );
}

function Guessing(props: Props) {
  const { view, you, online, act } = props;
  const nameOf = nameFinder(props);
  const [words, setWords] = useState<readonly (string | null)[]>(view.yourGuess ?? [null, null]);
  const [open, setOpen] = useState(0);
  const cartons = view.seats.find(({ player }) => player === you)?.cartons ?? [];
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
          ? "Tap a carton, then its word. Two of these words are yours."
          : `Waiting for ${joinNames(view.waiting.map(nameOf))}…`}
      </Intro>
      {you !== null && (
        <ul aria-label="Your cartons" className="grid grid-cols-2 gap-3">
          {cartons.map(({ fruit }, i) => (
            <li key={fruit}>
              <button
                type="button"
                aria-pressed={deciding && open === i}
                disabled={!deciding}
                onClick={() => setOpen(i)}
                className="h-full w-full"
              >
                <Crate fruit={fruit} selected={deciding && open === i}>
                  <Label fruit={fruit}>{shown[i] ?? "?"}</Label>
                  <Notes {...props} fruit={fruit} />
                </Crate>
              </button>
            </li>
          ))}
        </ul>
      )}
      {deciding && (
        <>
          <ul aria-label="Words" className="grid grid-cols-2 gap-2">
            {view.yourOptions?.map((word) => {
              const carton = cartons[words.indexOf(word)];
              return (
                <li key={word}>
                  <button
                    type="button"
                    aria-pressed={carton !== undefined}
                    onClick={() => choose(word)}
                    className="flex min-h-11 w-full items-center justify-center gap-1 rounded-xl border-2 border-navy px-1 font-bold aria-pressed:bg-yellow"
                  >
                    {carton && <FruitIcon fruit={carton.fruit} className="size-6 shrink-0" />}
                    <span className="min-w-0">{word}</span>
                    {carton && <span className="sr-only">, on {FRUIT_NAMES[carton.fruit]}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          <Button
            disabled={!online || guess.length < cartons.length}
            onClick={() => act({ type: "guess", words: guess })}
          >
            {guess.length < cartons.length ? "Choose two words" : "Lock in my guess"}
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
  const all = view.seats.flatMap(({ cartons }) => cartons);
  const right = all.filter(isRight).length;
  return (
    <>
      <Intro title={`You scored ${right} out of ${all.length}!`}>
        {right === all.length
          ? "Every label right. The whole market is honking!"
          : "One point for each label that its owner got right."}
      </Intro>
      <ul aria-label="Answers" className="flex flex-col gap-4">
        {view.seats.map(({ player, cartons }) => (
          <li key={player} className="flex flex-col gap-1">
            <h3 className="font-bold">
              {nameOf(player)}
              {player === you && " (you)"}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              {cartons.map((carton) => (
                <Crate key={carton.fruit} fruit={carton.fruit}>
                  <Label fruit={carton.fruit}>{carton.word}</Label>
                  <span className="rounded bg-white px-1 text-center text-sm">
                    {isRight(carton) ? <strong>✓ Right</strong> : `✗ Guessed ${carton.guess}`}
                  </span>
                </Crate>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

const isRight = ({ word, guess }: Carton) => word !== null && word === guess;

/** Everyone else's cartons, with their labels showing. */
function Market({
  isMarked,
  onTap,
  children,
  ...props
}: Props & {
  isMarked(ref: CartonRef): boolean;
  onTap?: ((ref: CartonRef) => void) | undefined;
  children?: ReactNode;
}) {
  const { view, you } = props;
  const nameOf = nameFinder(props);
  const stall = ({ player, cartons }: Seat) =>
    cartons.map((carton) => {
      const ref = { player, fruit: carton.fruit };
      const marked = isMarked(ref);
      const crate = (
        <Crate key={carton.fruit} fruit={carton.fruit} selected={marked}>
          {carton.word === null ? (
            <Back fruit={carton.fruit} />
          ) : (
            <Label fruit={carton.fruit}>
              {marked && "✓ "}
              {carton.word}
            </Label>
          )}
        </Crate>
      );
      return onTap ? (
        <button
          key={carton.fruit}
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
                    · {seat.cluesLeft} {seat.cluesLeft === 1 ? "clue" : "clues"} left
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

function YourCartons({
  picked = [],
  onTap,
  ...props
}: Props & { picked?: readonly Fruit[]; onTap?: ((fruit: Fruit) => void) | undefined }) {
  const { view, you } = props;
  const seat = view.seats.find(({ player }) => player === you);
  if (!seat) return null;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-bold text-xl">Your cartons</h3>
      <ul aria-label="Your cartons" className="grid grid-cols-2 gap-3">
        {seat.cartons.map(({ fruit }) => {
          const isPicked = picked.includes(fruit);
          const crate = (
            <Crate fruit={fruit} selected={isPicked}>
              <Back fruit={fruit}>{isPicked && <strong>✓ Picked</strong>}</Back>
              <Notes {...props} fruit={fruit} />
            </Crate>
          );
          return (
            <li key={fruit}>
              {onTap ? (
                <button
                  type="button"
                  aria-pressed={isPicked}
                  onClick={() => onTap(fruit)}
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

/** What the clues you picked a carton for say about it. */
function Notes({ view, you, fruit }: Props & { fruit: Fruit }) {
  const notes = view.clues.flatMap(({ word, tallies }, i) => {
    const tally = tallies?.find((entry) => entry.fruit === fruit);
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
        <strong className="text-lg">{clue.word}</strong> from{" "}
        {clue.giver === you ? "you" : nameOf(clue.giver)}
      </p>
      {clue.tallies?.length === 0 && <p>Nobody picked a carton.</p>}
      {clue.tallies?.map(({ fruit, pickers, right }) => (
        <p key={fruit} className="flex items-center gap-2">
          <FruitIcon fruit={fruit} className="size-7 shrink-0" />
          <span className="min-w-0">
            <strong>
              {FRUIT_NAMES[fruit]}: {right} of {pickers.length} right
            </strong>{" "}
            ({pickers.map(name).join(", ")})
          </span>
        </p>
      ))}
      {clue.cartons && (
        <p className="text-sm">
          It was about{" "}
          {joinNames(
            clue.cartons.map((ref) => {
              const word = view.seats
                .find(({ player }) => player === ref.player)
                ?.cartons.find(({ fruit }) => fruit === ref.fruit)?.word;
              return word ?? `${nameOf(ref.player)}'s ${FRUIT_NAMES[ref.fruit].toLowerCase()}`;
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

const isSame = (a: CartonRef, b: CartonRef) => a.player === b.player && a.fruit === b.fruit;

const joinNames = (names: readonly string[], word = "and") =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} ${word} ${names.at(-1)}`;

const nameFinder = (props: Props) => (id: PlayerId) =>
  props.players.find((p) => p.id === id)?.name ?? "Someone";
