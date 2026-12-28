import { type ChildProcess, spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join as joinPath } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { join, phone, startRoom } from "./helpers.ts";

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
    await ann.getByRole("button", { name: "Start Tic-Tac-Toe" }).click();

    const headline = (page: Page) => page.getByRole("heading", { name: /turn|win/ });
    const cell = (page: Page, row: number, column: number) =>
      page.getByRole("button", { name: `Row ${row}, column ${column}` });
    await expect(headline(ann)).toBeVisible();
    const annIsFirst = (await headline(ann).textContent()) === "Your turn";
    const [first, second] = annIsFirst ? [ann, bob] : [bob, ann];

    await cell(first, 1, 1).click();
    await cell(second, 2, 1).click();
    await cell(first, 1, 2).click();
    await expect(cell(second, 1, 2)).toHaveAccessibleName(/X$/);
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

    await cell(second, 2, 2).click();
    await cell(first, 1, 3).click();
    await expect(headline(first)).toHaveText("You win!");
    await expect(headline(second)).toContainText("wins!");
  });
}
