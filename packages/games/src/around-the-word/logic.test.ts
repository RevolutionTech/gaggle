import type { Match } from "@gaggle/game-kit";
import { testEnv } from "@gaggle/game-kit/testing";
import { expect, test } from "vitest";
import { attractionsIn, COUNTRIES } from "./countries.ts";
import { aroundTheWord, HANDS, type State } from "./logic.ts";
import {
  LETTERS,
  pointsFor,
  RETRY_SECONDS,
  scoreOf,
  type Tile,
  TURN_SECONDS,
  type View,
} from "./shared.ts";
import { isWord } from "./words.ts";

const look = (m: Match) => m.view("a spectator") as View;
const current = (m: Match) => {
  const { players, turn } = look(m);
  return players[turn ?? -1] as string;
};
/** Looks past the view, which hides the tiles between turns. */
const tilesOf = (m: Match) => (m.save().state as State).tiles;
const tile = (m: Match, letter: string) => tilesOf(m).find((t) => t.letter === letter);

const ready = (m: Match, player = current(m)) => m.act(player, m.phaseKey, { type: "ready" });
const vote = (m: Match, player: string, accept = true) =>
  m.act(player, m.phaseKey, { type: "vote", accept });

/** Gets ready first if the turn has not started. */
function spell(m: Match, word: string, player = current(m), timeUp = false): boolean {
  if (look(m).stage === "ready") ready(m);
  return m.act(player, m.phaseKey, { type: "spell", word, timeUp });
}

const score = (m: Match, seat: number) => {
  const { stamps } = look(m);
  return scoreOf(tilesOf(m), seat, stamps[seat]?.length ?? 0);
};

/** Tiles from one string per country, with capitals for locked ones. The rest go in the middle. */
function deal(...hands: string[]): Tile[] {
  return [...LETTERS].map((letter) => {
    const home = hands.findIndex((hand) => hand.toLowerCase().includes(letter));
    const locked = hands.some((hand) => hand.includes(letter.toUpperCase()));
    return { letter, home: home === -1 ? hands.length : home, locked };
  });
}

function start(hands: string[], changes: Partial<State> = {}, env = testEnv(1)): Match {
  const players = ["ann", "bob", "cat"].slice(0, hands.length);
  const state: State = {
    players,
    countries: COUNTRIES.slice(0, hands.length + 1),
    tiles: deal(...hands),
    stamps: players.map(() => []),
    left: [],
    turns: 0,
    seat: 0,
    last: null,
    unlisted: null,
    rejected: null,
    lastRound: false,
    result: null,
    stage: "ready",
    proposal: null,
    attempts: 0,
    deadline: null,
    remaining: 0,
    ...changes,
  };
  return aroundTheWord.restore({ playing: players, state }, env);
}

/** Spells a word that is not in the list, and asks the others about it. */
function propose(m: Match, word: string): boolean {
  spell(m, word);
  return m.act(current(m), m.phaseKey, { type: "propose" });
}

const effects = (m: Match) => look(m).last?.steps.map((step) => step.effect);

test.each([2, 3, 4, 5, 6])("%i players get more tiles the later they go", (count) => {
  const players = Array.from({ length: count }, (_, i) => `p${i}`);
  const m = aroundTheWord.start(players, testEnv(count));
  const tiles = tilesOf(m);
  const { countries } = look(m);
  const sizes = countries.map((_, home) => tiles.filter((t) => t.home === home).length);
  const hands = sizes.slice(0, count);
  expect(hands).toEqual(HANDS[count]);
  expect(hands).toEqual([...new Set(hands)].sort((a, b) => a - b));
  expect(sizes[count]).toBeGreaterThanOrEqual(1);
  expect(tiles.map((t) => t.letter).join("")).toBe(LETTERS);
  expect(new Set(countries).size).toBe(count + 1);
});

test("every country has a different attraction for each letter", () => {
  const names = COUNTRIES.flatMap((country) => {
    expect(attractionsIn(country), country).toHaveLength(LETTERS.length);
    return attractionsIn(country).map(({ name }) => name);
  });
  expect(new Set(names).size).toBe(names.length);
});

test("the word list matches whole words only", () => {
  for (const word of ["aa", "taxi", "banana", "zzz"]) expect(isWord(word), word).toBe(true);
  for (const word of ["taxx", "banan", "q", ""]) expect(isWord(word), word).toBe(false);
});

test("crossing a border claims a tile, or locks one you had", () => {
  const m = start(["tbcd", "aief"]);
  expect(spell(m, "taxi")).toBe(true);
  expect(effects(m)).toEqual(["lock", "claim", "claim", "claim"]);
  expect(tile(m, "t")).toMatchObject({ home: 0, locked: true });
  for (const letter of "axi") expect(tile(m, letter)).toMatchObject({ home: 0, locked: false });
  // The stamps remember where each tile was.
  expect(look(m).stamps).toEqual([
    [
      { letter: "t", home: 0 },
      { letter: "a", home: 1 },
      { letter: "x", home: 2 },
      { letter: "i", home: 1 },
    ],
    [],
  ]);
  // 6 unlocked tiles, 3 for the locked one and 4 stamps.
  expect(score(m, 0)).toEqual({ claimed: 6, locked: 1, total: 13 });
  expect(current(m)).toBe("bob");
});

test("the points shown for a word are what it adds to the score", () => {
  for (const word of ["taxi", "banana", "zebra", "quiz", "tat"]) {
    const m = start(["tbQz", "aiE"]);
    const before = score(m, 0).total;
    spell(m, word);
    expect(look(m).scores[0], word).toBe(score(m, 0).total);
    expect(score(m, 0).total - before, word).toBe(pointsFor(look(m).last?.steps ?? []));
  }
});

test("letters that stay in a country do nothing", () => {
  const m = start(["zq", "taxi"]);
  spell(m, "taxi");
  expect(effects(m)).toEqual(["claim", "stay", "stay", "stay"]);
  expect(tile(m, "a")?.home).toBe(1);
});

test("landing on a tile again in one word locks it, and then does nothing", () => {
  const m = start(["bz", "aq"]);
  spell(m, "banana");
  expect(effects(m)).toEqual(["lock", "claim", "claim", "lock", "lock", "blocked"]);
  for (const letter of "ban") expect(tile(m, letter)).toMatchObject({ home: 0, locked: true });
  expect(look(m).stamps[0]).toHaveLength(5);
});

test("a locked tile can be used but not taken, and still counts as a border", () => {
  const m = start(["tz", "Aq"]);
  spell(m, "tat");
  expect(effects(m)).toEqual(["lock", "blocked", "blocked"]);
  expect(tile(m, "a")).toMatchObject({ home: 1, locked: true });
});

test("nobody sees the tiles until the current player is ready", () => {
  const hands = [
    ["tz", "aq"],
    ["xy", "bcd"],
  ];
  // Whatever was dealt, every player and spectator is sent the same.
  for (const viewer of ["ann", "bob", "a spectator"]) {
    const [one, other] = hands.map((h) => {
      const { scores: _, ...view } = start(h).view(viewer) as View;
      return view;
    });
    expect(one).toEqual(other);
    expect(one?.tiles).toBeNull();
  }

  const m = start(["tz", "aq"]);
  expect(m.deadline).toBeNull();
  expect(ready(m, "bob")).toBe(false);
  expect(m.act("ann", m.phaseKey, { type: "spell", word: "taxi", timeUp: false })).toBe(false);
  expect(ready(m)).toBe(true);
  expect(m.deadline).toBe(TURN_SECONDS * 1000);
  expect(look(m).tiles).toHaveLength(26);
  expect(ready(m)).toBe(false);
  spell(m, "taxi");
  expect(look(m)).toMatchObject({ stage: "ready", tiles: null, turn: 1 });
  expect(m.deadline).toBeNull();
});

test("a word that is not in the list counts once every other player accepts it", () => {
  const m = start(["lz", "oq", "ri"]);
  expect(propose(m, "london")).toBe(true);
  expect(look(m)).toMatchObject({ stage: "vote", proposal: { word: "london", accepted: [] } });
  expect(look(m).tiles).toBeNull();
  expect(m.deadline).toBeNull();
  expect(m.awaiting).toEqual(["bob", "cat"]);
  expect(vote(m, "ann")).toBe(false);
  expect(vote(m, "a spectator")).toBe(false);
  // Both vote on what they saw at the same moment.
  const { phaseKey } = m;
  expect(vote(m, "bob")).toBe(true);
  expect(vote(m, "bob")).toBe(false);
  expect(vote(m, "bob", false)).toBe(false);
  expect(m.awaiting).toEqual(["cat"]);
  expect(m.act("cat", phaseKey, { type: "vote", accept: true })).toBe(true);
  expect(look(m)).toMatchObject({ turn: 1, proposal: null, last: { seat: 0, word: "london" } });
  expect(tile(m, "o")?.home).toBe(0);
});

test("one refusal is enough, and the player carries on with the time they had", () => {
  const env = testEnv(1);
  const m = start(["tz", "aq", "sb"], {}, env);
  ready(m);
  env.advance(30_000);
  propose(m, "taxx");
  // However long the others take.
  env.advance(500_000);
  vote(m, "bob");
  expect(vote(m, "cat", false)).toBe(true);
  expect(look(m)).toMatchObject({ stage: "spell", rejected: "taxx", turns: 0, turn: 0 });
  expect(m.deadline).toBe(env.now() + (TURN_SECONDS - 30) * 1000);
  expect(spell(m, "taxx")).toBe(false);
  // A vote starts from nothing for each new word.
  propose(m, "zaxx");
  expect(look(m).proposal?.accepted).toEqual([]);
  expect(vote(m, "cat", false)).toBe(true);
  expect(spell(m, "taxi")).toBe(true);
  expect(look(m)).toMatchObject({ rejected: null, turns: 1, turn: 1 });
});

test("the player is told that a word is not in the list, and decides whether to ask", () => {
  const m = start(["tz", "aq"]);
  expect(m.act("ann", m.phaseKey, { type: "propose" })).toBe(false);
  expect(spell(m, "taxx")).toBe(true);
  // Nothing has stopped, and nobody else knows.
  expect(m.deadline).toBe(TURN_SECONDS * 1000);
  expect(m.view("ann")).toMatchObject({ stage: "spell", unlisted: "taxx" });
  for (const viewer of ["bob", "a spectator"]) {
    expect(JSON.stringify(m.view(viewer))).not.toContain("taxx");
  }
  expect(m.act("bob", m.phaseKey, { type: "propose" })).toBe(false);
  expect(vote(m, "bob")).toBe(false);
  expect(spell(m, "taxi")).toBe(true);
  expect(look(m)).toMatchObject({ turn: 1, last: { word: "taxi" } });
});

test("a player who is refused at the last moment has time to try again", () => {
  const env = testEnv(1);
  const m = start(["tz", "aq"], {}, env);
  ready(m);
  env.advance(TURN_SECONDS * 1000 - 1);
  propose(m, "taxx");
  vote(m, "bob", false);
  expect(look(m)).toMatchObject({ stage: "spell", rejected: "taxx", turn: 0 });
  expect(m.deadline).toBe(env.now() + RETRY_SECONDS * 1000);
});

test("a player can take back a word, and an old vote on it is ignored", () => {
  const m = start(["tz", "aq"]);
  propose(m, "taxx");
  const { phaseKey } = m;
  expect(m.act("bob", phaseKey, { type: "withdraw" })).toBe(false);
  expect(m.act("ann", phaseKey, { type: "withdraw" })).toBe(true);
  expect(look(m)).toMatchObject({ stage: "spell", rejected: null });
  propose(m, "taxz");
  expect(m.act("bob", phaseKey, { type: "vote", accept: true })).toBe(false);
  expect(look(m).proposal?.accepted).toEqual([]);
});

test("a word handed in when time runs out can still be accepted, if the player asks", () => {
  const handIn = () => {
    const env = testEnv(1);
    const m = start(["tz", "aq"], {}, env);
    ready(m);
    env.advance(TURN_SECONDS * 1000);
    expect(spell(m, "taxx", "ann", true)).toBe(true);
    // The room must not end the turn while they decide.
    m.expire();
    expect(m.view("ann")).toMatchObject({ stage: "confirm", tiles: null, unlisted: "taxx" });
    expect(look(m).unlisted).toBeNull();
    expect(m.awaiting).toEqual(["ann"]);
    return m;
  };
  const act = (m: Match, type: string) => m.act("ann", m.phaseKey, { type });

  const accepted = handIn();
  expect(act(accepted, "propose")).toBe(true);
  expect(look(accepted)).toMatchObject({ stage: "vote", tiles: null, proposal: { late: true } });
  vote(accepted, "bob");
  expect(look(accepted)).toMatchObject({ turn: 1, last: { word: "taxx", refused: null } });

  const refused = handIn();
  act(refused, "propose");
  vote(refused, "bob", false);
  expect(look(refused)).toMatchObject({
    turn: 1,
    stage: "ready",
    rejected: null,
    last: { seat: 0, word: null, refused: "taxx" },
  });

  const dropped = handIn();
  expect(act(dropped, "withdraw")).toBe(true);
  expect(look(dropped)).toMatchObject({ turn: 1, last: { word: null, refused: null } });

  const takenBack = handIn();
  act(takenBack, "propose");
  expect(act(takenBack, "withdraw")).toBe(true);
  expect(look(takenBack)).toMatchObject({ turn: 1, last: { word: null, refused: null } });
});

test("a listed word handed in when time runs out counts, and a refused one is not voted on again", () => {
  const m = start(["tz", "aq"]);
  propose(m, "taxx");
  vote(m, "bob", false);
  expect(spell(m, "taxx", "ann", true)).toBe(false);
  expect(spell(m, "taxi", "ann", true)).toBe(true);
  expect(look(m)).toMatchObject({ turn: 1, last: { word: "taxi" } });
});

test("a vote does not wait for a player who leaves", () => {
  const m = start(["tz", "aq", "sb"]);
  propose(m, "taxx");
  vote(m, "bob");
  m.removePlayer("cat");
  expect(look(m)).toMatchObject({ turn: 1, last: { word: "taxx" } });

  const other = start(["tz", "aq", "sb"]);
  propose(other, "taxx");
  other.removePlayer("ann");
  expect(look(other)).toMatchObject({ turn: 1, stage: "ready", proposal: null });
});

test("refuses moves out of turn, late or malformed", () => {
  const m = start(["tz", "aq"]);
  ready(m);
  expect(spell(m, "taxi", "bob")).toBe(false);
  expect(vote(m, "bob")).toBe(false);
  expect(m.act("ann", m.phaseKey, { type: "withdraw" })).toBe(false);
  expect(m.act("ann", "turn-1", { type: "spell", word: "taxi", timeUp: false })).toBe(false);
  for (const word of ["", "TAXI", "ta xi", "a\nb", "a".repeat(31), 5]) {
    expect(m.act("ann", m.phaseKey, { type: "spell", word, timeUp: false })).toBe(false);
  }
  expect(look(m)).toMatchObject({ turns: 0, stage: "spell", rejected: null });
});

test("once someone runs out of tiles, the round is finished before the game ends", () => {
  const m = start(["tzq", "a", "sbc"]);
  spell(m, "taxi");
  expect(look(m)).toMatchObject({ lastRound: true, result: null });
  spell(m, "at");
  // Bob has tiles again, but it is still the last round.
  expect(tile(m, "a")?.home).toBe(1);
  expect(m.isOver).toBe(false);
  spell(m, "as");
  expect(m.isOver).toBe(true);
  expect(m.awaiting).toEqual([]);
  expect(m.deadline).toBeNull();
  const { result, turn } = look(m);
  expect(turn).toBeNull();
  expect([0, 1, 2].map((seat) => score(m, seat).total)).toEqual([9, 1, 8]);
  expect(result).toEqual({ winners: [0], forfeit: false });
});

test("the last player to go ends the game at once, and an equal score is a tie", () => {
  // Bob takes A, which leaves Ann with B locked. Bob has A, Q and a stamp.
  const m = start(["Ba", "q"], { seat: 1, turns: 1 });
  spell(m, "aa");
  expect(look(m).result).toEqual({ winners: [0, 1], forfeit: false });
});

test("running out of time passes the turn, and the next player's clock waits for them", () => {
  const env = testEnv(1);
  const m = start(["tz", "aq"], {}, env);
  ready(m);
  env.advance(TURN_SECONDS * 1000);
  m.expire();
  expect(look(m)).toMatchObject({ turn: 1, tiles: null, last: { seat: 0, word: null } });
  expect(m.deadline).toBeNull();
  expect(m.awaiting).toEqual(["bob"]);
});

test("the game goes on without a player who leaves, and their tiles stay", () => {
  const m = start(["tz", "a", "sq"]);
  m.removePlayer("ann");
  expect(current(m)).toBe("bob");
  spell(m, "at");
  expect(tile(m, "t")?.home).toBe(1);
  expect(current(m)).toBe("cat");
  // Ann's country is empty of players, so losing its last tile does not end the game.
  spell(m, "zas");
  expect(look(m)).toMatchObject({ turn: 1 });
  const { phaseKey } = m;
  m.removePlayer("cat");
  expect(m.phaseKey).toBe(phaseKey);
  expect(look(m).result).toEqual({ winners: [1], forfeit: true });
});

test("leaving during the last round can end the game", () => {
  const m = start(["tz", "aq", "sb"], { seat: 2, lastRound: true });
  m.removePlayer("cat");
  expect(look(m).result?.forfeit).toBe(false);
});

test("a saved match can be restored and finished", () => {
  const env = testEnv(7);
  const words =
    "taxi banana quiz jumped fox whack glove years zebra vex mix kayak have over jazz queen waltz pickle dog cab frog hymn yolk wives export major squid blaze chum night".split(
      " ",
    );
  let m = aroundTheWord.start(["ann", "bob", "cat"], env);
  for (let i = 0; !m.isOver; i++) {
    expect(i).toBeLessThan(500);
    spell(m, env.random.pick(words));
    m = aroundTheWord.restore(JSON.parse(JSON.stringify(m.save())), env);
  }
  expect(look(m).result?.winners.length).toBeGreaterThan(0);
});
