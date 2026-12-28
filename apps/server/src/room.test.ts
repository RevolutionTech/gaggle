import { defineGame } from "@gaggle/game-kit";
import {
  MAX_PLAYERS,
  type NoticeReason,
  type RoomView,
  type ServerMessage,
} from "@gaggle/protocol";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { z } from "zod";
import { HOST_AWAY_MS, MAX_PEERS, Room } from "./room.ts";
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
  meta: { id: "secrets", name: "Secrets", description: "", minPlayers: 2, maxPlayers: 3 },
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
  room = new Room("BCDF", [secretsGame]);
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
  const rooms = new RoomRegistry([]);
  const created = rooms.create();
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
  room.handle(host, { type: "startGame", gameId: "secrets", playerIds: players.map(idOf) });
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
  room.handle(ann, { type: "startGame", gameId: "nope", playerIds: [idOf(ann), idOf(bob)] });
  room.exit(bob);
  room.handle(ann, {
    type: "startGame",
    gameId: "secrets",
    playerIds: ann.view.players.slice(0, 2).map((p) => p.id),
  });
  expect(ann.view.match).toBeNull();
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
