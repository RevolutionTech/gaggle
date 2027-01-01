import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type ClientMessage,
  PROTOCOL_VERSION,
  parseServerMessage,
  ROOMS_PATH,
} from "@gaggle/protocol";
import { afterEach, beforeEach, expect, test } from "vitest";
import { WebSocket } from "ws";
import { type RunningServer, startServer } from "./server.ts";

const INDEX = `<head>
    <meta charset="utf-8" />
    <!-- link-preview: replaced by the server -->
    <title>Gaggle</title>
    <meta property="og:title" content="Gaggle" />
    <meta property="og:image" content="/apple-touch-icon.png" />
    <!-- /link-preview -->
    <link rel="icon" href="/icon.png" />
  </head>`;

let webRoot: string;
let server: RunningServer;

beforeEach(async () => {
  webRoot = await mkdtemp(join(tmpdir(), "gaggle-"));
  await writeFile(join(webRoot, "index.html"), INDEX);
  server = await startServer({ port: 0, webRoot });
});

afterEach(async () => {
  await server.close();
  await rm(webRoot, { recursive: true });
});

const origin = () => `http://localhost:${server.port}`;

const page = async (path: string) => (await fetch(`${origin()}${path}`)).text();

async function createRoom(): Promise<string> {
  const response = await fetch(`${origin()}${ROOMS_PATH}`, {
    method: "POST",
    body: JSON.stringify({ gameId: "skipping-stones" }),
  });
  return ((await response.json()) as { code: string }).code;
}

const otherThan = (code: string) => (code === "BBBB" ? "CCCC" : "BBBB");

const enter = (code: string): ClientMessage => ({ type: "enter", code, token: "a".repeat(32) });

/** Says hello and sends the messages, then collects replies until `count` arrive or it closes. */
function exchange(messages: ClientMessage[], count = Infinity) {
  const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
  return new Promise<{ replies: unknown[]; code: number | null }>((resolve, reject) => {
    const replies: unknown[] = [];
    ws.on("error", reject);
    ws.on("open", () => {
      const hello: ClientMessage = { type: "hello", protocolVersion: PROTOCOL_VERSION };
      for (const message of [hello, ...messages]) ws.send(JSON.stringify(message));
    });
    ws.on("message", (data) => {
      replies.push(parseServerMessage(data.toString()));
      if (replies.length === count) resolve({ replies, code: null });
    });
    ws.on("close", (code) => resolve({ replies, code }));
  });
}

function expectGeneralTags(html: string) {
  expect(html).toContain("<title>Gaggle</title>");
  expect(html).toContain('<meta property="og:title" content="Gaggle" />');
  expect(html).toContain(`<meta property="og:image" content="${origin()}/apple-touch-icon.png" />`);
}

test("describes the game on its landing page", async () => {
  const response = await fetch(`${origin()}/games/north-star`);
  const html = await response.text();
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toContain("text/html");
  expect(response.headers.get("cache-control")).toBe("no-cache");

  const description =
    "Navigate your way to the secret word, guided only by where your clues are placed. 2 to 12 players.";
  expect(html).toContain("<title>Gaggle: North Star</title>");
  expect(html).toContain('<meta property="og:title" content="North Star" />');
  expect(html).toContain(`<meta name="description" content="${description}" />`);
  expect(html).toContain(`<meta property="og:description" content="${description}" />`);
  expect(html).toContain(`<meta property="og:url" content="${origin()}/games/north-star" />`);
  expect(html).toContain(
    `<meta property="og:image" content="${origin()}/previews/north-star.png" />`,
  );
  expect(html).toContain('<meta property="og:image:width" content="1200" />');
  expect(html).toContain('<meta property="og:image:height" content="630" />');
  expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
  expect(html).not.toContain("apple-touch-icon");
  expect(html).toContain('<meta charset="utf-8" />');
  expect(html).toContain('<link rel="icon" href="/icon.png" />');
});

test("invites people into a room that exists", async () => {
  const code = await createRoom();
  const html = await page(`/${code}`);
  expect(html).toContain("<title>Gaggle: Skipping Stones</title>");
  expect(html).toContain('<meta property="og:title" content="Join a game of Skipping Stones" />');
  expect(html).toContain("collect what floats in it. 2 players.");
  expect(html).toContain(`<meta property="og:url" content="${origin()}/${code}" />`);
  expect(html).toContain(`content="${origin()}/previews/skipping-stones.png"`);
});

test("finds a room by its code in lower case", async () => {
  const code = await createRoom();
  expect(await page(`/${code.toLowerCase()}`)).toContain("Join a game of Skipping Stones");
});

test("gives general tags to other pages, and to games and rooms that do not exist", async () => {
  const unknownRoom = otherThan(await createRoom());
  for (const path of ["/", "/index.html", "/credits", "/games/tic-tac-toe", `/${unknownRoom}`]) {
    const response = await fetch(`${origin()}${path}`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-cache");
    expectGeneralTags(await response.text());
  }
});

test("stops describing rooms to an address that guesses codes", async () => {
  const code = await createRoom();
  for (let i = 0; i < 30; i++) await page(`/${otherThan(code)}`);

  expectGeneralTags(await page(`/${code}`));
  // The same guesses count against entering the room.
  expect(await exchange([enter(code)])).toMatchObject({ code: 1008 });
});

test("counts wrong codes sent on a socket against previews too", async () => {
  const code = await createRoom();
  const guesses = Array.from({ length: 30 }, () => enter(otherThan(code)));
  await exchange(guesses, 31);

  expectGeneralTags(await page(`/${code}`));
});

test("does not count pages that are not room codes, or rooms that exist", async () => {
  const code = await createRoom();
  for (let i = 0; i < 40; i++) {
    await page("/hello");
    await page("/games/tic-tac-toe");
    await page(`/${code}`);
  }
  expect(await page(`/${code}`)).toContain("Join a game of Skipping Stones");
});

test("says nothing about who is in a room", async () => {
  const code = await createRoom();
  const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
  const joined = new Promise<void>((resolve) => {
    ws.on("message", (data) => {
      if (data.toString().includes("Zebedee")) resolve();
    });
  });
  ws.on("open", () => {
    const messages: ClientMessage[] = [
      { type: "hello", protocolVersion: PROTOCOL_VERSION },
      enter(code),
      { type: "join", name: "Zebedee" },
    ];
    for (const message of messages) ws.send(JSON.stringify(message));
  });
  await joined;

  const html = await page(`/${code}`);
  expect(html).toContain("Join a game of Skipping Stones");
  expect(html).not.toContain("Zebedee");
  ws.close();
});

test("escapes the host that a request names", async () => {
  // fetch does not let a caller choose the Host header.
  const html = await new Promise<string>((resolve, reject) => {
    const headers = { host: `a"b'c&$&.example` };
    request({ port: server.port, path: "/games/surfwords", headers }, (response) => {
      let body = "";
      response.on("data", (chunk) => {
        body += chunk;
      });
      response.on("end", () => resolve(body));
    })
      .on("error", reject)
      .end();
  });
  expect(html).toContain(
    'content="http://a&quot;b&#39;c&amp;$&amp;.example/previews/surfwords.png"',
  );
});

test("answers that there is no page where the web app is not built", async () => {
  await rm(join(webRoot, "index.html"));
  expect((await fetch(`${origin()}/games/surfwords`)).status).toBe(404);
});
