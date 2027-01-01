import type { PlayerId } from "@gaggle/game-kit";
import type { GameUiProps } from "@gaggle/game-kit/client";
import { Button, HighlightFrame } from "@gaggle/game-kit/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { CardFace, cardName, SUIT_NAMES, SuitIcon } from "./art.tsx";
import {
  type Action,
  type Card,
  mayPlay,
  type Play,
  type Suit,
  sameCard,
  TRICKS,
  TRUMPS,
  type View,
  winningPlay,
} from "./shared.ts";

type Props = GameUiProps<View, Action>;

export function TrickPaperScissors(props: Props) {
  const { view } = props;
  useScrollToTop(`${view.round}-${view.phase}`);
  return (
    <div className="flex flex-col gap-4">
      {view.phase !== "over" && (
        <p className="-mb-2 text-center font-medium">
          Round {view.round} of {view.rounds}
          {view.phase === "play" && ` · Trick ${view.trickNumber} of ${TRICKS}`}
        </p>
      )}
      {view.phase === "pass" ? (
        <Pass {...props} />
      ) : view.phase === "play" ? (
        <Tricks {...props} />
      ) : (
        <Results {...props} />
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

function Pass(props: Props) {
  const { view, you, online, act } = props;
  const [picked, setPicked] = useState<Card | null>(null);
  const nameOf = nameFinder(props);
  const hand = view.yourHand ?? [];
  // A new deal can take away the card that was picked.
  const card = hand.find((held) => picked !== null && sameCard(held, picked));
  const position = view.seats.findIndex(({ player }) => player === you);
  const next = nameOf(view.seats[(position + 1) % view.seats.length]?.player ?? "");
  const deciding = you !== null && view.waiting.includes(you);
  const waiting = `Waiting for ${view.waiting.map(nameOf).join(", ")}…`;

  return (
    <>
      <Intro
        title={
          you === null
            ? "Everyone is passing a card"
            : deciding
              ? `Pass a card to ${next}`
              : `Your card is ready for ${next}`
        }
      >
        {view.redealtAfter !== null &&
          `${nameOf(view.redealtAfter)} left, so the cards were dealt again. `}
        {deciding
          ? `${view.leader === you ? "You lead" : `${nameOf(view.leader)} leads`} the first trick.`
          : waiting}
      </Intro>
      {you !== null && (
        <>
          <Hand
            cards={hand}
            picked={deciding ? card : (view.yourPass ?? undefined)}
            enabled={() => deciding}
            onPick={setPicked}
          />
          {deciding ? (
            <Button disabled={!online || !card} onClick={() => card && act({ type: "pass", card })}>
              {card ? `Pass ${cardName(card)}` : "Pick a card"}
            </Button>
          ) : (
            <Button variant="secondary" disabled={!online} onClick={() => act({ type: "edit" })}>
              Pass something else
            </Button>
          )}
        </>
      )}
      <Beats />
      <Standings {...props} />
    </>
  );
}

function Tricks(props: Props) {
  const { view, you, online, act } = props;
  const [picked, setPicked] = useState<Card | null>(null);
  const nameOf = nameFinder(props);
  const hand = view.yourHand ?? [];
  const yourTurn = you !== null && view.turn === you;
  const allowed = (card: Card) => yourTurn && mayPlay(hand, view.trick, card);
  const choices = hand.filter(allowed);
  // A single choice is picked already, so that it only needs confirming.
  const card =
    choices.length === 1
      ? choices[0]
      : choices.find((held) => picked !== null && sameCard(held, picked));
  const led = view.trick[0]?.card.suit;
  // Between tricks, the last one stays on the table so that everyone sees how it ended.
  const between = led === undefined && view.lastTrick !== null;

  return (
    <>
      <Intro title={yourTurn ? "Your turn" : `${nameOf(view.turn ?? "")}'s turn`}>{note()}</Intro>
      <Table {...props} plays={between ? (view.lastTrick ?? []) : view.trick} done={between} />
      {you !== null && (
        <>
          <Hand
            cards={hand}
            picked={card}
            enabled={allowed}
            dimmed={(held) => yourTurn && !allowed(held)}
            onPick={setPicked}
          />
          <Button disabled={!online || !card} onClick={() => card && act({ type: "play", card })}>
            {card
              ? `Play ${cardName(card)}`
              : yourTurn
                ? "Pick a card"
                : `Waiting for ${nameOf(view.turn ?? "")}…`}
          </Button>
          {view.trickNumber === 1 && view.yourGift && (
            <p className="text-center">You were passed {cardName(view.yourGift)}.</p>
          )}
        </>
      )}
      <Beats led={led} />
      <Standings {...props} />
      {!between && view.lastTrick && <LastTrick {...props} plays={view.lastTrick} />}
    </>
  );

  function note(): string {
    if (led === undefined) {
      const winner = winningPlay(view.lastTrick ?? [])?.player;
      const lead = yourTurn ? "Lead any card." : "";
      if (winner === undefined) return lead || "Leading the first trick.";
      return `${winner === you ? "You" : nameOf(winner)} won the trick. ${lead}`.trim();
    }
    const suit = SUIT_NAMES[led].toLowerCase();
    if (!yourTurn) return `The suit to follow is ${suit}.`;
    return hand.some((held) => held.suit === led)
      ? `You must follow with ${suit}.`
      : `You have no ${suit}, so play any card.`;
  }
}

/** A place for each player's card, in the order that they play. */
function Table({ plays, done, ...props }: Props & { plays: readonly Play[]; done: boolean }) {
  const { view, you } = props;
  const nameOf = nameFinder(props);
  const winner = winningPlay(plays)?.player;
  const from = view.seats.findIndex(({ player }) => player === view.leader);
  // Those who played are listed from the trick, as the winner has the lead once it is done.
  const order = done
    ? plays.map(({ player }) => player)
    : [...view.seats.slice(from), ...view.seats.slice(0, from)].map(({ player }) => player);
  return (
    <ol
      aria-label={done ? "Finished trick" : "This trick"}
      className="flex justify-center gap-2 rounded-2xl border-2 border-navy bg-teal/25 p-2"
    >
      {order.map((player) => {
        const play = plays.find((p) => p.player === player);
        return (
          <li key={player} className="flex w-14 min-w-0 flex-col items-center gap-1 text-center">
            <span className="w-full truncate font-medium text-sm">
              {player === you ? "You" : nameOf(player)}
            </span>
            {play ? (
              <>
                <span className="sr-only">{cardName(play.card)}</span>
                <span aria-hidden="true" className="relative block w-12 rounded-lg">
                  <CardFace card={play.card} />
                  {player === winner && (
                    // Inset, so that the card's own border still shows around it.
                    <HighlightFrame color="yellow" className="inset-0.5 rounded-md border-4" />
                  )}
                </span>
              </>
            ) : (
              <span className="block h-16 w-12 rounded-lg border-2 border-navy border-dashed bg-white/60" />
            )}
            <span className="h-4 whitespace-nowrap font-bold text-xs">
              {player === winner ? (done ? "Won" : "Winning") : ""}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Hand({
  cards,
  picked,
  enabled,
  dimmed = () => false,
  onPick,
}: {
  cards: readonly Card[];
  picked: Card | undefined;
  enabled(card: Card): boolean;
  dimmed?(card: Card): boolean;
  onPick(card: Card | null): void;
}) {
  return (
    <ul aria-label="Your cards" className="grid grid-cols-6 gap-1.5">
      {cards.map((card) => {
        const isPicked = picked !== undefined && sameCard(card, picked);
        return (
          <li key={cardName(card)}>
            <button
              type="button"
              aria-label={cardName(card)}
              aria-pressed={isPicked}
              disabled={!enabled(card)}
              onClick={() => onPick(isPicked ? null : card)}
              className={`relative block w-full rounded-lg ${dimmed(card) ? "opacity-35" : ""}`}
            >
              <CardFace card={card} />
              {isPicked && <HighlightFrame color="navy" className="inset-0 rounded-lg border-5" />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Reminds players what trumps what, or what trumps the suit that was led. */
function Beats({ led }: { led?: Suit | undefined }) {
  const pairs = (["rock", "paper", "scissors"] as const).filter(
    (suit) => led === undefined || suit === led,
  );
  return (
    <section
      aria-label="Trumps"
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-medium text-sm"
    >
      {led === "star" ? (
        <span className="flex items-center gap-1">
          <SuitIcon suit="star" className="size-6" /> Nothing trumps stars
        </span>
      ) : (
        pairs.map((suit) => {
          const trump = TRUMPS[suit] ?? suit;
          return (
            <span key={suit} className="flex items-center gap-1">
              <SuitIcon suit={trump} className="size-6" />
              {led === undefined ? (
                <>
                  <span className="sr-only">{SUIT_NAMES[trump]}</span> trumps{" "}
                  <span className="sr-only">{SUIT_NAMES[suit]}</span>
                </>
              ) : (
                `${SUIT_NAMES[trump]} trumps ${SUIT_NAMES[suit].toLowerCase()}`
              )}
              <SuitIcon suit={suit} className="size-6" />
            </span>
          );
        })
      )}
    </section>
  );
}

function LastTrick({ plays, ...props }: Props & { plays: readonly Play[] }) {
  const nameOf = nameFinder(props);
  const winner = winningPlay(plays)?.player ?? "";
  return (
    <p className="text-sm">
      <strong>Last trick:</strong>{" "}
      {plays.map(({ player, card }) => `${nameOf(player)} ${cardName(card)}`).join(", ")}.{" "}
      {nameOf(winner)} won it.
    </p>
  );
}

function Results(props: Props) {
  const { view, you, online, act } = props;
  return (
    <>
      {view.phase === "over" ? (
        <Winners {...props} />
      ) : (
        <Intro title={`Round ${view.round} is over`}>
          Whoever won the most tricks gets nothing.
        </Intro>
      )}
      {view.lastTrick && <Table {...props} plays={view.lastTrick} done />}
      <Standings {...props} />
      {view.phase === "score" && you !== null && (
        <Button disabled={!online} onClick={() => act({ type: "next" })}>
          Start round {view.round + 1}
        </Button>
      )}
    </>
  );
}

function Winners(props: Props) {
  const { view, you } = props;
  const nameOf = nameFinder(props);
  if (view.cutShort) {
    return <Intro title="Game over">Too many players left to finish this one.</Intro>;
  }
  const best = Math.max(...view.seats.map(({ points }) => points));
  const winners = view.seats.filter(({ points }) => points === best);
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

/** In turn order during play, so that it shows who comes next, and by score at the end. */
function Standings(props: Props) {
  const { view, you } = props;
  const nameOf = nameFinder(props);
  const over = view.phase === "over";
  const seats = over ? view.seats.toSorted((a, b) => b.points - a.points) : view.seats;
  const most = Math.max(...view.seats.map(({ tricks }) => tricks));

  function tricksText({ tricks, earned }: View["seats"][number]): string {
    const won = `${tricks} ${tricks === 1 ? "trick" : "tricks"}`;
    if (earned !== null) {
      // Not worked out from the tricks here, as whoever won the most may have left since.
      return earned > 0 ? `${won}: +${earned}` : tricks > 0 ? `${won}, the most: +0` : `${won}: +0`;
    }
    return tricks > 0 && tricks === most ? `${won}, the most` : won;
  }

  return (
    <section className="flex flex-col gap-1">
      <h3 className="font-bold text-xl">Scores</h3>
      <ol aria-label="Scores" className="flex flex-col">
        {seats.map((seat) => (
          <li
            key={seat.player}
            className="flex items-center justify-between gap-3 border-navy/20 border-b-2 py-1.5 last:border-b-0"
          >
            <span className="min-w-0">
              <span className="font-medium">
                {nameOf(seat.player)}
                {seat.player === you && " (you)"}
              </span>
              {(view.phase === "play" || seat.earned !== null) && (
                <span className="block text-sm">{tricksText(seat)}</span>
              )}
            </span>
            <span className="shrink-0 font-bold">{pointsText(seat.points)}</span>
          </li>
        ))}
      </ol>
    </section>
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

const pointsText = (points: number) => `${points} ${points === 1 ? "point" : "points"}`;

const nameFinder = (props: Props) => (id: PlayerId) =>
  props.players.find((p) => p.id === id)?.name ?? "Someone";
