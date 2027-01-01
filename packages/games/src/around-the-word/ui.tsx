import type { GameUiProps } from "@gaggle/game-kit/client";
import { Button, Countdown, HighlightFrame, useTimeUp } from "@gaggle/game-kit/ui";
import { type ReactNode, useEffect, useState } from "react";
import { ArrowHead, Flag, KindIcon, Lock, PassportCover } from "./art.tsx";
import { attractionAt } from "./countries.ts";
import {
  type Action,
  type Effect,
  type LastTurn,
  MAX_WORD,
  POINTS,
  pointsFor,
  STEP_MS,
  type Stamp,
  type Step,
  scoreOf,
  stamped,
  type Tile,
  TURN_SECONDS,
  travel,
  type View,
} from "./shared.ts";

type Props = GameUiProps<View, Action>;

export function AroundTheWord({ view, you, players, online, endsAt, act }: Props) {
  const replayed = useReplay(view);
  // A word belongs to one turn, so the next turn starts empty.
  const [draft, setDraft] = useState({ turns: view.turns, word: "" });

  const { countries, last, proposal, result, stage, turn } = view;
  const isReplaying = replayed !== null;
  const yourSeat = you === null ? null : view.players.indexOf(you);
  const yourTurn = turn !== null && turn === yourSeat;
  const canSpell = yourTurn && stage === "spell" && online && !isReplaying;
  const yourWord = yourTurn && draft.turns === view.turns ? draft.word : "";
  const word = proposal?.word ?? yourWord;
  // They may have changed the word since they were told.
  const isUnlisted = word !== "" && word === view.unlisted;
  const setWord = (next: string) => setDraft({ turns: view.turns, word: next });
  // Null while the letters are hidden.
  const tiles = isReplaying && last ? last.before : view.tiles;
  const steps = turn !== null && view.tiles ? travel(view.tiles, turn, word) : [];
  const step = isReplaying ? last?.steps[replayed] : undefined;

  useTimeUp(yourTurn && stage === "spell" ? endsAt : null, () => {
    if (yourWord) act({ type: "spell", word: yourWord, timeUp: true });
  });

  const nameOf = (seat: number) =>
    players.find((p) => p.id === view.players[seat])?.name ?? "Someone";
  const who = (seat: number) => (seat === yourSeat ? "You" : nameOf(seat));

  const seats = [...view.players.keys()];
  const voters =
    proposal && turn !== null
      ? seats.filter((s) => s !== turn && !view.left.includes(s) && !proposal.accepted.includes(s))
      : [];
  const canVote = yourSeat !== null && voters.includes(yourSeat);

  // Your own country comes first, then the others in turn order, and then the empty one.
  const from = Math.max(yourSeat ?? 0, 0);
  const homes = [...seats.slice(from), ...seats.slice(0, from), seats.length];

  return (
    <div className="flex flex-col gap-3">
      <div
        className={`flex min-h-28 flex-col items-center justify-center gap-1 bg-white text-center ${isReplaying ? "sticky top-0 z-10 border-navy border-b-2 py-2" : ""}`}
      >
        <div aria-live="polite">
          <h2 className="font-extrabold text-3xl">{headline()}</h2>
          {step && last ? (
            <Journey steps={last.steps} countries={countries} at={replayed ?? 0} />
          ) : (
            <p className="font-medium">{note()}</p>
          )}
          {step && <p>{describe(step)}</p>}
        </div>
        {!isReplaying && turn !== null && (
          <div className="flex items-center gap-2">
            {endsAt !== null && <Countdown endsAt={endsAt} />}
            {view.lastRound && (
              <strong className="rounded-lg bg-yellow px-3 py-1">Last round</strong>
            )}
          </div>
        )}
      </div>

      {homes.map((home) => {
        const stamps = stampsOf(home);
        return (
          <Country
            key={home}
            name={countries[home] ?? ""}
            owner={home < seats.length ? ownerOf(home) : null}
            tiles={tiles?.filter((tile) => tile.home === home) ?? null}
            score={
              isReplaying && last && home < seats.length
                ? scoreOf(last.before, home, stamps.length).total
                : (view.scores[home] ?? null)
            }
            stamps={stamps}
            countries={countries}
            active={!isReplaying && turn === home}
            word={word}
            step={step}
            disabled={!canSpell || word.length >= MAX_WORD}
            onTap={(letter) => setWord(word + letter)}
          />
        );
      })}

      {turn !== null && !isReplaying && controls()}
    </div>
  );

  /** What to do now, kept at the bottom of the screen. */
  function controls(): ReactNode {
    if (stage === "ready") {
      if (!yourTurn) return null;
      return (
        <Panel label="Start your turn">
          <p className="text-center">
            Tap Ready to show the letters and start your {TURN_SECONDS} seconds.
          </p>
          <Button disabled={!online} onClick={() => act({ type: "ready" })}>
            Ready
          </Button>
        </Panel>
      );
    }
    if (stage === "confirm") {
      if (!yourTurn || !view.unlisted) return null;
      return (
        <Panel label="Ask the others">
          <p className="text-center">{unlistedNote(view.unlisted)} Ask the others to accept it?</p>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              className="px-3!"
              disabled={!online}
              onClick={() => act({ type: "withdraw" })}
            >
              End turn
            </Button>
            <Button
              className="flex-1 px-2!"
              disabled={!online}
              onClick={() => act({ type: "propose" })}
            >
              Ask others
            </Button>
          </div>
        </Panel>
      );
    }
    if (proposal) {
      const waiting = `Waiting for ${list(voters.map(nameOf))}…`;
      return (
        <Panel label="Vote">
          <p className="text-center font-extrabold text-2xl uppercase">{proposal.word}</p>
          {canVote && turn !== null && (
            <p className="text-center">
              {nameOf(turn)}'s word isn't in the word list. Do you accept it?
            </p>
          )}
          {canVote ? (
            <div className="flex gap-2">
              <Button
                variant="secondary"
                className="flex-1"
                disabled={!online}
                onClick={() => act({ type: "vote", accept: false })}
              >
                No
              </Button>
              <Button
                className="flex-1"
                disabled={!online}
                onClick={() => act({ type: "vote", accept: true })}
              >
                Accept
              </Button>
            </div>
          ) : (
            <p className="text-center">{waiting}</p>
          )}
          {yourTurn && (
            <Button
              variant="secondary"
              disabled={!online}
              onClick={() => act({ type: "withdraw" })}
            >
              Take it back
            </Button>
          )}
        </Panel>
      );
    }
    if (!yourTurn) return null;
    return (
      <Panel label="Your word">
        <div className="flex min-h-16.5 items-center justify-center">
          {word ? (
            <Journey steps={steps} countries={countries} />
          ) : (
            <p>Tap letters to spell a word.</p>
          )}
        </div>
        {isUnlisted && (
          <p role="status" className="text-center">
            {unlistedNote(word)} Every other player has to accept it.
          </p>
        )}
        <div className="flex gap-2">
          <Button
            variant="secondary"
            className="px-3!"
            disabled={!canSpell || !word}
            onClick={() => setWord("")}
          >
            Clear
          </Button>
          <Button
            variant="secondary"
            aria-label="Delete the last letter"
            className="px-3!"
            disabled={!canSpell || !word}
            onClick={() => setWord(word.slice(0, -1))}
          >
            Delete
          </Button>
          {isUnlisted ? (
            <Button
              className="flex-1 px-2!"
              disabled={!canSpell}
              onClick={() => act({ type: "propose" })}
            >
              Ask others
            </Button>
          ) : (
            <Button
              className="flex-1 px-2!"
              disabled={!canSpell || !word || word === view.rejected}
              onClick={() => act({ type: "spell", word, timeUp: false })}
            >
              {word ? `Go for +${pointsFor(steps)}` : "Go"}
            </Button>
          )}
        </div>
      </Panel>
    );
  }

  /** Leaves out the stamps that the replay has not reached. */
  function stampsOf(seat: number): readonly Stamp[] {
    const stamps = view.stamps[seat] ?? [];
    if (!isReplaying || last?.seat !== seat) return stamps;
    return stamps.slice(0, stamps.length - stamped(last.steps.slice(replayed + 1)).length);
  }

  function ownerOf(seat: number): string {
    if (view.left.includes(seat)) return `${nameOf(seat)} (left)`;
    return seat === yourSeat ? `${nameOf(seat)} (you)` : nameOf(seat);
  }

  function headline(): string {
    if (isReplaying && last) {
      return last.seat === yourSeat ? "You set off" : `${nameOf(last.seat)} sets off`;
    }
    if (result) {
      const [first] = result.winners;
      if (result.winners.length > 1) return `${list(result.winners.map(who))} tie`;
      return first === yourSeat ? "You win!" : `${nameOf(first ?? 0)} wins!`;
    }
    if (turn === null) return "";
    if (proposal) return `Accept ${proposal.word.toUpperCase()}?`;
    if (stage === "confirm" && yourTurn) return "Time's up!";
    return yourTurn ? "Your turn" : `${nameOf(turn)}'s turn`;
  }

  function note(): string {
    if (result?.forfeit) return "Everyone else left.";
    if (proposal && turn !== null) {
      const whose = yourTurn ? "Your" : `${nameOf(turn)}'s`;
      const rule = `${whose} word isn't in the word list. It counts if every other player accepts it.`;
      return proposal.late ? `Time's up! ${rule}` : rule;
    }
    if (view.rejected) return `“${view.rejected.toUpperCase()}” wasn't accepted.`;
    if (stage === "spell") return "";
    if (stage === "confirm")
      return yourTurn || turn === null ? "" : `Time's up! Waiting for ${nameOf(turn)}.`;
    const recap = last ? recapOf(last) : "";
    if (turn === null || yourTurn) return recap;
    return `${recap} Waiting for ${nameOf(turn)} to be ready.`.trim();
  }

  function recapOf({ seat, word: spelled, steps: taken, refused }: LastTurn): string {
    if (spelled === null) {
      const ending = refused ? `, and “${refused.toUpperCase()}” wasn't accepted` : "";
      return `${who(seat)} ran out of time${ending}.`;
    }
    const points = pointsFor(taken);
    return `${who(seat)} spelled ${spelled.toUpperCase()} for ${points} ${points === 1 ? "point" : "points"}.`;
  }

  function describe({ letter, home, effect }: Step): string {
    const country = countries[home] ?? "";
    if (effect === "stay") return `Still in ${country}`;
    if (effect === "blocked") return `${country}: already locked`;
    const { name } = attractionAt(country, letter);
    return `${name}, ${country}: ${effect === "claim" ? "claimed" : "locked"}!`;
  }
}

function Panel({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section
      aria-label={label}
      className="sticky bottom-0 z-10 -mx-1 flex flex-col gap-2 border-navy border-t-2 bg-white px-1 py-2"
    >
      {children}
    </section>
  );
}

const unlistedNote = (word: string) => `“${word.toUpperCase()}” isn't in the word list.`;

const list = (names: readonly string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/** Steps through each new word. Returns the current letter's position, or null when done. */
function useReplay({ turns, last }: View): number | null {
  const [played, setPlayed] = useState({ turns, steps: Infinity });
  const done = played.turns === turns ? played.steps : 0;
  const isReplaying =
    last !== null &&
    done < last.steps.length &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (!isReplaying) return;
    const timer = setTimeout(() => setPlayed({ turns, steps: done + 1 }), STEP_MS);
    return () => clearTimeout(timer);
  }, [isReplaying, turns, done]);

  return isReplaying ? done : null;
}

const MARKS: Record<Exclude<Effect, "stay">, string> = {
  claim: "claims it",
  lock: "locks it",
  blocked: "already locked",
};

/**
 * A word, with the route it takes above each letter and what the letter does underneath.
 * `at` points out one letter.
 */
function Journey({
  steps,
  countries,
  at,
}: {
  steps: readonly Step[];
  countries: readonly string[];
  at?: number;
}) {
  return (
    <ol className="flex flex-wrap justify-center gap-1">
      {steps.map(({ letter, home, effect }, i) => {
        const country = countries[home] ?? "";
        return (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: letters repeat, and never move
            key={i}
            aria-label={`${letter.toUpperCase()}: ${effect === "stay" ? `still in ${country}` : `${country}, ${MARKS[effect]}`}`}
            className="flex w-7 flex-col gap-0.5"
          >
            <span aria-hidden="true" className="relative flex h-5 items-center justify-center">
              {effect === "stay" ? (
                <Stay isEnd={steps[i + 1]?.effect !== "stay"} />
              ) : (
                <Flag country={country} className="h-[15px]" />
              )}
            </span>
            <span
              className={`flex h-11 flex-col items-center rounded-md border-2 ${i === at ? "border-navy" : "border-transparent"} ${effect === "claim" ? "bg-yellow" : effect === "lock" ? "bg-teal" : ""}`}
            >
              <span className="font-extrabold text-lg uppercase leading-6">{letter}</span>
              <span
                aria-hidden="true"
                className="flex h-4 items-center font-bold text-sm leading-4"
              >
                {effect === "lock" && <Lock className="mr-px size-3" />}
                {effect === "claim" && "+"}
                {POINTS[effect] || "·"}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** One letter's length of the line that shows the route staying in a country. */
function Stay({ isEnd }: { isEnd: boolean }) {
  return (
    <>
      {/* Reaches back over the gap to touch the outline of a flag in the letter before. */}
      <span className={`absolute -left-1.5 h-0.5 bg-navy ${isEnd ? "right-px" : "right-0"}`} />
      {isEnd && <ArrowHead className="absolute right-0" />}
    </>
  );
}

function Country({
  name,
  owner,
  tiles,
  score,
  stamps,
  countries,
  active,
  word,
  step,
  disabled,
  onTap,
}: {
  name: string;
  /** Null for the country where no player lives. */
  owner: string | null;
  /** Null while the letters are hidden. */
  tiles: readonly Tile[] | null;
  score: number | null;
  stamps: readonly Stamp[];
  countries: readonly string[];
  active: boolean;
  word: string;
  /** The letter being replayed. */
  step: Step | undefined;
  disabled: boolean;
  onTap(letter: string): void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const locked = tiles?.filter((tile) => tile.locked) ?? [];
  const row = (some: readonly Tile[]) =>
    some.map((tile) => (
      <TileButton
        key={tile.letter}
        tile={tile}
        country={name}
        used={word.includes(tile.letter)}
        effect={step?.letter === tile.letter ? step.effect : null}
        disabled={disabled}
        onTap={() => onTap(tile.letter)}
      />
    ));

  return (
    <section
      aria-label={owner === null ? name : `${name}, ${owner}`}
      className={`flex flex-col gap-2 rounded-xl border-2 border-navy px-2.5 py-2 ${active ? "bg-yellow/30" : owner === null ? "border-dashed" : ""}`}
    >
      <div className="flex items-center gap-2">
        <Flag country={name} className="h-5 shrink-0" />
        <h3 className="min-w-0 flex-1 truncate">
          <strong>{name}</strong> · {owner ?? "No player lives here"}
        </h3>
        {score !== null && (
          <span className="shrink-0">
            <strong className="font-extrabold text-xl">{score}</strong>{" "}
            {score === 1 ? "point" : "points"}
          </span>
        )}
      </div>
      {tiles && (
        <div className="flex flex-wrap gap-1.5">
          {row(tiles.filter((tile) => !tile.locked))}
          {tiles.length === locked.length && <p className="py-2">No unlocked tiles</p>}
        </div>
      )}
      {owner !== null && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-expanded={isOpen}
            aria-label={`Passport of ${owner}: ${stamps.length} ${stamps.length === 1 ? "stamp" : "stamps"}`}
            onClick={() => setIsOpen(!isOpen)}
            className="flex min-h-11 items-center gap-1.5 rounded-lg pr-2 font-bold underline"
          >
            <PassportCover className="h-10" />
            {stamps.length}
          </button>
          {row(locked)}
        </div>
      )}
      {isOpen && (
        <ul className="grid grid-cols-2 gap-2 rounded-lg bg-teal/15 p-2">
          {stamps.length === 0 && <li className="col-span-2 text-center">No stamps yet</li>}
          {stamps.map((stamp, i) => (
            <StampMark
              // biome-ignore lint/suspicious/noArrayIndexKey: stamps are only ever added
              key={i}
              letter={stamp.letter}
              country={countries[stamp.home] ?? ""}
              tilt={(i % 3) - 1}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

/** A letter on one side and a stamp on the other, which shows as a journey lands on it. */
function TileButton({
  tile: { letter, locked },
  country,
  used,
  effect,
  disabled,
  onTap,
}: {
  tile: Tile;
  country: string;
  used: boolean;
  effect: Effect | null;
  disabled: boolean;
  onTap(): void;
}) {
  const flipped = effect === "claim" || effect === "lock";
  const side =
    "absolute inset-0 flex items-center justify-center rounded-lg border-2 border-navy backface-hidden";
  return (
    <button
      type="button"
      aria-label={`${letter.toUpperCase()}${locked ? ", locked" : ""}`}
      disabled={disabled}
      onClick={onTap}
      className="relative size-11 rounded-lg"
    >
      <span
        className={`relative block size-full transition-transform duration-300 transform-3d motion-reduce:transition-none ${flipped ? "rotate-y-180" : ""}`}
      >
        <span
          className={`${side} font-extrabold text-2xl uppercase ${locked ? "bg-teal" : "bg-white"}`}
        >
          {letter}
          {locked && <Lock className="absolute right-0.5 bottom-0.5 size-3" />}
        </span>
        <span className={`${side} rotate-y-180 bg-white text-coral-deep`}>
          <KindIcon kind={attractionAt(country, letter).kind} className="size-8" />
        </span>
      </span>
      {/* Beside the faces, so that it does not turn with them, and inside their borders. */}
      {(effect || used) && (
        <HighlightFrame
          color={effect ? "coral" : "yellow"}
          className="inset-0.5 rounded-md border-3"
        />
      )}
    </button>
  );
}

const TILTS = ["-rotate-3", "", "rotate-3"];

function StampMark({ letter, country, tilt }: { letter: string; country: string; tilt: number }) {
  const { name, kind } = attractionAt(country, letter);
  return (
    <li
      className={`flex flex-col items-center rounded-lg border-2 border-coral-deep border-dashed bg-white p-1 text-center text-coral-deep text-xs ${TILTS[tilt + 1]}`}
    >
      <span className="flex items-center gap-1 font-extrabold text-lg uppercase leading-none">
        <KindIcon kind={kind} className="size-8" />
        {letter}
      </span>
      <span className="font-bold">{name}</span>
      <span>{country}</span>
    </li>
  );
}
