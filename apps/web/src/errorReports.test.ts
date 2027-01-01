import type { ClientError } from "@gaggle/protocol";
import { beforeEach, expect, test } from "vitest";
import { reportErrors } from "./errorReports.ts";

const ORIGIN = "https://gaggle.cc";
const SCRIPT = `${ORIGIN}/assets/index-abc123.js`;
const RELEASE = "0123456789abcdef0123456789abcdef01234567";

let page: EventTarget;
let location: { origin: string; pathname: string };
let reports: ClientError[];

beforeEach(() => {
  page = new EventTarget();
  location = { origin: ORIGIN, pathname: "/BCDF" };
  reports = [];
  reportErrors({
    target: page,
    location,
    release: RELEASE,
    send: async (report) => reports.push(report),
  });
});

/** An error as a browser would make it, with the stack that it would give. */
function errorWith(stack: string | undefined, message = "boom", name = "TypeError"): Error {
  const error = new Error(message);
  error.name = name;
  Object.defineProperty(error, "stack", { value: stack });
  return error;
}

function uncaught(error: unknown, filename = SCRIPT, lineno = 1, colno = 1) {
  page.dispatchEvent(Object.assign(new Event("error"), { error, filename, lineno, colno }));
}

function rejected(reason: unknown) {
  page.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason }));
}

const ourError = (column: number) => errorWith(`TypeError: boom\n    at ${SCRIPT}:1:${column}`);

test("reports the type, positions, room and release of an error from Chrome", () => {
  uncaught(
    errorWith(
      [
        "TypeError: boom",
        `    at findGame (${SCRIPT}:1:200)`,
        `    at ${SCRIPT}:3:40`,
        `    at async Promise.all (index 0)`,
        `    at async ${ORIGIN}/assets/lazy-def456.js:5:6`,
      ].join("\n"),
    ),
  );
  expect(reports).toEqual([
    {
      type: "TypeError",
      release: RELEASE,
      room: "BCDF",
      positions: [
        "/assets/index-abc123.js:1:200",
        "/assets/index-abc123.js:3:40",
        "/assets/lazy-def456.js:5:6",
      ],
    },
  ]);
});

test("reads the stacks of Safari and Firefox", () => {
  uncaught(errorWith(`findGame@${SCRIPT}:1:200\n@${SCRIPT}:3:40\n${SCRIPT}:5:6`));
  expect(reports[0]?.positions).toEqual([
    "/assets/index-abc123.js:1:200",
    "/assets/index-abc123.js:3:40",
    "/assets/index-abc123.js:5:6",
  ]);
});

test("reads a stack whose message also appears in the addresses", () => {
  uncaught(errorWith(`findGame@${SCRIPT}:1:200`, "assets"));
  expect(reports[0]?.positions).toEqual(["/assets/index-abc123.js:1:200"]);
});

test("takes nothing from the message, even when it looks like a stack", () => {
  const message = [
    `Zebedee at ${ORIGIN}/BCDF?name=Zebedee`,
    `    at ${ORIGIN}/assets/Zebedee.js:1:2`,
    `Zebedee@${ORIGIN}/assets/Zebedee.js:3:4`,
  ].join("\n");
  uncaught(errorWith(`TypeError: ${message}\n    at ${SCRIPT}:1:200`, message));
  expect(reports).toEqual([
    {
      type: "TypeError",
      release: RELEASE,
      room: "BCDF",
      positions: ["/assets/index-abc123.js:1:200"],
    },
  ]);
});

test("calls an error Error when its name is not a plain word", () => {
  uncaught(errorWith(`at ${SCRIPT}:1:1`, "boom", "Zebedee's error"));
  expect(reports[0]?.type).toBe("Error");
  expect(JSON.stringify(reports)).not.toContain("Zebedee");
});

test("takes the position from the event when the error has no stack", () => {
  uncaught(errorWith(undefined), SCRIPT, 7, 8);
  expect(reports[0]?.positions).toEqual(["/assets/index-abc123.js:7:8"]);
});

test.each([
  [
    "an extension's error",
    errorWith("TypeError: boom\n    at chrome-extension://abc/content.js:1:2"),
    SCRIPT,
  ],
  ["another site's script", null, ""],
  [
    "a script of another site that is laid out like ours",
    errorWith("TypeError: boom\n    at https://gaggle.io/assets/vendor.js:1:2"),
    SCRIPT,
  ],
  ["a notice about the page's size", null, `${ORIGIN}/BCDF`],
])("ignores %s", (_name, error, filename) => {
  uncaught(error, filename);
  expect(reports).toEqual([]);
});

test("ignores a rejected promise from an extension", () => {
  rejected(errorWith("TypeError: boom\n    at chrome-extension://abc/content.js:1:2"));
  expect(reports).toEqual([]);
});

test("reports a rejected promise from our code", () => {
  rejected(ourError(5));
  expect(reports[0]?.positions).toEqual(["/assets/index-abc123.js:1:5"]);
});

test.each([undefined, ""])("reports a rejected request that has the stack %j", (stack) => {
  rejected(errorWith(stack, "Load failed"));
  expect(reports).toEqual([{ type: "TypeError", release: RELEASE, room: "BCDF", positions: [] }]);
});

test("reports a rejection that is not an error, without its value", () => {
  rejected("Zebedee");
  expect(reports).toEqual([{ type: "NonError", release: RELEASE, room: "BCDF", positions: [] }]);
});

test.each([
  ["/bcdf", "BCDF"],
  ["/BCDF/", "BCDF"],
])("names the room of the page %s", (pathname, room) => {
  location.pathname = pathname;
  uncaught(ourError(1));
  expect(reports[0]?.room).toBe(room);
});

test.each(["/", "/games/surfwords", "/credits", "/help/surfwords"])(
  "names no room on %s",
  (path) => {
    location.pathname = path;
    uncaught(ourError(1));
    expect(reports).toHaveLength(1);
    expect(reports[0]).not.toHaveProperty("room");
  },
);

test("reports the same error only once", () => {
  uncaught(ourError(1));
  uncaught(ourError(1));
  rejected(ourError(1));
  expect(reports).toHaveLength(1);
});

test("stops after five reports", () => {
  for (const column of [1, 2, 3, 4, 5, 6, 7]) uncaught(ourError(column));
  expect(reports.map((report) => report.positions[0])).toEqual([
    "/assets/index-abc123.js:1:1",
    "/assets/index-abc123.js:1:2",
    "/assets/index-abc123.js:1:3",
    "/assets/index-abc123.js:1:4",
    "/assets/index-abc123.js:1:5",
  ]);
});

test.each([
  ["fails later", () => Promise.reject(new Error("offline"))],
  [
    "fails at once",
    (): Promise<unknown> => {
      throw new Error("offline");
    },
  ],
])("causes no further error when sending %s", async (_name, send) => {
  const target = new EventTarget();
  reportErrors({ target, location, release: undefined, send });
  const unhandled: unknown[] = [];
  const record = (reason: unknown) => unhandled.push(reason);
  process.on("unhandledRejection", record);
  const event = Object.assign(new Event("unhandledrejection"), { reason: ourError(1) });
  target.dispatchEvent(event);
  // Node reports a rejection that nothing handles only after the current tasks.
  await new Promise((resolve) => setTimeout(resolve, 10));
  process.off("unhandledRejection", record);
  expect(unhandled).toEqual([]);
});
