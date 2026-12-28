import type { Match } from "@gaggle/game-kit";
import { testEnv } from "@gaggle/game-kit/testing";
import { expect, test } from "vitest";
import { attractionsIn, COUNTRIES } from "./countries.ts";
import { aroundTheWord, HANDS, type State } from "./logic.ts";
import {
  LETTERS,
  pointsFor,
  STEP_MS,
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
const spell = (m: Match, word: string, player = current(m)) => m.act(player, m.phaseKey, { word });
const tile = (m: Match, letter: string) => look(m).tiles.find((t) => t.letter === letter);

const score = (m: Match, seat: number) => {
  const { tiles, stamps } = look(m);
  return scoreOf(tiles, seat, stamps[seat]?.length ?? 0);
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
    rejected: null,
    finalRound: null,
    result: null,
    idle: 0,
    deadline: env.now() + TURN_SECONDS * 1000,
    ...changes,
  };
  return aroundTheWord.restore({ playing: players, state }, env);
}

const effects = (m: Match) => look(m).last?.steps.map((step) => step.effect);

test.each([2, 3, 4, 5, 6])("%i players get more tiles the later they go", (count) => {
  const players = Array.from({ length: count }, (_, i) => `p${i}`);
  const { tiles, countries } = look(aroundTheWord.start(players, testEnv(count)));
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
  // 6 unlocked tiles, 5 for the locked one and 4 stamps.
  expect(score(m, 0)).toEqual({ claimed: 6, locked: 1, total: 15 });
  expect(current(m)).toBe("bob");
});

test("the points shown for a word are what it adds to the score", () => {
  for (const word of ["taxi", "banana", "zebra", "quiz", "tat"]) {
    const m = start(["tbQz", "aiE"]);
    const before = score(m, 0).total;
    spell(m, word);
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

test("a word that is not in the list can be tried again in the same turn", () => {
  const m = start(["tz", "aq"]);
  expect(spell(m, "taxx")).toBe(true);
  expect(look(m)).toMatchObject({ rejected: "taxx", turns: 0, turn: 0 });
  expect(spell(m, "taxx")).toBe(false);
  expect(spell(m, "taxi")).toBe(true);
  expect(look(m)).toMatchObject({ rejected: null, turns: 1, turn: 1 });
});

test("refuses moves out of turn, late or malformed", () => {
  const m = start(["tz", "aq"]);
  expect(spell(m, "taxi", "bob")).toBe(false);
  expect(m.act("ann", "turn-1", { word: "taxi" })).toBe(false);
  for (const word of ["", "TAXI", "ta xi", "a\nb", "a".repeat(31), 5]) {
    expect(m.act("ann", m.phaseKey, { word })).toBe(false);
  }
  expect(look(m)).toMatchObject({ turns: 0, rejected: null });
});

test("once someone runs out of tiles, the round is finished and then one more is played", () => {
  const m = start(["tzq", "a", "sbc"]);
  spell(m, "taxi");
  expect(look(m)).toMatchObject({ finalRound: "next", result: null });
  spell(m, "at");
  // Bob has tiles again, but the end is still coming.
  expect(tile(m, "a")?.home).toBe(1);
  expect(look(m)).toMatchObject({ finalRound: "next", turn: 2 });
  spell(m, "as");
  expect([0, 1, 2].map((seat) => score(m, seat).total)).toEqual([11, 1, 10]);
  for (const turn of [0, 1, 2]) {
    expect(look(m)).toMatchObject({ finalRound: "now", turn, result: null });
    spell(m, "tat");
  }
  expect(m.isOver).toBe(true);
  expect(m.awaiting).toEqual([]);
  expect(m.deadline).toBeNull();
  expect(look(m)).toMatchObject({ turn: null, turns: 6 });
  const totals = [0, 1, 2].map((seat) => score(m, seat).total);
  const winners = [0, 1, 2].filter((seat) => totals[seat] === Math.max(...totals));
  expect(look(m).result).toEqual({ winners, forfeit: false });
});

test("the final round is still played when the last player to go sets it off", () => {
  const m = start(["Ba", "qde"], { seat: 1, turns: 1 });
  spell(m, "aa");
  expect(look(m)).toMatchObject({ finalRound: "now", turn: 0, result: null });
});

test("equal scores are a tie", () => {
  // Bob takes A, which leaves Ann with B locked. Bob has A, D, E, Q and a stamp.
  const m = start(["Ba", "qde"], { seat: 1, turns: 1, finalRound: "now" });
  spell(m, "aa");
  expect(look(m).result).toEqual({ winners: [0, 1], forfeit: false });
});

test("a turn that runs out of time still counts in the final round", () => {
  const env = testEnv(1);
  const m = start(["tz", "aq"], { seat: 1, finalRound: "now" }, env);
  env.advance(TURN_SECONDS * 1000);
  m.expire();
  expect(m.isOver).toBe(true);
});

test("running out of time passes the turn", () => {
  const env = testEnv(1);
  const m = start(["tz", "aq"], {}, env);
  env.advance(TURN_SECONDS * 1000);
  m.expire();
  expect(look(m)).toMatchObject({ turn: 1, last: { seat: 0, word: null } });
  expect(m.deadline).toBe(env.now() + TURN_SECONDS * 1000);
});

test("the next player gets back the time that the replay takes", () => {
  const m = start(["tz", "aq"]);
  spell(m, "taxi");
  expect(m.deadline).toBe(TURN_SECONDS * 1000 + 4 * STEP_MS);
});

test("the clock stops after a round without words, until someone plays", () => {
  const env = testEnv(1);
  const m = start(["tz", "aq"], {}, env);
  for (let i = 0; i < 2; i++) {
    env.advance(TURN_SECONDS * 1000);
    m.expire();
  }
  expect(m.deadline).toBeNull();
  expect(m.awaiting).toEqual(["ann"]);
  spell(m, "taxi");
  expect(m.deadline).not.toBeNull();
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

test("leaving during the final round can end the game", () => {
  const m = start(["tz", "aq", "sb"], { seat: 2, finalRound: "now" });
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
