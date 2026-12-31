import { isSingleWord, type PlayerId } from "@gaggle/game-kit";
import type { GameUiProps } from "@gaggle/game-kit/client";
import { Button, TextField } from "@gaggle/game-kit/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { EyeIcon, NorthStarIcon } from "./art.tsx";
import { Spectrums } from "./board.tsx";
import { GuideTurn, Links } from "./guideTurn.tsx";
import {
  type Action,
  DIFFICULTIES,
  guessKey,
  MAX_GUESS_LENGTH,
  MAX_GUESSES,
  startsRound,
  type View,
} from "./shared.ts";

type Props = GameUiProps<View, Action>;

export function NorthStar(props: Props) {
  const { view, you } = props;
  const isGuide = you !== null && you === view.guide;
  const turn = `${view.phase}-${view.guesses.length}`;
  useScrollToTop(turn);
  switch (view.phase) {
    case "volunteer":
      return <Volunteer {...props} />;
    case "difficulty":
      return isGuide ? <ChooseDifficulty {...props} /> : <WaitForWord {...props} />;
    case "over":
      return <Over {...props} />;
    case "guess":
      return (
        <Screen>
          {isGuide ? <Listen key={turn} {...props} /> : <Discuss key={turn} {...props} />}
          <SharedBoard {...props} />
          {isGuide && <HandPreview hand={view.yourHand ?? []} />}
        </Screen>
      );
    default:
      return (
        <Screen>
          {isGuide ? (
            <>
              <Intro title={guideTitle(view)}>
                {view.phase === "clue"
                  ? "Does it describe your secret word?"
                  : "How relevant is it to your secret word?"}
              </Intro>
              <GuidesWord key={`word ${turn}`} view={view} />
              <GuideTurn key={turn} {...props} />
            </>
          ) : (
            <>
              <WaitForGuide {...props} />
              <SharedBoard {...props} />
            </>
          )}
        </Screen>
      );
  }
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

function Volunteer({ view, you, online, act }: Props) {
  // The Guide left part way through.
  const started = view.difficulty !== null;
  return (
    <Screen>
      <Intro title={started ? "Who will take over as the Guide?" : "Who will be the Guide?"}>
        {started
          ? "The Guide has left. Whoever takes over will see the secret word."
          : "The Guide sees a secret word and leads everyone else to it, without talking."}
      </Intro>
      {you !== null && (
        <Button disabled={!online} onClick={() => act({ type: "guide" })}>
          I'll be the Guide
        </Button>
      )}
      {started && <SharedBoard view={view} />}
    </Screen>
  );
}

const DIFFICULTY_NOTES = {
  Easy: "Good for your first game",
  Medium: "For a team that has found its way before",
  Hard: "For seasoned navigators",
};

function ChooseDifficulty({ online, act }: Props) {
  return (
    <Screen>
      <Intro title="You're the Guide">How hard should the secret word be?</Intro>
      {DIFFICULTIES.map((difficulty) => (
        <Button
          key={difficulty}
          disabled={!online}
          onClick={() => act({ type: "difficulty", difficulty })}
        >
          {difficulty}
          <span className="block font-medium text-base">{DIFFICULTY_NOTES[difficulty]}</span>
        </Button>
      ))}
      <Button variant="secondary" disabled={!online} onClick={() => act({ type: "stepDown" })}>
        Let someone else be the Guide
      </Button>
    </Screen>
  );
}

const WaitForWord = (props: Props) => (
  <Screen>
    <Intro title={`${guideName(props)} is the Guide`}>
      Waiting for them to choose how hard the word is…
    </Intro>
  </Screen>
);

function guideTitle({ phase, board, guesses }: View): string {
  if (phase === "place") return `Place “${guesses.at(-1)}”`;
  return board.adjectives.length === 0 ? "Play two adjectives" : "Play an adjective";
}

function WaitForGuide(props: Props) {
  const { phase, guesses } = props.view;
  const name = guideName(props);
  return phase === "place" ? (
    <Intro title={`It's not “${guesses.at(-1)}”`}>{name} is placing it on the board…</Intro>
  ) : (
    <Intro title={`${name} is choosing a clue`}>
      {guesses.length === 0
        ? "The first two adjectives are on their way."
        : `“${guesses.at(-1)}” is on the board. Another adjective is on its way.`}
    </Intro>
  );
}

/** What the Guide sees while everyone else agrees on a guess. */
function Listen(props: Props) {
  const { view } = props;
  return (
    <>
      <Intro title="Shh! They're thinking">
        Listen in, but don't give anything away. {guessesLeft(view)}.
      </Intro>
      <GuidesWord view={view} />
      <Suggestion {...props} />
    </>
  );
}

function Discuss(props: Props) {
  const { view, you, online, act } = props;
  const [text, setText] = useState("");
  const word = text.trim();
  const { suggestion } = view;
  const alone = view.players.length === 2;
  const problem =
    word === ""
      ? null
      : !isSingleWord(word)
        ? "Use a single word, with only letters."
        : view.guesses.some((guess) => guessKey(guess) === guessKey(word))
          ? "That has been guessed already."
          : null;
  const isRepeat = suggestion !== null && suggestion.word === word;
  return (
    <>
      <Intro title={guessesLeft(view)}>{whatIsNew(view)}</Intro>
      <Suggestion {...props} />
      {suggestion && you !== null && (
        <Button
          disabled={!online}
          onClick={() => act({ type: "lockIn", word: suggestion.word })}
          className="-mt-2"
        >
          Lock in “{suggestion.word}”
        </Button>
      )}
      {you !== null && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!online || word === "" || problem || isRepeat) return;
            act({ type: "suggest", word });
            setText("");
          }}
        >
          <TextField
            label={
              alone
                ? "What is the secret word?"
                : suggestion
                  ? "Or suggest another word"
                  : "Talk it over, then suggest a word"
            }
            value={text}
            maxLength={MAX_GUESS_LENGTH}
            autoCapitalize="words"
            enterKeyHint="send"
            onChange={(event) => setText(event.target.value)}
          />
          <p aria-live="polite" className="font-medium text-coral-deep empty:hidden">
            {problem}
          </p>
          <Button
            type="submit"
            variant={suggestion ? "secondary" : "primary"}
            disabled={!online || word === "" || problem !== null || isRepeat}
          >
            {alone ? "Guess" : "Suggest"}
          </Button>
        </form>
      )}
    </>
  );
}

function Suggestion(props: Props) {
  const { view, you } = props;
  if (!view.suggestion) return null;
  const { player, word } = view.suggestion;
  return (
    <div
      aria-live="polite"
      className="flex items-center gap-3 rounded-2xl border-2 border-navy px-4 py-3"
    >
      <div className="min-w-0">
        <p className="text-sm">
          {player === you ? "You suggest" : `${nameFinder(props)(player)} suggests`}
        </p>
        <p className="font-extrabold text-xl leading-tight">{word}</p>
      </div>
    </div>
  );
}

function whatIsNew({ board, guesses }: View): string {
  if (!startsRound(guesses.length)) return `“${guesses.at(-1)}” is on the board.`;
  const [first, second, ...rest] = board.adjectives.map(({ word }) => `“${word}”`);
  return rest.length === 0 && guesses.length === 0
    ? `${first} and ${second} are on the board.`
    : `${rest.at(-1)} is new on the board.`;
}

function guessesLeft({ guesses }: View): string {
  const left = MAX_GUESSES - guesses.length;
  return left === 1 ? "Last guess" : `${left} guesses left`;
}

/** What each number of guesses says about the team, from the rulebook. */
const ratings = (word: string) => [
  "As efficient as cheaters",
  "Mind readers",
  "You're all stars!",
  "Thriving communicators",
  "Teamwork is more relevant to you",
  `As respectable as ${word}`,
  "You found your way to “Solid”",
  "Heading in the right direction",
  "Getting the hang of it!",
  "A high score seems less relevant to you",
];

function Over({ view }: Props) {
  const { result, guesses, secretWord } = view;
  const count = `${guesses.length} ${guesses.length === 1 ? "guess" : "guesses"}`;
  return (
    <Screen>
      {result === "won" ? (
        <Intro title={`You found it in ${count}!`}>
          {ratings(secretWord ?? "")[guesses.length - 1]}
        </Intro>
      ) : result === "lost" ? (
        <Intro title="Out of guesses">You lost your way this time.</Intro>
      ) : (
        <Intro title="Game over">Too many players left to finish this one.</Intro>
      )}
      {secretWord !== null && <SecretWord word={secretWord} label="The secret word was" />}
      {guesses.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="font-bold text-xl">Guesses</h3>
          <ol aria-label="Guesses" className="flex flex-wrap gap-2">
            {guesses.map((guess, i) => {
              const correct = result === "won" && i === guesses.length - 1;
              return (
                <li
                  key={guess}
                  className={`flex items-center gap-1 rounded-lg border-2 border-navy px-2 py-1 font-bold ${correct ? "bg-yellow" : ""}`}
                >
                  {guess}
                  {correct && " ✓"}
                </li>
              );
            })}
          </ol>
        </section>
      )}
      <SharedBoard view={view} />
    </Screen>
  );
}

function SharedBoard({ view: { board, guesses } }: { view: View }) {
  if (board.adjectives.length === 0) return null;
  return (
    <>
      <Spectrums board={board} guesses={guesses} />
      <Links board={board} guesses={guesses} />
    </>
  );
}

/** Covered once the Guide has made their first move, in case others see the phone. */
function GuidesWord({ view }: { view: View }) {
  const [shown, setShown] = useState(view.board.adjectives.length === 0);
  return (
    <SecretWord word={shown ? view.secretWord : null} label="Your secret word">
      <button
        type="button"
        aria-label={shown ? "Hide secret word" : "Show secret word"}
        onClick={() => setShown(!shown)}
        className="-mr-2 ml-auto flex size-12 shrink-0 items-center justify-center rounded-lg"
      >
        <EyeIcon open={shown} className="size-7" />
      </button>
    </SecretWord>
  );
}

/** Shows dots in place of a word that is null. */
function SecretWord({
  word,
  label,
  children,
}: {
  word: string | null;
  label: string;
  children?: ReactNode;
}) {
  return (
    <section
      aria-label={label}
      className="flex items-center gap-3 rounded-2xl border-2 border-navy bg-navy px-4 py-2 text-white"
    >
      <NorthStarIcon className="size-9 shrink-0" />
      <div className="min-w-0">
        <p className="text-sm">{label}</p>
        <p className="font-extrabold text-2xl leading-tight">
          {word ?? (
            <>
              <span aria-hidden="true">••••••</span>
              <span className="sr-only">Hidden</span>
            </>
          )}
        </p>
      </div>
      {children}
    </section>
  );
}

const HandPreview = ({ hand }: { hand: readonly string[] }) => (
  <p className="text-center">
    Your next adjectives: <strong>{hand.join(", ")}</strong>
  </p>
);

const Screen = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col gap-4">{children}</div>
);

function Intro({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div aria-live="polite" className="flex flex-col gap-1 text-center">
      <h2 className="text-balance font-extrabold text-2xl">{title}</h2>
      <p className="text-balance">{children}</p>
    </div>
  );
}

const nameFinder = (props: Props) => (id: PlayerId) =>
  props.players.find((p) => p.id === id)?.name ?? "Someone";

const guideName = (props: Props) => nameFinder(props)(props.view.guide ?? "");
