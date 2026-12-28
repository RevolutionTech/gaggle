import { expect, type Page, test, type WebSocketRoute } from "@playwright/test";
import { join, phone, startRoom } from "./helpers.ts";

const heading = (page: Page) => page.getByRole("heading", { level: 2 });

/** How many pixels of a drawing have ink on them. */
const ink = (page: Page) =>
  page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
    const data = canvas.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height).data;
    return data?.filter((value, i) => i % 4 === 3 && value > 0).length ?? 0;
  });

/** Drags across the drawing pad, with positions from 0 to 1. */
async function drag(page: Page, from: [number, number], to: [number, number]) {
  const box = await page.locator("canvas").boundingBox();
  if (!box) throw new Error("No drawing pad");
  await page.mouse.move(box.x + from[0] * box.width, box.y + from[1] * box.height);
  await page.mouse.down();
  await page.mouse.move(box.x + to[0] * box.width, box.y + to[1] * box.height, { steps: 12 });
  await page.mouse.up();
}

/** Returns a switch for the page's connection. Call before opening the page. */
async function connectionSwitch(page: Page) {
  let online = true;
  let socket: WebSocketRoute | null = null;
  await page.routeWebSocket(/./, (ws) => {
    if (!online) return void ws.close();
    ws.connectToServer();
    socket = ws;
  });
  return async (on: boolean) => {
    online = on;
    if (!on) await socket?.close();
  };
}

async function startPlayground(ann: Page, bob: Page): Promise<[artist: Page, guesser: Page]> {
  await ann.goto("/?labs");
  const code = await startRoom(ann, "Ann", "Playground");
  await bob.goto(`/${code}`);
  await join(bob, "Bob");
  await ann.getByRole("button", { name: "Start Playground" }).click();
  await expect(ann.getByRole("timer")).toBeVisible();
  const annDraws = (await heading(ann).textContent())?.startsWith("Draw “");
  return annDraws ? [ann, bob] : [bob, ann];
}

test("the playground is listed only with ?labs", async ({ browser }) => {
  const page = await phone(browser);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Skipping Stones" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Playground" })).toBeHidden();
  await page.goto("/?labs");
  await expect(page.getByRole("button", { name: "Playground" })).toBeVisible();
});

test("the host changes the game for everyone", async ({ browser }) => {
  const [ann, bob] = [await phone(browser), await phone(browser)];
  await ann.goto("/?labs");
  const code = await startRoom(ann, "Ann");
  await bob.goto(`/${code}`);
  await expect(bob.getByText("Skipping Stones")).toBeVisible();
  await join(bob, "Bob");
  await expect(bob.getByRole("button", { name: "Change game" })).toBeHidden();

  await ann.getByRole("button", { name: "Change game" }).click();
  await ann.getByRole("button", { name: "Playground" }).click();
  await expect(bob.getByText("Playground")).toBeVisible();
  await expect(ann.getByRole("button", { name: "Start Playground" })).toBeEnabled();
});

test("a drawing appears live and survives reloads and the lobby", async ({ browser }) => {
  const [artist, guesser] = await startPlayground(await phone(browser), await phone(browser));
  await expect(artist.getByRole("timer")).toBeVisible();
  expect(await ink(guesser)).toBe(0);

  await drag(artist, [0.1, 0.1], [0.9, 0.9]);
  await expect.poll(() => ink(guesser)).toBeGreaterThan(100);
  const oneLine = await ink(guesser);
  await artist.getByRole("button", { name: "Thick pen" }).click();
  await drag(artist, [0.9, 0.1], [0.1, 0.9]);
  await expect.poll(() => ink(guesser)).toBeGreaterThan(oneLine * 2);
  const both = await ink(guesser);

  await guesser.reload();
  await expect.poll(() => ink(guesser)).toBe(both);
  const own = await ink(artist);
  await artist.reload();
  await expect.poll(() => ink(artist)).toBe(own);
  await artist.getByRole("button", { name: /^Room/ }).click();
  await artist.getByRole("button", { name: /return|back/i }).click();
  await expect.poll(() => ink(artist)).toBe(own);

  await artist.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => ink(guesser)).toBe(oneLine);
  await artist.getByRole("button", { name: "Clear" }).click();
  await expect.poll(() => ink(guesser)).toBe(0);

  // A tap makes a dot.
  await drag(artist, [0.5, 0.5], [0.5, 0.5]);
  await expect.poll(() => ink(guesser)).toBeGreaterThan(50);
});

test("ink drawn while offline reaches everyone on return", async ({ browser }) => {
  const [ann, bob] = [await phone(browser), await phone(browser)];
  const switches = new Map([
    [ann, await connectionSwitch(ann)],
    [bob, await connectionSwitch(bob)],
  ]);
  const [artist, guesser] = await startPlayground(ann, bob);
  await drag(artist, [0.1, 0.2], [0.9, 0.2]);
  await expect.poll(() => ink(guesser)).toBeGreaterThan(100);
  const before = await ink(guesser);

  await switches.get(artist)?.(false);
  await expect(artist.getByRole("status")).toHaveText("Reconnecting…");
  await drag(artist, [0.1, 0.6], [0.9, 0.6]);
  expect(await ink(guesser)).toBe(before);
  await switches.get(artist)?.(true);
  const both = await ink(artist);
  expect(both).toBeGreaterThan(before * 1.5);
  await expect.poll(() => ink(guesser), { timeout: 15_000 }).toBe(both);
  expect(await ink(artist)).toBe(both);
});

test("a round goes from drawing to titles, votes and scores", async ({ browser }) => {
  const [artist, guesser] = await startPlayground(await phone(browser), await phone(browser));
  const word = (await heading(artist).textContent())?.match(/“(.+)”/)?.[1] ?? "";
  await drag(artist, [0.2, 0.2], [0.8, 0.8]);
  await artist.getByRole("button", { name: "I'm done" }).click();

  await guesser.getByLabel("Your title").fill("A wild guess");
  await guesser.getByRole("button", { name: "Send" }).click();
  await expect(guesser.getByRole("button", { name: /A wild guess/ })).toBeDisabled();
  await expect(artist.getByRole("button", { name: word })).toBeDisabled();
  await guesser.getByRole("button", { name: word }).click();

  for (const page of [artist, guesser]) {
    await expect(heading(page)).toHaveText(`It was “${word}”`);
    await expect(page.getByRole("listitem").filter({ hasText: "The real title" })).toContainText(
      word,
    );
    // One point for spotting it, and one for the artist.
    await expect(page.getByRole("heading", { name: /^Team \w+ 1$/ })).toHaveCount(2);
  }
  await artist.getByRole("button", { name: "Next round" }).click();
  await expect(heading(guesser)).toContainText("Draw “");
});
