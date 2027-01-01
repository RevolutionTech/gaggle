import {
  type Answers,
  defineGame,
  type GameContext,
  type PlayerId,
  waitingFor,
} from "@gaggle/game-kit";
import {
  type Action,
  type Attempt,
  actionSchema,
  type BidCard,
  BROOCHES,
  FAKES,
  LOTS_PER_ROUND,
  LOWEST_BID,
  type Lot,
  meta,
  NECKLACES,
  type Phase,
  type Result,
  RINGS,
  ROUNDS,
  STARTING_BIDS,
  scoreOf,
  TIARAS,
  type View,
} from "./shared.ts";

interface State {
  phase: Phase;
  /** Goes up whenever bids are revealed or a choice is made. */
  step: number;
  players: readonly PlayerId[];
  /** Every lot in the game, in order. Players may see only the current one and the next. */
  lots: readonly Lot[];
  /** The position in `lots` of the one up for auction. */
  current: number;
  bidders: readonly PlayerId[];
  /** Positions in `cards`. Secret until every bidder has chosen. */
  bids: Answers<number>;
  cards: Answers<readonly BidCard[]>;
  won: Answers<readonly Lot[]>;
  attempts: readonly Attempt[];
  recent: readonly Result[];
  chooser: PlayerId | null;
  /** Stays set until they have missed a lot that is not a fake. */
  sittingOut: PlayerId | null;
  /** Took stolen goods with no jewelry, and has yet to win a piece to give up. */
  owesPiece: PlayerId | null;
  cutShort: boolean;
}

export const tieAra = defineGame<State, Action, View>({
  meta,
  stateVersion: 4,
  actionSchema,

  setup: (players, ctx) => ({
    phase: "bid",
    step: 0,
    players: [...players],
    lots: drawLots(ctx),
    current: 0,
    bidders: [...players],
    bids: {},
    cards: Object.fromEntries(
      players.map((player) => [
        player,
        STARTING_BIDS.map((value) => ({ value, spent: false, blocked: false })),
      ]),
    ),
    won: Object.fromEntries(players.map((player) => [player, []])),
    attempts: [],
    recent: [],
    chooser: null,
    sittingOut: null,
    owesPiece: null,
    cutShort: false,
  }),

  act(state, action, player) {
    const { phase, bids, bidders } = state;
    switch (action.type) {
      case "bid": {
        const card = cardsOf(state, player)[action.card];
        if (phase !== "bid" || !bidders.includes(player) || bids[player] !== undefined) return null;
        if (!card || !canBid(card)) return null;
        return revealIfReady({ ...state, bids: { ...bids, [player]: action.card } });
      }
      case "edit":
        if (phase !== "bid" || bids[player] === undefined) return null;
        return { ...state, bids: without(bids, player) };
      case "lose":
        if (state.chooser !== player || !losable(state, player).includes(action.index)) return null;
        return lose(state, player, action.index);
    }
  },

  view(state, viewer) {
    const { phase, players, current, won, bids } = state;
    const over = phase === "over";
    return {
      phase,
      round: Math.min(ROUNDS, Math.floor(current / LOTS_PER_ROUND) + 1),
      lotNumber: (current % LOTS_PER_ROUND) + 1,
      lot: over ? null : (state.lots[current] ?? null),
      next: over ? null : (state.lots[current + 1] ?? null),
      attempts: state.attempts,
      recent: state.recent,
      seats: players.map((player) => ({
        player,
        points: scoreOf(
          won[player] ?? [],
          players.filter((id) => id !== player).map((id) => won[id] ?? []),
        ),
        cards: cardsOf(state, player),
        won: won[player] ?? [],
      })),
      bidders: phase === "bid" ? state.bidders : [],
      sittingOut: phase === "bid" ? state.sittingOut : null,
      owesPiece: state.owesPiece,
      waiting: waiting(state),
      chooser: state.chooser,
      yourBid: viewer === null ? null : (bids[viewer] ?? null),
      cutShort: state.cutShort,
    };
  },

  // Everyone bids at once, so the key stays the same until the bids are revealed.
  phaseKey: ({ step, phase }) => `${step}-${phase}`,

  awaiting: (state) => (state.chooser === null ? waiting(state) : [state.chooser]),

  removePlayer(state, player) {
    const left: State = {
      ...state,
      players: state.players.filter((id) => id !== player),
      bidders: state.bidders.filter((id) => id !== player),
      bids: without(state.bids, player),
      cards: without(state.cards, player),
      won: without(state.won, player),
      sittingOut: state.sittingOut === player ? null : state.sittingOut,
      owesPiece: state.owesPiece === player ? null : state.owesPiece,
    };
    if (left.players.length < 2) return { ...left, phase: "over", chooser: null, cutShort: true };
    if (state.chooser === player) return nextLot({ ...left, step: state.step + 1 });
    if (state.phase !== "bid" || !state.bidders.includes(player)) return left;
    return left.bidders.length < 2
      ? openBidding({ ...left, step: state.step + 1, recent: [] }, left.bidders)
      : revealIfReady(left);
  },

  isOver: (state) => state.phase === "over",
});

/** Some of the deck is left out, so nobody can be sure what is still to come. */
function drawLots({ random }: GameContext): Lot[] {
  const copies = (kind: "ring" | "necklace" | "tiara", count: number) =>
    Array.from({ length: count }, (): Lot => ({ kind }));
  const deck: Lot[] = [
    ...BROOCHES.map((points): Lot => ({ kind: "brooch", points })),
    ...copies("ring", RINGS.length - 1),
    ...copies("necklace", NECKLACES.length - 1),
    ...copies("tiara", TIARAS),
    ...FAKES.map((fake): Lot => ({ kind: "fake", fake })),
  ];
  return random.shuffle(deck).slice(0, ROUNDS * LOTS_PER_ROUND);
}

const without = <T>(answers: Answers<T>, player: PlayerId): Answers<T> =>
  Object.fromEntries(Object.entries(answers).filter(([id]) => id !== player));

const canBid = ({ spent, blocked }: BidCard) => !spent && !blocked;

const cardsOf = ({ cards }: State, player: PlayerId) => cards[player] ?? [];

const waiting = ({ phase, bidders, bids }: State): PlayerId[] =>
  phase === "bid" ? waitingFor(bidders, bids) : [];

function currentLot({ lots, current }: State): Lot {
  const lot = lots[current];
  if (!lot) throw new Error("There is no lot to bid on");
  return lot;
}

const changeCard = (state: State, player: PlayerId, index: number, card: BidCard): State => ({
  ...state,
  cards: {
    ...state.cards,
    [player]: cardsOf(state, player).map((old, i) => (i === index ? card : old)),
  },
});

/**
 * Lets these players bid, or ends the lot if fewer than two of them can. Everyone has a card
 * when a lot starts, as each lot uses up one at most and a round has fewer lots than players
 * have cards. But a tie can block the last of them.
 */
function openBidding(state: State, players: readonly PlayerId[]): State {
  const bidders = players.filter((player) => cardsOf(state, player).some(canBid));
  if (bidders.length < 2) return settle(state, bidders[0] ?? null);
  return { ...state, phase: "bid", bidders, bids: {} };
}

/** Once everyone has bid, spends their cards. The highest bid takes a lot, or the lowest a fake. */
function revealIfReady(state: State): State {
  if (waiting(state).length > 0) return state;
  const played = state.bidders.map((player) => {
    const index = state.bids[player] ?? -1;
    const card = cardsOf(state, player)[index];
    if (!card) throw new Error("A player has not bid");
    return { player, index, value: card.value };
  });
  const values = played.map(({ value }) => value);
  const best = currentLot(state).kind === "fake" ? Math.min(...values) : Math.max(...values);
  const takers = played.filter(({ value }) => value === best).map(({ player }) => player);
  const isTie = takers.length > 1;

  let next: State = {
    ...state,
    step: state.step + 1,
    recent: [],
    attempts: [
      ...state.attempts,
      { bids: played.map(({ player, value }) => ({ player, value })), tied: isTie ? takers : [] },
    ],
  };
  for (const { player, index, value } of played) {
    // A card that ties for the lot comes straight back, worth less, to be bid again. One that
    // cannot go lower is blocked until the next lot, or players could tie with it for ever.
    const returned = isTie && value === best;
    next = changeCard(next, player, index, {
      value: returned ? Math.max(LOWEST_BID, value - 1) : value,
      spent: !returned,
      blocked: returned && value === LOWEST_BID,
    });
  }
  return isTie ? openBidding(next, takers) : settle(next, takers[0] ?? null);
}

const unblock = (cards: State["cards"]): State["cards"] =>
  Object.fromEntries(
    Object.entries(cards).map(([player, hand]) => [
      player,
      hand.map((card) => ({ ...card, blocked: false })),
    ]),
  );

/** Hands over the lot, then moves on unless its taker has to choose something to lose. */
function settle(state: State, taker: PlayerId | null): State {
  const lot = currentLot(state);
  const result: Result = { lot, attempts: state.attempts, taker, lost: null };
  const settled: State = {
    ...state,
    cards: unblock(state.cards),
    bidders: [],
    bids: {},
    attempts: [],
    recent: [...state.recent, result],
  };
  if (taker === null) return nextLot(settled);
  if (lot.kind !== "fake" || lot.fake === "glass") {
    const pieces = [...(state.won[taker] ?? []), lot];
    const kept = { ...settled, won: { ...state.won, [taker]: pieces } };
    if (lot.kind === "fake" || state.owesPiece !== taker) return nextLot(kept);
    return lose({ ...kept, owesPiece: null }, taker, pieces.length - 1);
  }
  if (lot.fake === "counterfeit") return nextLot({ ...settled, sittingOut: taker });
  const choosing: State = { ...settled, phase: "piece", chooser: taker };
  const [first, ...others] = losable(choosing, taker);
  if (first === undefined) return nextLot({ ...settled, owesPiece: taker });
  return others.length === 0 ? lose(choosing, taker, first) : choosing;
}

/** The positions of what the player may give up. Nobody may get rid of a fake this way. */
const losable = ({ won }: State, player: PlayerId): number[] =>
  (won[player] ?? []).flatMap(({ kind }, i) => (kind === "fake" ? [] : [i]));

function lose(state: State, player: PlayerId, index: number): State {
  const pieces = state.won[player] ?? [];
  const lost = pieces[index];
  if (!lost) throw new Error("There is nothing to lose");
  return nextLot({
    ...state,
    step: state.step + 1,
    won: { ...state.won, [player]: pieces.filter((_, i) => i !== index) },
    recent: state.recent.map((result, i) =>
      i === state.recent.length - 1 ? { ...result, lost } : result,
    ),
  });
}

function nextLot(state: State): State {
  const current = state.current + 1;
  const moved: State = {
    ...state,
    current,
    chooser: null,
    // Missing a fake would be a reward, so only a real lot counts.
    sittingOut: currentLot(state).kind === "fake" ? state.sittingOut : null,
    bidders: [],
    bids: {},
    attempts: [],
  };
  if (current >= state.lots.length) return { ...moved, phase: "over" };
  const ready = current % LOTS_PER_ROUND === 0 ? startRound(moved) : moved;
  const isFake = currentLot(ready).kind === "fake";
  return openBidding(
    ready,
    ready.players.filter((player) => isFake || player !== ready.sittingOut),
  );
}

/** Everyone gets their cards back, and those they did not use go up. */
const startRound = (state: State): State => ({
  ...state,
  cards: Object.fromEntries(
    Object.entries(state.cards).map(([player, cards]) => [
      player,
      cards.map(({ value, spent }) => ({
        value: spent ? value : value + 1,
        spent: false,
        blocked: false,
      })),
    ]),
  ),
});
