import { defineGame, type Game } from "@gaggle/game-kit";
import {
  MAX_PLAYERS,
  type NoticeReason,
  type RoomView,
  type ServerMessage,
} from "@gaggle/protocol";
import { afterEach, beforeEach, describe, expect, type MockInstance, test, vi } from "vitest";
import { z } from "zod";
import type { NotifyResult } from "./push.ts";
import {
  HOST_AWAY_MS,
  MAX_PEERS,
  MAX_STREAM_LENGTH,
  RESTART_GRACE_MS,
  Room,
  TIMER_GRACE_MS,
} from "./room.ts";
import { EMPTY_ROOM_TTL_MS, RoomRegistry } from "./rooms.ts";
import { savedRoomSchema } from "./savedRoom.ts";

/** A page open on some device, remembering what the server last told it. */
class Phone {
  readonly received: ServerMessage[] = [];
  readonly token: string;
  constructor(token: string) {
    this.token = token;
  }
  send(message: ServerMessage) {
    this.received.push(message);
  }
  get view(): RoomView {
    const last = this.received.findLast((m) => m.type === "room");
    if (!last) throw new Error("No view received");
    return last.view;
  }
  get notices(): NoticeReason[] {
    return this.received.flatMap((m) => (m.type === "notice" ? [m.reason] : []));
  }
}

/** Each player types a secret, and the game ends when everyone still playing has. */
const secretsGame = defineGame<
  { waiting: string[]; secrets: Record<string, string> },
  { secret: string },
  { yours: string | null; done: number }
>({
  meta: {
    id: "secrets",
    name: "Secrets",
    description: "",
    genres: [],
    minPlayers: 2,
    maxPlayers: 3,
  },
  stateVersion: 1,
  actionSchema: z.object({ secret: z.string() }),
  setup: (players) => ({ waiting: [...players], secrets: {} }),
  act: (state, { secret }, player) =>
    state.waiting.includes(player)
      ? {
          waiting: state.waiting.filter((id) => id !== player),
          secrets: { ...state.secrets, [player]: secret },
        }
      : null,
  view: ({ secrets }, viewer) => ({
    yours: (viewer && secrets[viewer]) ?? null,
    done: Object.keys(secrets).length,
  }),
  phaseKey: () => "writing",
  awaiting: (state) => state.waiting,
  removePlayer: (state, player) => ({
    ...state,
    waiting: state.waiting.filter((id) => id !== player),
  }),
  isOver: (state) => state.waiting.length === 0,
});

let room: Room;

function visit(token: string): Phone {
  const phone = new Phone(token);
  room.enter(phone, token);
  return phone;
}

function join(name: string): Phone {
  const phone = visit(`token-of-${name}`);
  room.handle(phone, { type: "join", name });
  return phone;
}

const idOf = (phone: Phone) => {
  if (!phone.view.you) throw new Error("Not seated");
  return phone.view.you;
};
const hostName = (phone: Phone) =>
  phone.view.players.find((p) => p.id === phone.view.hostId)?.name ?? null;
const names = (phone: Phone) => phone.view.players.map((p) => p.name);

beforeEach(() => {
  vi.useFakeTimers();
  room = new Room("BCDF", secretsGame);
});
afterEach(() => vi.useRealTimers());

test("the first player to join is host, and everyone sees arrivals", () => {
  const visitor = visit("someone");
  expect(visitor.view).toMatchObject({ you: null, hostId: null, players: [] });
  const ann = join("Ann");
  join("Bob");
  expect(names(ann)).toEqual(["Ann", "Bob"]);
  expect(hostName(ann)).toBe("Ann");
  expect(names(visitor)).toEqual(["Ann", "Bob"]);
});

test("a returning device gets its seat back", () => {
  const ann = join("Ann");
  const bob = join("Bob");
  const seat = idOf(bob);
  room.exit(bob);
  expect(ann.view.players[1]).toMatchObject({ name: "Bob", connected: false });

  const back = visit(bob.token);
  expect(back.view.you).toBe(seat);
  expect(ann.view.players[1]).toMatchObject({ name: "Bob", connected: true });
});

test("a player with two tabs is away only when both close", () => {
  const ann = join("Ann");
  const bob = join("Bob");
  const tab = visit(bob.token);
  room.exit(bob);
  expect(ann.view.players[1]?.connected).toBe(true);
  room.exit(tab);
  expect(ann.view.players[1]?.connected).toBe(false);
});

test("joining twice keeps one seat", () => {
  const ann = join("Ann");
  room.handle(ann, { type: "join", name: "Annie" });
  expect(names(ann)).toEqual(["Ann"]);
});

test("rejects a taken name and a full room", () => {
  join("Ann");
  expect(join("ANN").notices).toEqual(["name-taken"]);
  for (let i = 1; i < MAX_PLAYERS; i++) join(`P${i}`);
  const late = join("Late");
  expect(late.notices).toEqual(["room-full"]);
  expect(late.view.players).toHaveLength(MAX_PLAYERS);
});

test("host passes to the longest-present connected player after a minute away", () => {
  const ann = join("Ann");
  const bob = join("Bob");
  const cat = join("Cat");
  room.exit(bob);
  room.exit(ann);
  vi.advanceTimersByTime(HOST_AWAY_MS - 1);
  expect(hostName(cat)).toBe("Ann");
  vi.advanceTimersByTime(1);
  expect(hostName(cat)).toBe("Cat");
  expect(hostName(visit(ann.token))).toBe("Cat");
});

test("a host who returns in time stays host", () => {
  const ann = join("Ann");
  const bob = join("Bob");
  room.exit(ann);
  vi.advanceTimersByTime(HOST_AWAY_MS - 1);
  visit(ann.token);
  vi.advanceTimersByTime(HOST_AWAY_MS * 2);
  expect(hostName(bob)).toBe("Ann");
});

test("when everyone left long ago, the first player back becomes host", () => {
  const ann = join("Ann");
  const bob = join("Bob");
  room.exit(ann);
  room.exit(bob);
  vi.advanceTimersByTime(HOST_AWAY_MS * 5);
  expect(hostName(visit(bob.token))).toBe("Bob");
});

test("host passes on at once when the host leaves", () => {
  const ann = join("Ann");
  const bob = join("Bob");
  room.handle(ann, { type: "leave" });
  expect(names(bob)).toEqual(["Bob"]);
  expect(hostName(bob)).toBe("Bob");
  expect(ann.view.you).toBeNull();
});

test("the host can hand over the role and remove players", () => {
  const ann = join("Ann");
  const bob = join("Bob");
  const cat = join("Cat");
  room.handle(ann, { type: "makeHost", playerId: idOf(bob) });
  expect(hostName(cat)).toBe("Bob");
  room.handle(bob, { type: "remove", playerId: idOf(cat) });
  expect(names(bob)).toEqual(["Ann", "Bob"]);
  expect(cat.view.you).toBeNull();
  expect(cat.notices).toEqual(["removed"]);
});

test("only the host can use host controls", () => {
  const ann = join("Ann");
  const bob = join("Bob");
  const cat = join("Cat");
  const visitor = visit("someone");
  room.handle(visitor, { type: "claim", playerId: idOf(cat) });
  const claimId = ann.view.claims[0]?.id ?? "";
  for (const phone of [bob, visitor]) {
    room.handle(phone, { type: "remove", playerId: idOf(ann) });
    room.handle(phone, { type: "makeHost", playerId: idOf(bob) });
    room.handle(phone, { type: "resolveClaim", claimId, approve: true });
  }
  expect(names(ann)).toEqual(["Ann", "Bob", "Cat"]);
  expect(hostName(ann)).toBe("Ann");
  expect(visitor.view.you).toBeNull();
});

test("the host can give a seat to a player's new device, and the old one loses it", () => {
  const ann = join("Ann");
  const bob = join("Bob");
  const seat = idOf(bob);
  const newPhone = visit("bobs-other-browser");
  room.handle(newPhone, { type: "claim", playerId: seat });
  expect(newPhone.view.pendingClaim).toBe(seat);
  expect(bob.view.claims).toEqual([]);

  const [claim] = ann.view.claims;
  expect(claim?.playerId).toBe(seat);
  room.handle(ann, { type: "resolveClaim", claimId: claim?.id ?? "", approve: true });
  expect(newPhone.view).toMatchObject({ you: seat, pendingClaim: null });
  expect(bob.view.you).toBeNull();
  expect(ann.view.claims).toEqual([]);
});

test("a claim can be denied, cancelled, or dropped by disconnecting", () => {
  const ann = join("Ann");
  const seat = idOf(join("Bob"));
  const visitor = visit("someone");

  room.handle(visitor, { type: "claim", playerId: seat });
  room.handle(ann, { type: "resolveClaim", claimId: ann.view.claims[0]?.id ?? "", approve: false });
  expect(visitor.notices).toEqual(["claim-denied"]);
  expect(visitor.view).toMatchObject({ you: null, pendingClaim: null });

  room.handle(visitor, { type: "claim", playerId: seat });
  room.handle(visitor, { type: "claim", playerId: null });
  expect(ann.view.claims).toEqual([]);

  room.handle(visitor, { type: "claim", playerId: seat });
  room.exit(visitor);
  expect(ann.view.claims).toEqual([]);
});

test("the seat of a connected host cannot be claimed", () => {
  const ann = join("Ann");
  const visitor = visit("someone");
  room.handle(visitor, { type: "claim", playerId: idOf(ann) });
  expect(visitor.view.pendingClaim).toBeNull();
});

test("nobody is ever sent a seat token", () => {
  const phones = [join("Ann"), join("Bob"), visit("someone-secret")];
  const everything = JSON.stringify(phones.map((p) => p.received));
  for (const { token } of phones) expect(everything).not.toContain(token);
});

test("a room expires only after nobody has been connected for a while", () => {
  const rooms = new RoomRegistry([secretsGame]);
  const created = rooms.create(secretsGame);
  if (!created) throw new Error("Room was not created");
  const ann = new Phone("ann");

  vi.advanceTimersByTime(EMPTY_ROOM_TTL_MS - 1);
  rooms.enter(created, ann, ann.token);
  vi.advanceTimersByTime(EMPTY_ROOM_TTL_MS * 2);
  rooms.exit(created, ann);
  vi.advanceTimersByTime(EMPTY_ROOM_TTL_MS - 1);
  expect(rooms.get(created.code)).toBe(created);
  vi.advanceTimersByTime(1);
  expect(rooms.get(created.code)).toBeNull();
});

function start(host: Phone, players: Phone[]) {
  room.handle(host, { type: "startGame", playerIds: players.map(idOf) });
}

function act(phone: Phone, secret: string, matchId = phone.view.match?.id ?? "") {
  room.handle(phone, { type: "act", matchId, phaseKey: "writing", action: { secret } });
}

test("chosen players play while everyone else with a seat watches", () => {
  const [ann, bob, cat] = [join("Ann"), join("Bob"), join("Cat")];
  const visitor = visit("someone");
  start(ann, [bob, cat]);
  expect(ann.view.match).toMatchObject({ gameId: "secrets", isOver: false });
  expect(ann.view.match?.players.map((p) => p.name)).toEqual(["Bob", "Cat"]);
  expect(visitor.view.match).toBeNull();

  act(ann, "from a spectator");
  expect(ann.view.match?.view).toEqual({ yours: null, done: 0 });
  const late = join("Late");
  expect(late.view.match?.view).toEqual({ yours: null, done: 0 });
});

test("a player's secret reaches nobody else", () => {
  const [ann, bob, cat] = [join("Ann"), join("Bob"), join("Cat")];
  start(ann, [ann, bob]);
  act(bob, "swordfish");
  expect(bob.view.match?.view).toEqual({ yours: "swordfish", done: 1 });
  expect(JSON.stringify([ann.received, cat.received])).not.toContain("swordfish");
});

test("only the host starts a game, and only with enough connected players", () => {
  const [ann, bob, cat, dan] = [join("Ann"), join("Bob"), join("Cat"), join("Dan")];
  start(bob, [ann, bob]);
  start(ann, [ann]);
  start(ann, [ann, ann]);
  start(ann, [ann, bob, cat, dan]);
  room.exit(bob);
  room.handle(ann, {
    type: "startGame",
    playerIds: ann.view.players.slice(0, 2).map((p) => p.id),
  });
  expect(ann.view.match).toBeNull();
});

test("a restored room keeps its game, unless that was withdrawn", () => {
  const other = { ...secretsGame, meta: { ...secretsGame.meta, id: "other" } };
  room = new Room("BCDF", other);
  const [ann, bob] = [join("Ann"), join("Bob")];
  start(ann, [ann, bob]);
  expect(bob.view.match?.gameId).toBe("other");
  reload([secretsGame, other]);
  expect(visit(ann.token).view.gameId).toBe("other");
  reload([secretsGame]);
  expect(visit(ann.token).view).toMatchObject({ gameId: "secrets", match: null });
});

test("rooms saved before games were chosen first still open", () => {
  const [ann, bob] = [join("Ann"), join("Bob")];
  start(ann, [ann, bob]);
  const { gameId: _, ...old } = room.save();
  room = Room.restore(savedRoomSchema.parse(old), [timedGame, secretsGame]);
  expect(visit(ann.token).view).toMatchObject({ gameId: "secrets", match: { gameId: "secrets" } });
});

test("a rematch starts only once the match is over, and ignores moves from the last one", () => {
  const [ann, bob] = [join("Ann"), join("Bob")];
  start(ann, [ann, bob]);
  const first = ann.view.match?.id;
  start(ann, [ann, bob]);
  expect(ann.view.match?.id).toBe(first);

  act(ann, "one");
  act(bob, "two");
  expect(ann.view.match?.isOver).toBe(true);
  start(ann, [ann, bob]);
  expect(ann.view.match).toMatchObject({ isOver: false, view: { yours: null, done: 0 } });
  expect(ann.view.match?.id).not.toBe(first);
  act(ann, "late", first);
  expect(ann.view.match?.view).toEqual({ yours: null, done: 0 });
});

test("a player who disconnects keeps their place in the match", () => {
  const [ann, bob] = [join("Ann"), join("Bob")];
  start(ann, [ann, bob]);
  act(bob, "swordfish");
  room.exit(bob);
  expect(ann.view.match?.isOver).toBe(false);
  expect(visit(bob.token).view.match?.view).toEqual({ yours: "swordfish", done: 1 });
});

test("a player who leaves or is removed drops out, but keeps their name", () => {
  const [ann, bob, cat] = [join("Ann"), join("Bob"), join("Cat")];
  start(ann, [ann, bob, cat]);
  act(ann, "one");
  room.handle(bob, { type: "leave" });
  expect(ann.view.match?.isOver).toBe(false);
  room.handle(ann, { type: "remove", playerId: idOf(cat) });
  expect(ann.view.match?.isOver).toBe(true);
  expect(ann.view.match?.players.map((p) => p.name)).toEqual(["Ann", "Bob", "Cat"]);
});

test("a player can change their name, even during a match, but not to one that is taken", () => {
  const [ann, bob] = [join("Ann"), join("Bob")];
  start(ann, [ann, bob]);
  room.handle(bob, { type: "rename", name: "ANN" });
  expect(bob.notices).toEqual(["name-taken"]);
  expect(names(ann)).toEqual(["Ann", "Bob"]);

  room.handle(bob, { type: "rename", name: "BOB" });
  expect(names(ann)).toEqual(["Ann", "BOB"]);
  room.handle(bob, { type: "rename", name: "Rob" });
  expect(names(ann)).toEqual(["Ann", "Rob"]);
  expect(ann.view.match?.players.map((p) => p.name)).toEqual(["Ann", "Rob"]);
  expect(bob.notices).toHaveLength(1);
  reload([secretsGame]);
  expect(names(visit(ann.token))).toEqual(["Ann", "Rob"]);

  const visitor = visit("someone");
  room.handle(visitor, { type: "rename", name: "Eve" });
  expect(names(visitor)).toEqual(["Ann", "Rob"]);
});

test("only the host can end a game", () => {
  const [ann, bob] = [join("Ann"), join("Bob")];
  start(ann, [ann, bob]);
  room.handle(bob, { type: "endGame" });
  expect(ann.view.match).not.toBeNull();
  room.handle(ann, { type: "endGame" });
  expect(bob.view.match).toBeNull();
});

test("a crowded room turns away visitors, but not its own players", () => {
  const ann = join("Ann");
  room.exit(ann);
  for (let i = 0; i < MAX_PEERS; i++) visit(`visitor-${i}`);
  expect(room.enter(new Phone("one more"), "one more")).toBe(false);
  expect(room.enter(ann, ann.token)).toBe(true);
});

const reload = (games = [secretsGame]) => {
  room = Room.restore(savedRoomSchema.parse(JSON.parse(JSON.stringify(room.save()))), games);
};

test("a restored room keeps its players, host and match", () => {
  const [ann, bob, cat] = [join("Ann"), join("Bob"), join("Cat")];
  start(ann, [ann, bob]);
  act(bob, "swordfish");
  const before = bob.view;
  reload();

  const bobAgain = visit(bob.token);
  expect(bobAgain.view.players.map((p) => p.connected)).toEqual([false, true, false]);
  visit(ann.token);
  visit(cat.token);
  expect(bobAgain.view).toEqual(before);
  act(bobAgain, "again");
  expect(bobAgain.view.match?.view).toEqual({ yours: "swordfish", done: 1 });
});

test("the host has a full minute to return after a restart", () => {
  const [ann, bob] = [join("Ann"), join("Bob")];
  reload();
  const bobAgain = visit(bob.token);
  vi.advanceTimersByTime(HOST_AWAY_MS - 1);
  expect(hostName(bobAgain)).toBe("Ann");
  visit(ann.token);
  vi.advanceTimersByTime(HOST_AWAY_MS);
  expect(hostName(bobAgain)).toBe("Ann");
});

test("a match saved by an incompatible game returns the room to its lobby", () => {
  const [ann, bob] = [join("Ann"), join("Bob")];
  start(ann, [ann, bob]);
  reload([{ ...secretsGame, stateVersion: 2 }]);
  expect(visit(ann.token).view).toMatchObject({ match: null, players: [{}, {}] });
});

/** Ann may stream until time runs out, which moves on to a second, untimed phase. */
const timedGame = defineGame<
  { phase: number; deadline: number | null; players: string[] },
  "finish",
  { phase: number }
>({
  meta: { id: "timed", name: "Timed", description: "", genres: [], minPlayers: 2, maxPlayers: 3 },
  stateVersion: 1,
  actionSchema: z.literal("finish"),
  setup: (players, { now }) => ({ phase: 0, deadline: now + 10_000, players: [...players] }),
  act: (state) => ({ ...state, phase: 2, deadline: null }),
  view: ({ phase }) => ({ phase }),
  phaseKey: (state) => `phase-${state.phase}`,
  awaiting: (state) => state.players.slice(0, 1),
  removePlayer: (state) => state,
  isOver: (state) => state.phase === 2,
  timer: {
    deadline: (state) => state.deadline,
    expire: (state) => ({ ...state, phase: 1, deadline: null }),
  },
  stream: {
    chunkSchema: z.string(),
    maySend: (state, player) => player === state.players[0],
  },
});

function startTimed(...names: string[]): Phone[] {
  room = new Room("BCDF", timedGame);
  const phones = names.map(join);
  const [ann, bob] = phones as [Phone, Phone];
  room.handle(ann, { type: "startGame", playerIds: [idOf(ann), idOf(bob)] });
  return phones;
}

function stream(phone: Phone, chunk: unknown, reset = false) {
  const { id: matchId = "", phaseKey = "" } = phone.view.match ?? {};
  room.handle(phone, { type: "stream", matchId, phaseKey, reset, chunk });
}

const streamed = (phone: Phone) =>
  phone.received.flatMap((m) => (m.type === "stream" ? [[m.reset, m.chunks]] : []));

test("a phase times out shortly after its deadline", () => {
  const [ann] = startTimed("Ann", "Bob") as [Phone];
  expect(ann.view.match?.timeLeftMs).toBe(10_000);
  vi.advanceTimersByTime(4_000);
  const bob = visit("token-of-Bob");
  expect(bob.view.match?.timeLeftMs).toBe(6_000);
  vi.advanceTimersByTime(6_000 + TIMER_GRACE_MS - 1);
  expect(ann.view.match?.phaseKey).toBe("phase-0");
  vi.advanceTimersByTime(1);
  expect(ann.view.match).toMatchObject({ phaseKey: "phase-1", timeLeftMs: null });
});

test("a restart gives everyone time to return before a phase times out", () => {
  const [ann] = startTimed("Ann", "Bob") as [Phone];
  vi.advanceTimersByTime(9_000);
  reload([timedGame]);
  vi.advanceTimersByTime(5_000);
  const back = visit(ann.token);
  expect(back.view.match).toMatchObject({
    phaseKey: "phase-0",
    timeLeftMs: RESTART_GRACE_MS - 5_000,
  });
  vi.advanceTimersByTime(RESTART_GRACE_MS);
  expect(back.view.match?.phaseKey).toBe("phase-1");
});

test("a game that breaks when its time runs out returns the room to its lobby", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const stuck = defineGame({
    meta: timedGame.meta,
    stateVersion: 1,
    actionSchema: z.never(),
    setup: () => ({}),
    act: () => null,
    view: () => ({}),
    phaseKey: () => "",
    awaiting: () => [],
    removePlayer: (state) => state,
    isOver: () => false,
    timer: { deadline: () => 1, expire: (state) => state },
  });
  room = new Room("BCDF", stuck);
  const [ann, bob] = [join("Ann"), join("Bob")];
  room.handle(ann, { type: "startGame", playerIds: [idOf(ann), idOf(bob)] });
  expect(ann.view.match).not.toBeNull();
  vi.advanceTimersByTime(TIMER_GRACE_MS);
  expect(ann.view.match).toBeNull();
  expect(log).toHaveBeenCalledOnce();
  log.mockRestore();
});

/** Secrets, with one rule that throws once `isBroken` is set. */
function breakableGame(rule: "view" | "phaseKey" | "awaiting" | "deadline") {
  const broken = { isBroken: false };
  const check = (name: string) => {
    if (broken.isBroken && name === rule) throw new Error("Ann's secret");
  };
  const game = defineGame<{ players: readonly string[] }, never, null>({
    meta: secretsGame.meta,
    stateVersion: 1,
    actionSchema: z.never(),
    setup: (players) => ({ players }),
    act: () => null,
    view: () => {
      check("view");
      return null;
    },
    phaseKey: () => {
      check("phaseKey");
      return "";
    },
    awaiting: ({ players }) => {
      check("awaiting");
      return players;
    },
    removePlayer: (state) => state,
    isOver: () => false,
    timer: {
      deadline: () => {
        check("deadline");
        return Date.now() + 10 * HOST_AWAY_MS;
      },
      expire: (state) => state,
    },
  });
  return { game, broken };
}

describe.each(["view", "phaseKey", "awaiting", "deadline"] as const)(
  "a game whose %s breaks returns the room to its lobby",
  (rule) => {
    let log: MockInstance<typeof console.error>;
    let ann: Phone;
    let bob: Phone;
    let broken: { isBroken: boolean };
    let game: Game;

    beforeEach(() => {
      log = vi.spyOn(console, "error").mockImplementation(() => {});
      ({ game, broken } = breakableGame(rule));
      room = new Room("BCDF", game);
      ann = join("Ann");
      bob = join("Bob");
      room.handle(ann, { type: "startGame", playerIds: [idOf(ann), idOf(bob)] });
      expect(ann.view.match).not.toBeNull();
    });

    afterEach(() => log.mockRestore());

    const expectLobby = (phone: Phone) => {
      expect(phone.view.match).toBeNull();
      expect(names(phone)).toEqual(["Ann", "Bob"]);
      expect(log).toHaveBeenCalledOnce();
      const [line] = log.mock.calls[0] ?? [];
      const match = expect.any(String);
      expect(JSON.parse(line)).toMatchObject({ event: "game-failed", room: "BCDF", match });
      expect(line).not.toContain("Ann");
    };

    test("when someone enters", () => {
      broken.isBroken = true;
      expectLobby(visit(bob.token));
      expectLobby(ann);
    });

    test("when someone disconnects", () => {
      broken.isBroken = true;
      room.exit(bob);
      expectLobby(ann);
    });

    test("when the host has been away for too long", () => {
      room.exit(ann);
      broken.isBroken = true;
      vi.advanceTimersByTime(HOST_AWAY_MS);
      expectLobby(bob);
      expect(hostName(bob)).toBe("Bob");
    });

    test("when the room is restored", () => {
      const saved = room.save();
      broken.isBroken = true;
      room = Room.restore(saved, [game]);
      expectLobby(visit(ann.token));
    });
  },
);

test("streams reach everyone with a seat, at once or on arrival", () => {
  const [ann, bob, cat] = startTimed("Ann", "Bob", "Cat") as [Phone, Phone, Phone];
  const visitor = visit("visitor");
  stream(ann, "a");
  stream(ann, "b");
  stream(bob, "not allowed");
  stream(ann, { not: "a string" });
  for (const phone of [bob, cat])
    expect(streamed(phone)).toEqual([
      [false, ["a"]],
      [false, ["b"]],
    ]);
  expect(streamed(ann)).toEqual([]);
  expect(streamed(visitor)).toEqual([]);

  expect(streamed(visit(bob.token))).toEqual([[true, ["a", "b"]]]);
  stream(ann, "fresh", true);
  expect(streamed(bob).at(-1)).toEqual([true, ["fresh"]]);
  room.handle(visitor, { type: "join", name: "Dan" });
  expect(streamed(visitor)).toEqual([[true, ["fresh"]]]);
});

test("streams are forgotten when the phase changes, and cannot grow without limit", () => {
  const [ann, bob] = startTimed("Ann", "Bob") as [Phone, Phone];
  const half = "x".repeat(MAX_STREAM_LENGTH / 2);
  stream(ann, half);
  stream(ann, half);
  expect(streamed(bob)).toHaveLength(1);
  stream(ann, half, true);
  expect(streamed(bob)).toHaveLength(2);
  vi.advanceTimersByTime(10_000 + TIMER_GRACE_MS);
  expect(streamed(visit(bob.token))).toEqual([]);
});

/** A room whose players all want notifications. `pushed` lists who was sent one. */
function startNotifying(game: Game, ...names: string[]) {
  const pushed: string[] = [];
  const notifyTurn = vi.fn(async (endpoint: string) => {
    pushed.push(endpoint);
    return "sent" as NotifyResult;
  });
  room = new Room("BCDF", game, () => {}, notifyTurn);
  const phones = names.map(join);
  phones.forEach((phone, i) => {
    room.handle(phone, { type: "notify", endpoint: names[i] ?? null });
  });
  return { phones, pushed, notifyTurn };
}

const look = (phone: Phone, visible: boolean) => room.handle(phone, { type: "visible", visible });

test("notifies those who have to act and are not looking, once for each turn", () => {
  const { phones, pushed } = startNotifying(secretsGame, "Ann", "Bob", "Cat");
  const [ann, bob, cat] = phones as [Phone, Phone, Phone];
  look(bob, false);
  look(cat, false);
  start(ann, [ann, bob]);
  expect(pushed).toEqual(["Bob"]);

  // Nothing that happens during the same turn repeats it.
  act(ann, "one");
  room.exit(bob);
  visit(bob.token);
  expect(pushed).toEqual(["Bob"]);
});

test("notifies a player whose phone is gone, but not one with another page on screen", () => {
  const { phones, pushed } = startNotifying(timedGame, "Ann", "Bob");
  const [ann, bob] = phones as [Phone, Phone];
  room.handle(ann, { type: "startGame", playerIds: [idOf(ann), idOf(bob)] });
  const tab = visit(ann.token);
  look(ann, false);
  room.exit(tab);
  expect(pushed).toEqual([]);
  room.exit(ann);
  vi.advanceTimersByTime(10_000 + TIMER_GRACE_MS);
  expect(pushed).toEqual(["Ann"]);
});

test("a second visible page stops notifications", () => {
  const { phones, pushed } = startNotifying(secretsGame, "Ann", "Bob");
  const [ann, bob] = phones as [Phone, Phone];
  visit(bob.token);
  look(bob, false);
  start(ann, [ann, bob]);
  expect(pushed).toEqual([]);
});

test("notifications can be turned off, and stop when the address no longer works", async () => {
  const { phones, notifyTurn } = startNotifying(secretsGame, "Ann", "Bob");
  const [ann, bob] = phones as [Phone, Phone];
  look(ann, false);
  look(bob, false);
  room.handle(bob, { type: "notify", endpoint: null });
  notifyTurn.mockResolvedValue("gone");
  start(ann, [ann, bob]);
  expect(notifyTurn.mock.calls).toEqual([["Ann"]]);
  await vi.advanceTimersByTimeAsync(0);
  expect(room.save().players.map((p) => p.pushEndpoint)).toEqual([null, null]);
});

test("notification addresses are saved, but never sent to anyone or repeated on restart", () => {
  const { phones } = startNotifying(secretsGame, "Ann", "Bob");
  const [ann, bob] = phones as [Phone, Phone];
  room.handle(ann, { type: "notify", endpoint: "secret-address" });
  start(ann, [ann, bob]);
  expect(JSON.stringify([ann.received, bob.received])).not.toContain("secret-address");

  const saved = savedRoomSchema.parse(JSON.parse(JSON.stringify(room.save())));
  expect(saved.players[0]?.pushEndpoint).toBe("secret-address");
  const notifyTurn = vi.fn(async () => "sent" as const);
  room = Room.restore(saved, [secretsGame], () => {}, notifyTurn);
  const annAgain = visit(ann.token);
  expect(notifyTurn).not.toHaveBeenCalled();

  look(annAgain, false);
  act(annAgain, "one");
  act(visit(bob.token), "two");
  start(annAgain, [annAgain, bob]);
  expect(notifyTurn).toHaveBeenCalledWith("secret-address");
});

/** Plays a whole match, which asks both players to act once. */
function playMatch(ann: Phone, bob: Phone) {
  start(ann, [ann, bob]);
  act(ann, "one");
  act(bob, "two");
}

/** Ann is looking at the room and Bob is not. */
function startWithBobAway() {
  const notifying = startNotifying(secretsGame, "Ann", "Bob");
  const [ann, bob] = notifying.phones as [Phone, Phone];
  look(bob, false);
  return { ...notifying, ann, bob };
}

test("sends no more notifications until the player has looked", () => {
  const { ann, bob, pushed } = startWithBobAway();
  playMatch(ann, bob);
  playMatch(ann, bob);
  playMatch(ann, bob);
  expect(pushed).toEqual(["Bob"]);

  look(bob, true);
  look(bob, false);
  playMatch(ann, bob);
  expect(pushed).toEqual(["Bob", "Bob"]);
});

test("a page that only reconnects has not looked", () => {
  const { ann, bob, pushed } = startWithBobAway();
  playMatch(ann, bob);
  room.exit(bob);
  const back = visit(bob.token);
  look(back, false);
  playMatch(ann, back);
  expect(pushed).toEqual(["Bob"]);
});

test("a notification that could not be sent does not hold back the next", async () => {
  const { ann, bob, notifyTurn } = startWithBobAway();
  notifyTurn.mockResolvedValueOnce("failed");
  playMatch(ann, bob);
  await vi.advanceTimersByTimeAsync(0);
  playMatch(ann, bob);
  expect(notifyTurn.mock.calls).toEqual([["Bob"], ["Bob"]]);
});

test("a new notification address has nothing pending", () => {
  const { ann, bob, pushed } = startWithBobAway();
  playMatch(ann, bob);
  room.handle(bob, { type: "notify", endpoint: "Bob again" });
  playMatch(ann, bob);
  expect(pushed).toEqual(["Bob", "Bob again"]);
});

test("a restart does not repeat a pending notification", () => {
  const { ann, bob } = startWithBobAway();
  playMatch(ann, bob);

  const saved = savedRoomSchema.parse(JSON.parse(JSON.stringify(room.save())));
  const notifyTurn = vi.fn(async () => "sent" as const);
  room = Room.restore(saved, [secretsGame], () => {}, notifyTurn);
  const annAgain = visit(ann.token);
  const bobAgain = visit(bob.token);
  look(bobAgain, false);
  playMatch(annAgain, bobAgain);
  expect(notifyTurn).not.toHaveBeenCalled();
});

test("rooms saved before notifications could be pending still open", () => {
  join("Ann");
  const saved = room.save();
  const players = saved.players.map(({ hasPendingNotification: _, ...player }) => player);
  expect(savedRoomSchema.parse({ ...saved, players })).toEqual(saved);
});

test("rooms saved before there were notifications still open", () => {
  join("Ann");
  const saved = room.save();
  const players = saved.players.map(({ pushEndpoint: _, ...player }) => player);
  expect(savedRoomSchema.parse({ ...saved, players })).toEqual(saved);
});

test("a device that loses its seat gets no more notifications for it", () => {
  const { phones } = startNotifying(secretsGame, "Ann", "Bob");
  const [ann, bob] = phones as [Phone, Phone];
  const newPhone = visit("new phone");
  room.handle(newPhone, { type: "claim", playerId: idOf(bob) });
  const claimId = ann.view.claims[0]?.id ?? "";
  room.handle(ann, { type: "resolveClaim", claimId, approve: true });
  expect(room.save().players[1]).toMatchObject({ token: "new phone", pushEndpoint: null });
});
