import type { PlayerId } from "@gaggle/game-kit";
import type { GameUiProps } from "@gaggle/game-kit/client";
import { Button } from "@gaggle/game-kit/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Ant, Basket, Blanket } from "./art.tsx";
import { type Action, type Reveal, ROUNDS, type Table, type View } from "./shared.ts";

type Props = GameUiProps<View, Action>;

export function PlumpedTogether(props: Props) {
  const { view, you } = props;
  const deciding = you !== null && view.waiting.includes(you);
  useScrollToTop(`${view.round}-${view.phase}-${view.reveals.length}-${deciding}`);
  return (
    <div className="flex flex-col gap-5">
      {view.phase !== "over" && (
        <p className="-mb-3 text-center font-medium">
          Round {view.round} of {ROUNDS}
        </p>
      )}
      {view.phase === "bring" ? (
        deciding ? (
          <Bring {...props} />
        ) : (
          <WaitForObjects {...props} />
        )
      ) : view.phase === "match" ? (
        deciding ? (
          <Match {...props} />
        ) : (
          <WaitForMatches {...props} />
        )
      ) : (
        <Unpack {...props} />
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
    window.scrollTo(0, 0);
  }, [screen]);
}

function Bring({ view, online, act }: Props) {
  const [picked, setPicked] = useState<string | null>(null);
  const hand = view.yourHand ?? [];
  const position = picked === null ? -1 : hand.indexOf(picked);
  return (
    <>
      <Intro title="What will you bring?">Pick the object that fits your category best.</Intro>
      <YourCategory category={view.yourCategory} />
      <Blanket>
        <ul aria-label="Your objects" className="flex flex-col gap-3">
          {hand.map((object) => (
            <li key={object}>
              <button
                type="button"
                aria-pressed={picked === object}
                onClick={() => setPicked(picked === object ? null : object)}
                className="min-h-14 w-full rounded-full border-2 border-navy bg-white px-5 font-bold text-xl outline-2 outline-teal -outline-offset-8 aria-pressed:bg-navy aria-pressed:text-white"
              >
                {object}
              </button>
            </li>
          ))}
        </ul>
      </Blanket>
      <Button
        disabled={!online || position === -1}
        onClick={() => act({ type: "bring", object: position })}
      >
        {picked === null ? "Pick an object" : `Bring “${picked}”`}
      </Button>
    </>
  );
}

function WaitForObjects(props: Props) {
  const { view, you, online, act } = props;
  return (
    <>
      <Intro title={you === null ? "Everyone is packing" : "Your object is packed"}>
        <WaitingFor {...props} />
      </Intro>
      {you !== null && (
        <>
          <YourCategory category={view.yourCategory} />
          <Blanket>
            <Card>
              <p>You're bringing</p>
              <p className="font-bold text-xl">{view.yourObject}</p>
            </Card>
          </Blanket>
          <Button variant="secondary" disabled={!online} onClick={() => act({ type: "edit" })}>
            Bring something else
          </Button>
        </>
      )}
      <Standings {...props} />
    </>
  );
}

function Match(props: Props) {
  const { view, you, online, act } = props;
  // Unless a player opens or closes an object, the next one without a match is open.
  const [chosen, setChosen] = useState<{ open: PlayerId | null } | null>(null);
  const table = view.table ?? EMPTY_TABLE;
  const others = table.objects.filter(({ player }) => player !== you);
  const unmatched = others.filter(({ player }) => view.yourMatches[player] === undefined);
  const open = chosen ? chosen.open : (unmatched[0]?.player ?? null);
  const nameOf = nameFinder(props);
  const spare = table.categories.filter(
    (category, i) => category !== view.yourCategory && !Object.values(view.yourMatches).includes(i),
  );

  return (
    <>
      <Intro title="What was each object for?">
        Match each one to a different category. One category is a decoy from the ants.
      </Intro>
      <Blanket>
        {others.map(({ player, object }) => {
          const match = view.yourMatches[player];
          const isOpen = open === player;
          return (
            <ObjectToMatch
              key={player}
              name={nameOf(player)}
              object={object}
              match={match === undefined ? null : (table.categories[match] ?? null)}
              open={isOpen}
              onToggle={() => setChosen({ open: isOpen ? null : player })}
            >
              <ul className="flex flex-col gap-2">
                {table.categories.map((category, i) => {
                  if (category === view.yourCategory) return null;
                  const user = others.find((other) => view.yourMatches[other.player] === i);
                  const isMatch = match === i;
                  return (
                    <li key={category}>
                      <button
                        type="button"
                        aria-pressed={isMatch}
                        disabled={!online}
                        onClick={() => {
                          act({ type: "match", player, category: i });
                          setChosen(null);
                        }}
                        className="min-h-11 w-full rounded-xl border-2 border-navy px-3 py-1.5 text-left font-medium aria-pressed:bg-navy aria-pressed:text-white disabled:opacity-40"
                      >
                        {category}
                        {user && !isMatch && (
                          <span className="block text-sm">Now on “{user.object}”</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </ObjectToMatch>
          );
        })}
      </Blanket>
      {unmatched.length === 0 && <DecoyGuess category={spare[0]} />}
      <Button disabled={!online || unmatched.length > 0} onClick={() => act({ type: "finish" })}>
        {unmatched.length === 0
          ? "I'm done"
          : `${unmatched.length} ${unmatched.length === 1 ? "object" : "objects"} to go`}
      </Button>
      <p className="text-center">
        You brought “{view.yourObject}” for “{view.yourCategory}”.
      </p>
    </>
  );
}

function ObjectToMatch({
  name,
  object,
  match,
  open,
  onToggle,
  children,
}: {
  name: string;
  object: string;
  match: string | null;
  open: boolean;
  onToggle(): void;
  children: ReactNode;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(open);
  // The next object opens by itself, so bring it into view and move the focus along.
  useEffect(() => {
    if (open && !wasOpen.current) {
      button.current?.focus({ preventScroll: true });
      button.current?.scrollIntoView({ block: "nearest" });
    }
    wasOpen.current = open;
  }, [open]);
  return (
    <section
      aria-label={`${name}: ${object}`}
      className="flex flex-col gap-3 rounded-2xl border-2 border-navy bg-white p-3"
    >
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex min-h-11 scroll-mt-4 items-center justify-between gap-3 text-left"
      >
        <span className="flex min-w-0 flex-col">
          <span className="text-sm">{name} brought</span>
          <span className="font-bold text-xl leading-tight">{object}</span>
          {match !== null && <span className="font-medium text-teal-deep">{match}</span>}
        </span>
        <span className="shrink-0 font-bold underline">
          {open ? "Close" : match === null ? "Match" : "Change"}
        </span>
      </button>
      {open && children}
    </section>
  );
}

function WaitForMatches(props: Props) {
  const { view, you, online, act } = props;
  const table = view.table ?? EMPTY_TABLE;
  const nameOf = nameFinder(props);
  return (
    <>
      <Intro title={you === null ? "Everyone is matching" : "Your matches are in"}>
        <WaitingFor {...props} />
      </Intro>
      {you !== null && (
        <Button variant="secondary" disabled={!online} onClick={() => act({ type: "edit" })}>
          Change my matches
        </Button>
      )}
      <Blanket>
        {table.objects.map(({ player, object }) => {
          const match = view.yourMatches[player];
          return (
            <Card key={player}>
              <p className="text-sm">{player === you ? "You" : nameOf(player)} brought</p>
              <p className="font-bold text-xl leading-tight">{object}</p>
              {player === you ? (
                <p className="font-medium">{view.yourCategory}</p>
              ) : (
                match !== undefined && (
                  <p className="font-medium text-teal-deep">{table.categories[match]}</p>
                )
              )}
            </Card>
          );
        })}
      </Blanket>
      {you === null && (
        <section className="flex flex-col gap-2">
          <h3 className="font-bold text-xl">Categories, with one decoy</h3>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {table.categories.map((category) => (
              <li key={category}>{category}</li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** Reveals one object at a time, for everyone together, and then the final scores. */
function Unpack(props: Props) {
  const { view, you, online, act } = props;
  const nameOf = nameFinder(props);
  const table = view.table ?? EMPTY_TABLE;
  const { reveals } = view;
  const upNext = table.objects[reveals.length];
  const newestFirst = reveals.toReversed();
  const over = view.phase === "over";
  const latest = over ? undefined : newestFirst[0];
  const earlier = over ? newestFirst : newestFirst.slice(1);
  const card = (reveal: Reveal) => (
    <Answer key={reveal.player} reveal={reveal} table={table} you={you} nameOf={nameOf} />
  );

  return (
    <>
      {over ? (
        <Winners {...props} />
      ) : (
        <Intro title={latest ? "Unpacking the answers" : "All matched up!"}>
          {latest ? `${reveals.length} of ${table.objects.length}` : "Ready to see who was right?"}
        </Intro>
      )}
      {latest && <Blanket>{card(latest)}</Blanket>}
      {!over && view.decoy !== null && <Decoy category={table.categories[view.decoy]} />}
      {!over && you !== null && (
        <Button disabled={!online} onClick={() => act({ type: "next" })}>
          {upNext
            ? `Reveal ${upNext.player === you ? "your" : `${nameOf(upNext.player)}'s`} “${upNext.object}”`
            : view.round === ROUNDS
              ? "See who won"
              : `Start round ${view.round + 1}`}
        </Button>
      )}
      <Standings {...props} />
      {earlier.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="font-bold text-xl">{over ? "Last answers" : "Earlier this round"}</h3>
          <Blanket>{earlier.map(card)}</Blanket>
        </section>
      )}
      {over && view.decoy !== null && <Decoy category={table.categories[view.decoy]} />}
    </>
  );
}

function Winners(props: Props) {
  const { view, you } = props;
  const nameOf = nameFinder(props);
  if (view.cutShort) {
    return <Intro title="Game over">Too many players left to finish this one.</Intro>;
  }
  const best = view.scores[0]?.points ?? 0;
  const winners = view.scores.filter(({ points }) => points === best);
  const names = winners.map(({ player }) => nameOf(player));
  return (
    <Intro
      title={
        winners.length > 1
          ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)} share the win!`
          : winners[0]?.player === you
            ? "You win!"
            : `${names[0]} wins!`
      }
    >
      with {pointsText(best)}
    </Intro>
  );
}

function Answer({
  reveal: { player, category, guesses },
  table,
  you,
  nameOf,
}: {
  reveal: Reveal;
  table: Table;
  you: PlayerId | null;
  nameOf(id: PlayerId): string;
}) {
  const name = (id: PlayerId) => (id === you ? "You" : nameOf(id));
  const right = guesses.filter((guess) => guess.category === category);
  const wrong = guesses.filter((guess) => guess.category !== category);
  return (
    <Card>
      <p className="text-sm">{name(player)} brought</p>
      <p className="font-bold text-xl leading-tight">
        {table.objects.find((entry) => entry.player === player)?.object}
      </p>
      <p className="text-sm">for</p>
      <p className="font-bold text-lg leading-tight">{table.categories[category]}</p>
      <ul className="mt-2 flex flex-col gap-1 border-navy/20 border-t-2 pt-2">
        {right.length > 0 ? (
          <li className="rounded-lg bg-yellow px-2 py-1">
            <strong>✓ {right.map((guess) => name(guess.player)).join(", ")}</strong>{" "}
            {right.length > 1 ? "got it: +1 each" : "got it: +1"}, and +{right.length} for{" "}
            {player === you ? "you" : nameOf(player)}
          </li>
        ) : (
          <li className="font-bold">Nobody got it</li>
        )}
        {wrong.map((guess) => (
          <li key={guess.player} className="px-2">
            ✗ {name(guess.player)}: {table.categories[guess.category]}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Standings(props: Props) {
  const { view, you } = props;
  const nameOf = nameFinder(props);
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-bold text-xl">Scores</h3>
      <ol aria-label="Scores" className="flex flex-col">
        {view.scores.map(({ player, points }) => (
          <li
            key={player}
            className="flex justify-between gap-3 border-navy/20 border-b-2 py-1.5 last:border-b-0"
          >
            <span className="min-w-0 font-medium">
              {nameOf(player)}
              {player === you && " (you)"}
            </span>
            <span className="shrink-0 font-bold">{pointsText(points)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function YourCategory({ category }: { category: string | null }) {
  return (
    <section
      aria-label="Your category"
      className="flex items-center gap-3 rounded-2xl border-2 border-navy bg-yellow px-4 py-3"
    >
      <Basket className="size-12 shrink-0" />
      <div>
        <p className="text-sm">Your secret category</p>
        <p className="font-extrabold text-xl leading-tight">{category}</p>
      </div>
    </section>
  );
}

const DecoyGuess = ({ category }: { category: string | undefined }) => (
  <AntNote label="You think the decoy is">{category}</AntNote>
);

const Decoy = ({ category }: { category: string | undefined }) => (
  <AntNote label="The ants' decoy was">{category}</AntNote>
);

function AntNote({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border-2 border-navy border-dashed px-4 py-2">
      <Ant className="w-12 shrink-0" />
      <div>
        <p className="text-sm">{label}</p>
        <p className="font-bold">{children}</p>
      </div>
    </div>
  );
}

const Card = ({ children }: { children: ReactNode }) => (
  <div className="rounded-2xl border-2 border-navy bg-white px-4 py-3">{children}</div>
);

function Intro({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div aria-live="polite" className="flex flex-col gap-1 text-center">
      <h2 className="text-balance font-extrabold text-2xl">{title}</h2>
      <p>{children}</p>
    </div>
  );
}

const WaitingFor = (props: Props) => (
  <>Waiting for {props.view.waiting.map(nameFinder(props)).join(", ")}…</>
);

const EMPTY_TABLE: Table = { objects: [], categories: [] };

const pointsText = (points: number) => `${points} ${points === 1 ? "point" : "points"}`;

const nameFinder = (props: Props) => (id: PlayerId) =>
  props.players.find((p) => p.id === id)?.name ?? "Someone";
