import { type ChildProcess, spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join as joinPath } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { headline, inTurnOrder, join, phone, skipStone, startRoom } from "./helpers.ts";

/** What every card and stone is called, which says where it is. */
const pond = (page: Page) =>
  page
    .getByRole("button", { name: /^Row / })
    .evaluateAll((cards) => cards.map((card) => card.ariaLabel));

let port: number;
let dataDir: string;
let server: ChildProcess;

async function startServer() {
  server = spawn("node", ["apps/server/dist/main.mjs"], {
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir },
    stdio: "ignore",
  });
  const isUp = () =>
    fetch(`http://localhost:${port}/healthz`).then(
      (response) => response.ok,
      () => false,
    );
  await expect.poll(isUp).toBe(true);
}

async function stopServer(signal: NodeJS.Signals) {
  const exited = new Promise((resolve) => server.once("exit", resolve));
  server.kill(signal);
  await exited;
}

test.beforeEach(async () => {
  port = 4200 + test.info().parallelIndex;
  dataDir = await mkdtemp(joinPath(tmpdir(), "gaggle-e2e-"));
  await startServer();
});

test.afterEach(async () => {
  await stopServer("SIGKILL");
  await rm(dataDir, { recursive: true });
});

for (const { name, signal } of [
  { name: "a deploy", signal: "SIGTERM" },
  { name: "a crash", signal: "SIGKILL" },
] as const) {
  test(`a game continues after ${name}`, async ({ browser }) => {
    const baseURL = `http://localhost:${port}`;
    const ann = await phone(browser, baseURL);
    const bob = await phone(browser, baseURL);
    const code = await startRoom(ann, "Ann");
    await bob.goto(`/${code}`);
    await join(bob, "Bob");
    await ann.getByRole("button", { name: "Start Skipping Stones" }).click();

    const [first, second] = await inTurnOrder(ann, bob);

    await skipStone(first);
    await skipStone(second);
    await skipStone(first);
    await expect(headline(second)).toHaveText("Your turn");
    const before = await pond(second);
    // Rooms are saved within a second of a change. A crash can lose anything newer.
    if (signal === "SIGKILL") await ann.waitForTimeout(1_500);

    await stopServer(signal);
    for (const page of [ann, bob]) {
      await expect(page.getByRole("status")).toHaveText("Reconnecting…");
    }
    await startServer();
    for (const page of [ann, bob]) {
      await expect(page.getByRole("status")).toBeHidden({ timeout: 15_000 });
    }

    expect(await pond(second)).toEqual(before);
    await skipStone(second);
    await expect(headline(first)).toHaveText("Your turn");
  });
}
