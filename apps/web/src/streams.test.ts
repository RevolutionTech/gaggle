import { beforeEach, expect, test, vi } from "vitest";
import { StreamStore } from "./streams.ts";

const send = vi.fn();
let store: StreamStore;

const receive = (chunks: unknown[], { from = "ann", phaseKey = "1", reset = false } = {}) =>
  store.receive({ type: "stream", matchId: "m", phaseKey, from, reset, chunks });
const read = (from: string) => store.forPhase("m", "1").read(from);

beforeEach(() => {
  send.mockClear();
  store = new StreamStore(send);
  store.setPhase("m", "1", "bob");
});

test("collects each sender's chunks until a reset or a new phase", () => {
  receive(["a"]);
  receive(["b"]);
  receive(["other"], { from: "cat" });
  expect(read("ann")).toEqual(["a", "b"]);
  receive(["c", "d"], { reset: true });
  expect(read("ann")).toEqual(["c", "d"]);
  expect(read("cat")).toEqual(["other"]);
  receive(["late"], { phaseKey: "0" });
  store.setPhase("m", "1", "bob");
  expect(read("ann")).toEqual(["c", "d"]);
  store.setPhase("m", "2", "bob");
  expect(store.forPhase("m", "2").read("ann")).toEqual([]);
});

test("keeps what this phone sent, whatever the server remembers", () => {
  store.forPhase("m", "1").send("mine");
  receive(["older"], { from: "bob", reset: true });
  expect(read("bob")).toEqual(["mine"]);
  expect(send).toHaveBeenCalledWith({
    type: "stream",
    matchId: "m",
    phaseKey: "1",
    reset: false,
    chunk: "mine",
  });
});

test("recovers this phone's own chunks after a reload", () => {
  receive(["saved"], { from: "bob", reset: true });
  expect(read("bob")).toEqual(["saved"]);
});

test("a screen left over from an earlier phase cannot send", () => {
  const old = store.forPhase("m", "1");
  store.setPhase("m", "2", "bob");
  old.send("late");
  expect(send).not.toHaveBeenCalled();
});
