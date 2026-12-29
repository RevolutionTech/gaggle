import {
  type Answers,
  defineGame,
  type GameContext,
  type PlayerId,
  waitingFor,
} from "@gaggle/game-kit";
import {
  type Action,
  actionSchema,
  type Card,
  DECKS,
  mayPlay,
  meta,
  type Phase,
  type Play,
  SUITS,
  sameCard,
  TRICKS,
  type View,
  winningPlay,
} from "./shared.ts";

interface State {
  phase: Phase;
  round: number;
  /** Counts every deal, including those that replace a round somebody left. */
  deals: number;
  /** Those still playing, in turn order. */
  players: readonly PlayerId[];
  /** Who still has to lead off a round after this one. */
  toLead: readonly PlayerId[];
  /** Who led off this round. */
  starter: PlayerId;
  /** Who leads the current trick. */
  leader: PlayerId;
  hands: Answers<readonly Card[]>;
  /** The cards chosen to pass. Empty once they have changed hands. */
  passes: Answers<Card>;
  /** The card each player was passed this round. */
  gifts: Answers<Card>;
  trick: readonly Play[];
  lastTrick: readonly Play[] | null;
  /** Tricks won this round. */
  tricks: Answers<number>;
  /** Points from this round, once it is finished. */
  earned: Answers<number> | null;
  points: Answers<number>;
  redealtAfter: PlayerId | null;
  cutShort: boolean;
}

export const trickPaperScissors = defineGame<State, Action, View>({
  meta,
  stateVersion: 1,
  actionSchema,

  setup: (players, ctx) =>
    deal(
      {
        phase: "pass",
        round: 0,
        deals: 0,
        players: [...players],
        toLead: [...players],
        starter: "",
        leader: "",
        hands: {},
        passes: {},
        gifts: {},
        trick: [],
        lastTrick: null,
        tricks: {},
        earned: null,
        points: Object.fromEntries(players.map((player) => [player, 0])),
        redealtAfter: null,
        cutShort: false,
      },
      ctx,
    ),

  act(state, action, player, ctx) {
    const { phase, passes } = state;
    const hand = state.hands[player] ?? [];
    switch (action.type) {
      case "pass": {
        const card = hand.find((held) => sameCard(held, action.card));
        if (phase !== "pass" || passes[player] !== undefined || !card) return null;
        return exchangeIfReady({ ...state, passes: { ...passes, [player]: card } });
      }
      case "edit":
        if (phase !== "pass" || passes[player] === undefined) return null;
        return {
          ...state,
          passes: Object.fromEntries(Object.entries(passes).filter(([id]) => id !== player)),
        };
      case "play": {
        const card = hand.find((held) => sameCard(held, action.card));
        if (turn(state) !== player || !card || !mayPlay(hand, state.trick, card)) return null;
        return finishTrickIfReady({
          ...state,
          hands: { ...state.hands, [player]: hand.filter((held) => held !== card) },
          trick: [...state.trick, { player, card }],
        });
      }
      case "next":
        return phase === "score" ? deal(state, ctx) : null;
    }
  },

  view(state, viewer) {
    const { phase, round, players, passes, earned } = state;
    return {
      phase,
      round,
      rounds: round + state.toLead.length,
      seats: players.map((player) => ({
        player,
        points: state.points[player] ?? 0,
        tricks: state.tricks[player] ?? 0,
        earned: earned === null ? null : (earned[player] ?? 0),
      })),
      leader: state.leader,
      turn: turn(state),
      waiting: waiting(state),
      yourHand: viewer === null ? null : (state.hands[viewer] ?? null),
      yourPass: viewer === null ? null : (passes[viewer] ?? null),
      yourGift: viewer === null ? null : (state.gifts[viewer] ?? null),
      trickNumber: Math.min(TRICKS, tricksDone(state) + 1),
      trick: state.trick,
      lastTrick: state.lastTrick,
      redealtAfter: state.redealtAfter,
      cutShort: state.cutShort,
    };
  },

  // Everyone chooses a card to pass at once, so that phase keeps one key.
  phaseKey: (state) => `${state.deals}-${state.phase}-${tricksDone(state)}-${state.trick.length}`,

  awaiting(state) {
    const player = turn(state);
    return player === null ? waiting(state) : [player];
  },

  removePlayer(state, player, ctx) {
    const left: State = {
      ...state,
      players: state.players.filter((id) => id !== player),
      toLead: state.toLead.filter((id) => id !== player),
    };
    if (left.players.length < meta.minPlayers) return { ...left, phase: "over", cutShort: true };
    // A finished round still counts.
    if (left.phase === "score") return left.toLead.length > 0 ? left : { ...left, phase: "over" };
    // The deck depends on the number of players, so this round starts again. It keeps the
    // player who was to lead it off, unless that is who left.
    const { starter } = state;
    return deal(
      {
        ...left,
        round: left.round - 1,
        toLead: starter === player ? left.toLead : [starter, ...left.toLead],
        redealtAfter: player,
      },
      ctx,
    );
  },

  isOver: (state) => state.phase === "over",
});

const tricksDone = ({ tricks }: State) => Object.values(tricks).reduce((sum, n) => sum + n, 0);

const waiting = ({ phase, players, passes }: State): PlayerId[] =>
  phase === "pass" ? waitingFor(players, passes) : [];

function turn({ phase, players, leader, trick }: State): PlayerId | null {
  if (phase !== "play") return null;
  return players[(players.indexOf(leader) + trick.length) % players.length] ?? null;
}

/** Starts the next round, or ends the game if everyone has led one off. */
function deal(state: State, { random }: GameContext): State {
  const { players } = state;
  const [starter, ...toLead] = state.toLead;
  if (starter === undefined) return { ...state, phase: "over" };
  const deck = random.shuffle(cardsFor(players.length));
  const hands = players.map((player, i) => [
    player,
    deck.slice(i * TRICKS, (i + 1) * TRICKS).toSorted(inOrder),
  ]);
  return {
    ...state,
    phase: "pass",
    round: state.round + 1,
    deals: state.deals + 1,
    toLead,
    starter,
    leader: starter,
    hands: Object.fromEntries(hands),
    passes: {},
    gifts: {},
    trick: [],
    lastTrick: null,
    tricks: {},
    earned: null,
  };
}

function cardsFor(playerCount: number): Card[] {
  const deck = DECKS[playerCount];
  if (!deck) throw new Error(`No deck for ${playerCount} players`);
  return SUITS.flatMap((suit) =>
    Array.from({ length: suit === "star" ? deck.star : deck.others }, (_, i) => ({
      suit,
      rank: i + 1,
    })),
  );
}

const inOrder = (a: Card, b: Card) =>
  SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit) || a.rank - b.rank;

/** Once everyone has chosen a card, each goes to the next player. */
function exchangeIfReady(state: State): State {
  if (waiting(state).length > 0) return state;
  const { players, passes, hands } = state;
  const gifts: Record<PlayerId, Card> = {};
  const newHands: Record<PlayerId, readonly Card[]> = {};
  for (const [i, player] of players.entries()) {
    const gift = passes[players.at(i - 1) ?? ""];
    if (!gift) throw new Error("A player has not passed a card");
    gifts[player] = gift;
    const kept = (hands[player] ?? []).filter((card) => card !== passes[player]);
    newHands[player] = [...kept, gift].sort(inOrder);
  }
  return { ...state, phase: "play", hands: newHands, passes: {}, gifts, redealtAfter: null };
}

function finishTrickIfReady(state: State): State {
  const winner = winningPlay(state.trick)?.player;
  if (state.trick.length < state.players.length || winner === undefined) return state;
  const tricks = { ...state.tricks, [winner]: (state.tricks[winner] ?? 0) + 1 };
  const next: State = { ...state, trick: [], lastTrick: state.trick, tricks, leader: winner };
  return tricksDone(next) === TRICKS ? scoreRound(next) : next;
}

/** Each trick is worth a point, but whoever took the most gets nothing, even if tied. */
function scoreRound(state: State): State {
  const { players, tricks } = state;
  const taken = (player: PlayerId) => tricks[player] ?? 0;
  const most = Math.max(...players.map(taken));
  const earned = (player: PlayerId) => (taken(player) === most ? 0 : taken(player));
  return {
    ...state,
    phase: state.toLead.length > 0 ? "score" : "over",
    earned: Object.fromEntries(players.map((player) => [player, earned(player)])),
    points: Object.fromEntries(
      players.map((player) => [player, (state.points[player] ?? 0) + earned(player)]),
    ),
  };
}
