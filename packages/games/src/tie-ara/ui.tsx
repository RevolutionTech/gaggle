import type { PlayerId } from "@gaggle/game-kit";
import type { GameUiProps } from "@gaggle/game-kit/client";
import { Button, HighlightFrame } from "@gaggle/game-kit/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { LotIcon, lotName, tintOf } from "./art.tsx";
import {
  type Action,
  type Attempt,
  type BidCard,
  countOf,
  GLASS_POINTS,
  LOTS_PER_ROUND,
  LOWEST_BID,
  type Lot,
  MOST_TIARAS,
  NECKLACES,
  type Result,
  RINGS,
  ROUNDS,
  SECOND_MOST_TIARAS,
  type View,
} from "./shared.ts";

type Props = GameUiProps<View, Action>;

export function TieAra(props: Props) {
  const { view } = props;
  const screen = `${view.round}-${view.lotNumber}-${view.phase}-${view.attempts.length}`;
  useScrollToTop(screen);
  return (
    <div className="flex flex-col gap-4">
      {view.phase !== "over" && (
        <p className="-mb-2 text-center font-medium">
          Round {view.round} of {ROUNDS} · Lot {view.lotNumber} of {LOTS_PER_ROUND}
        </p>
      )}
      {/* The key forgets which card was picked for the last lot. */}
      {view.phase === "bid" ? (
        <Bidding key={screen} {...props} />
      ) : view.phase === "over" ? (
        <Winners {...props} />
      ) : (
        <Losing key={screen} {...props} />
      )}
      <Collections {...props} />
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

function Bidding(props: Props) {
  const { view, you, online, act } = props;
  const [picked, setPicked] = useState<number | null>(null);
  const nameOf = nameFinder(props);
  const { lot } = view;
  if (!lot) return null;
  const yours = view.seats.find(({ player }) => player === you);
  const mayBid = you !== null && view.bidders.includes(you);
  const deciding = you !== null && view.waiting.includes(you);
  const chosen = deciding ? picked : view.yourBid;
  const value = chosen === null ? undefined : yours?.cards[chosen]?.value;
  const waiting = `Waiting for ${view.waiting.map(nameOf).join(", ")}…`;
  const isTie = view.attempts.length > 0;
  const newRound = view.lotNumber === 1 && view.round > 1 && !isTie;

  const sitsOutNow = view.sittingOut !== null && lot.kind !== "fake";
  // The last result says so too, until it is replaced.
  const sitsOutLater =
    view.sittingOut !== null && lot.kind === "fake" && !view.recent.some(tookCounterfeit);
  const owesLater =
    view.owesPiece !== null && !view.recent.some((result) => leftOwing(result, view.owesPiece));

  function title(): string {
    if (deciding) return isTie ? "You tied! Bid again" : "Place your bid";
    if (mayBid) return "Your bid is in";
    if (isTie) return `${joinNames(view.bidders.map(nameOf))} tied`;
    if (sitsOutNow && view.sittingOut === you) return "You sit out this lot";
    if (sitsOutNow) return `${nameOf(view.sittingOut ?? "")} sits out this lot`;
    return "Everyone is bidding";
  }

  return (
    <>
      <Intro title={title()}>
        {!deciding
          ? waiting
          : lot.kind === "fake"
            ? "It's a fake! The lowest bid has to take it."
            : "The highest bid takes it."}
      </Intro>
      <LotPanel
        lot={lot}
        next={view.next}
        owned={yours?.won ?? null}
        lastInRound={view.lotNumber === LOTS_PER_ROUND}
      />
      {isTie && (
        <History label="Bids so far">
          <Attempts {...props} attempts={view.attempts} />
        </History>
      )}
      {yours && (
        <>
          <BidCards
            cards={yours.cards}
            picked={chosen}
            enabled={deciding}
            onPick={(card) => setPicked(card === picked ? null : card)}
          />
          {deciding ? (
            <Button
              disabled={!online || picked === null}
              onClick={() => picked !== null && act({ type: "bid", card: picked })}
            >
              {value === undefined ? "Pick a card" : `Bid $${value}`}
            </Button>
          ) : (
            mayBid && (
              <Button variant="secondary" disabled={!online} onClick={() => act({ type: "edit" })}>
                Change my bid
              </Button>
            )
          )}
        </>
      )}
      {sitsOutLater && (
        <p className="text-center">
          {view.sittingOut === you
            ? "You still sit"
            : `${nameOf(view.sittingOut ?? "")} still sits`}{" "}
          out the next lot that isn't a fake.
        </p>
      )}
      {owesLater && (
        <p className="text-center">
          {view.owesPiece === you
            ? "You still give up the next jewelry you win."
            : `${nameOf(view.owesPiece ?? "")} still gives up the next jewelry they win.`}
        </p>
      )}
      <Recent {...props} />
      {newRound && (
        <p className="text-center">
          A new round! Everyone has their cards back, and each card that was not used went up by $1.
        </p>
      )}
    </>
  );
}

/** Someone took stolen goods, and has to give something up. */
function Losing(props: Props) {
  const { view, you, online, act } = props;
  const [picked, setPicked] = useState<number | null>(null);
  const nameOf = nameFinder(props);
  const { lot, chooser } = view;
  const yours = view.seats.find(({ player }) => player === you);
  const isYou = you !== null && chooser === you;
  const piece = picked === null ? undefined : yours?.won[picked];
  const name = nameOf(chooser ?? "");

  return (
    <>
      <Intro
        title={isYou ? "Give up a piece of jewelry" : `${name} has to give up a piece of jewelry`}
      >
        {isYou ? "You took the stolen goods, so something has to go back." : `Waiting for ${name}…`}
      </Intro>
      {lot && (
        <LotPanel
          lot={lot}
          next={view.next}
          owned={null}
          lastInRound={view.lotNumber === LOTS_PER_ROUND}
        />
      )}
      {isYou && yours && (
        <>
          <ul aria-label="Your jewelry" className="grid grid-cols-5 gap-2">
            {yours.won.map((won, i) =>
              won.kind === "fake" ? null : (
                // The pieces do not change while this is on screen.
                // biome-ignore lint/suspicious/noArrayIndexKey: identical pieces have no other key
                <li key={i}>
                  <button
                    type="button"
                    aria-label={lotName(won)}
                    aria-pressed={picked === i}
                    onClick={() => setPicked(picked === i ? null : i)}
                    className={`relative flex w-full justify-center rounded-lg border-2 border-navy p-1.5 ${tintOf(won)}`}
                  >
                    <LotIcon lot={won} className="size-10" />
                    {picked === i && (
                      <HighlightFrame color="navy" className="inset-0 rounded-md border-4" />
                    )}
                  </button>
                </li>
              ),
            )}
          </ul>
          <Button
            variant="danger"
            disabled={!online || picked === null}
            onClick={() => picked !== null && act({ type: "lose", index: picked })}
          >
            {picked === null
              ? "Pick a piece of jewelry"
              : `Give up ${piece ? inSentence(piece) : ""}`}
          </Button>
        </>
      )}
      <Recent {...props} />
    </>
  );
}

function LotPanel({
  lot,
  next,
  owned,
  lastInRound,
}: {
  lot: Lot;
  next: Lot | null;
  /** Null for someone who is only watching. */
  owned: readonly Lot[] | null;
  lastInRound: boolean;
}) {
  return (
    <div className="flex items-stretch gap-2">
      <section
        aria-label="Up for auction"
        className={`flex min-w-0 flex-1 items-center gap-2 rounded-2xl border-2 border-navy p-3 ${tintOf(lot)} ${
          lot.kind === "fake" ? "border-dashed" : ""
        }`}
      >
        <LotIcon lot={lot} className="size-16 shrink-0" />
        <div className="min-w-0">
          <h3
            className={`font-extrabold leading-tight ${lot.kind === "fake" ? "text-lg" : "text-xl"}`}
          >
            {lot.kind === "fake" && <span className="block text-sm">Fake!</span>}
            {lotName(lot)}
          </h3>
          {(lot.kind === "ring" || lot.kind === "necklace") && (
            <Totals
              totals={lot.kind === "ring" ? RINGS : NECKLACES}
              reaching={owned === null ? null : countOf(owned, lot.kind) + 1}
            />
          )}
          <p className="text-sm">{worth(lot, owned)}</p>
        </div>
      </section>
      <section
        aria-label="Next up"
        className="flex w-24 shrink-0 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-navy p-1.5 text-center text-sm"
      >
        <h3 className="font-bold">{next && lastInRound ? "Next round" : "Next up"}</h3>
        {next ? (
          <>
            <LotIcon lot={next} className="size-9" />
            <span className="leading-tight">
              {next.kind === "fake" && "Fake: "}
              {next.kind === "brooch" ? "Brooch" : lotName(next)}
              {next.kind === "brooch" && <span className="sr-only"> worth {next.points}</span>}
            </span>
          </>
        ) : (
          <span>This is the last lot</span>
        )}
      </section>
    </div>
  );
}

/** What each size of collection is worth, marking the one that this lot would make. */
function Totals({ totals, reaching }: { totals: readonly number[]; reaching: number | null }) {
  return (
    <p className="whitespace-nowrap font-medium">
      <span className="sr-only">Worth in total: </span>
      {totals.slice(1).map((total, i) => (
        <span key={total}>
          {i > 0 && "/"}
          <span className={i + 1 === reaching ? "font-extrabold underline decoration-2" : ""}>
            {total}
          </span>
        </span>
      ))}
    </p>
  );
}

/** What taking a lot would mean, in terms of what the player already has. */
function worth(lot: Lot, owned: readonly Lot[] | null): string {
  switch (lot.kind) {
    case "brooch":
      return "Worth the points on it.";
    case "ring":
    case "necklace": {
      const totals = lot.kind === "ring" ? RINGS : NECKLACES;
      if (owned === null) return `Points in total for 1 to ${totals.length - 1}.`;
      const count = countOf(owned, lot.kind);
      const gain = (totals[count + 1] ?? 0) - (totals[count] ?? 0);
      return `You have ${count}. One more is worth ${pointsText(gain)}.`;
    }
    case "tiara": {
      const prize = `Most tiaras: ${MOST_TIARAS} points. Second: ${SECOND_MOST_TIARAS}.`;
      return owned === null ? prize : `You have ${countOf(owned, "tiara")}. ${prize}`;
    }
    case "fake":
      if (lot.fake === "stolen" && owned?.every(({ kind }) => kind === "fake")) {
        return "Give up the next piece of jewelry you win.";
      }
      return {
        glass: `Worth ${GLASS_POINTS} points.`,
        stolen: "Give up a piece of jewelry you have won.",
        counterfeit: "Sit out the next lot that isn't a fake.",
      }[lot.fake];
  }
}

/** Sorted by value, as ties and upgrades can change the order. */
const sorted = (cards: readonly BidCard[]) =>
  cards.map((card, index) => ({ ...card, index })).toSorted((a, b) => a.value - b.value);

function BidCards({
  cards,
  picked,
  enabled,
  onPick,
}: {
  cards: readonly BidCard[];
  picked: number | null;
  enabled: boolean;
  onPick(index: number): void;
}) {
  return (
    <ul aria-label="Your bid cards" className="grid grid-cols-5 gap-2">
      {sorted(cards).map(({ value, spent, blocked, index }) => (
        <li key={index}>
          <button
            type="button"
            aria-label={`$${value}${spent ? ", used" : blocked ? ", tied" : ""}`}
            aria-pressed={picked === index}
            disabled={!enabled || spent || blocked}
            onClick={() => onPick(index)}
            className={`relative flex h-14 w-full rounded-md border-2 border-navy p-0.5 font-extrabold text-xl leading-tight ${
              spent || blocked ? "border-dashed bg-white opacity-50" : "bg-green"
            }`}
          >
            {/* The inner frame makes it look like a banknote. */}
            <span
              className={`flex h-full w-full flex-col items-center justify-center rounded-sm ${
                spent || blocked ? "" : "border border-navy/50"
              }`}
            >
              ${value}
              {(spent || blocked) && (
                <span className="font-medium text-xs">{spent ? "Used" : "Tied"}</span>
              )}
            </span>
            {picked === index && (
              <HighlightFrame color="navy" className="inset-0 rounded-sm border-4" />
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

function History({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section
      aria-label={label}
      className="flex flex-col gap-2 rounded-xl border-2 border-navy px-3 py-2 text-sm"
    >
      {children}
    </section>
  );
}

/** How the last lot went. */
function Recent(props: Props) {
  const { view } = props;
  // During a choice, the lot being resolved is already in the list.
  if (view.recent.length === 0) return null;
  return (
    <History label="Last result">
      {view.recent.map((result, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: results have no other key and never move
        <div key={i} className="flex items-center gap-3">
          <LotIcon lot={result.lot} className="size-10 shrink-0" />
          <div className="min-w-0">
            <p className="font-bold text-base">{outcome(props, result)}</p>
            <Attempts {...props} attempts={result.attempts} />
          </div>
        </div>
      ))}
    </History>
  );
}

const tookCounterfeit = ({ lot, taker }: Result) =>
  taker !== null && lot.kind === "fake" && lot.fake === "counterfeit";

const leftOwing = ({ lot, taker }: Result, owesPiece: PlayerId | null) =>
  taker !== null && taker === owesPiece && lot.kind === "fake" && lot.fake === "stolen";

function outcome(props: Props, result: Result): string {
  const { lot, taker, lost } = result;
  const nameOf = nameFinder(props);
  if (taker === null) return `Nobody could break the tie, so nobody got ${inSentence(lot)}.`;
  const who = taker === props.you ? "You" : nameOf(taker);
  const took = `${who} ${lot.kind === "fake" ? "got stuck with" : "won"} ${inSentence(lot)}`;
  if (lost !== null) return `${took} and gave up ${inSentence(lost)}.`;
  // After the last lot, there is nothing left to win.
  if (leftOwing(result, props.view.owesPiece) && props.view.phase !== "over") {
    return `${took}, so ${
      taker === props.you ? "you give" : "they give"
    } up the next jewelry ${taker === props.you ? "you" : "they"} win.`;
  }
  // After the last lot, there is nothing left to sit out.
  return tookCounterfeit(result) && props.view.phase !== "over"
    ? `${took}, so ${taker === props.you ? "you sit" : "they sit"} out one real lot.`
    : `${took}.`;
}

function Attempts({ attempts, ...props }: Props & { attempts: readonly Attempt[] }) {
  const nameOf = nameFinder(props);
  return attempts.map(({ bids, tied }, i) => {
    const value = bids.find(({ player }) => tied.includes(player))?.value ?? 0;
    return (
      // biome-ignore lint/suspicious/noArrayIndexKey: attempts have no other key and never move
      <p key={i}>
        {bids
          .toSorted((a, b) => b.value - a.value)
          .map((bid) => `${nameOf(bid.player)} $${bid.value}`)
          .join(", ")}
        .
        {tied.length > 0 &&
          ` ${joinNames(tied.map(nameOf))} tied${
            value > LOWEST_BID
              ? `, so their $${value}s became $${value - 1}s`
              : `, so they cannot bid those $${value}s again on this lot`
          }.`}
      </p>
    );
  });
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
    <>
      <Intro
        title={
          winners.length > 1
            ? `${joinNames(names)} share the win!`
            : winners[0]?.player === you
              ? "You win!"
              : `${names[0]} wins!`
        }
      >
        with {pointsText(best)}
      </Intro>
      <Recent {...props} />
    </>
  );
}

const KIND_ORDER: readonly Lot["kind"][] = ["ring", "necklace", "tiara", "brooch", "fake"];

/** Everything here is public, so that players can guess what others will bid. */
function Collections(props: Props) {
  const { view, you } = props;
  const nameOf = nameFinder(props);
  const over = view.phase === "over";
  const seats = over ? view.seats.toSorted((a, b) => b.points - a.points) : view.seats;
  return (
    <section className="flex flex-col gap-1">
      <h3 className="font-bold text-xl">Collections</h3>
      <ol aria-label="Collections" className="flex flex-col">
        {seats.map(({ player, points, cards, won }) => (
          <li
            key={player}
            className="flex flex-col gap-1 border-navy/20 border-b-2 py-2 last:border-b-0"
          >
            <span className="flex justify-between gap-3">
              <span className="min-w-0 font-medium">
                {nameOf(player)}
                {player === you && " (you)"}
              </span>
              <span className="shrink-0 font-bold">{pointsText(points)}</span>
            </span>
            {!over && (
              <span className="flex flex-wrap items-center gap-1 text-sm">
                <span className="mr-1">Bids:</span>
                {sorted(cards).map(({ value, spent, blocked, index }) => (
                  <span
                    key={index}
                    className={`min-w-7 rounded border-2 border-navy px-1 text-center font-bold ${
                      spent
                        ? "border-dashed line-through opacity-50"
                        : blocked
                          ? "border-dashed opacity-50"
                          : "bg-green"
                    }`}
                  >
                    ${value}
                    {spent && <span className="sr-only"> used</span>}
                    {blocked && <span className="sr-only"> tied</span>}
                  </span>
                ))}
              </span>
            )}
            {won.length === 0 ? (
              <span className="text-sm">No jewelry yet</span>
            ) : (
              <span className="flex flex-wrap gap-1">
                {won
                  .toSorted((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind))
                  .map((lot, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: identical pieces have no other key
                    <span key={i} className="flex">
                      <LotIcon lot={lot} className="size-7" />
                      <span className="sr-only">{lotName(lot)}</span>
                    </span>
                  ))}
              </span>
            )}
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

const inSentence = (lot: Lot) =>
  `${lot.kind === "fake" ? "the" : "a"} ${lotName(lot).toLowerCase()}`;

const joinNames = (names: readonly string[]) =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

const pointsText = (points: number) => `${points} ${Math.abs(points) === 1 ? "point" : "points"}`;

const nameFinder = (props: Props) => (id: PlayerId) =>
  props.players.find((p) => p.id === id)?.name ?? "Someone";
