import {
  MAX_PLAYERS,
  type NoticeReason,
  type RoomView,
  type ServerMessage,
} from "@gaggle/protocol";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { HOST_AWAY_MS, Room } from "./room.ts";
import { EMPTY_ROOM_TTL_MS, RoomRegistry } from "./rooms.ts";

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
  room = new Room("BCDF");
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
  const rooms = new RoomRegistry();
  const code = rooms.create()?.code ?? "";
  const ann = new Phone("ann");

  vi.advanceTimersByTime(EMPTY_ROOM_TTL_MS - 1);
  const entered = rooms.enter(code, ann, ann.token);
  if (!entered) throw new Error("Room expired early");
  vi.advanceTimersByTime(EMPTY_ROOM_TTL_MS * 2);
  rooms.exit(entered, ann);
  vi.advanceTimersByTime(EMPTY_ROOM_TTL_MS - 1);
  rooms.exit(rooms.enter(code, ann, ann.token) ?? entered, ann);
  vi.advanceTimersByTime(EMPTY_ROOM_TTL_MS);
  expect(rooms.enter(code, ann, ann.token)).toBeNull();
});
