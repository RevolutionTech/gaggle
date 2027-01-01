import { expect, type Page } from "@playwright/test";
import { join, phone, player, startRoom, test } from "./helpers.ts";

const homeLink = (page: Page) => page.getByRole("link", { name: "Gaggle home" });
const createButton = (page: Page) => page.getByRole("button", { name: "Create a room" });

async function expectHomePage(page: Page) {
  await expect(page.getByRole("heading", { name: "Or pick a game to start a room" })).toBeVisible();
}

async function expectFits(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

test("a landing page presents its game and fits a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/games/north-star");

  await expect(page.getByRole("heading", { level: 1, name: "North Star" })).toBeVisible();
  await expect(page.getByText("Navigate your way to the secret word")).toBeVisible();
  await expect(page.getByText("Cooperative", { exact: true })).toBeVisible();
  const howToPlay = page.getByRole("button", { name: "How to play" });
  await expect(howToPlay).toBeVisible();
  await expect(page.getByRole("heading", { name: "Example" })).toBeHidden();
  const credits = page.getByRole("region", { name: "Credits" });
  await expect(credits).toContainText("Game design by Lucas Connors");
  await expect(credits).toContainText("Star by Delapouite, from Game-icons.net (CC BY 3.0)");
  await expect(credits.getByRole("link", { name: "All credits" })).toBeVisible();

  const top = async (locator: ReturnType<Page["locator"]>) => (await locator.boundingBox())?.y ?? 0;
  expect(await top(howToPlay)).toBeLessThan(await top(createButton(page)));
  expect(await top(createButton(page))).toBeLessThan(await top(credits));
  await expectFits(page);
});

test("how to play opens over the landing page, and can be dismissed", async ({ page }) => {
  await page.goto("/games/north-star");
  const howToPlay = page.getByRole("button", { name: "How to play" });
  const help = page.getByRole("dialog", { name: "How to play North Star" });

  await howToPlay.click();
  await expect(help.getByRole("heading", { name: "How to play" })).toBeInViewport();
  await expect(help.getByRole("heading", { name: "Example" })).toBeVisible();
  await help.getByRole("button", { name: "Close" }).click();
  await expect(help).toBeHidden();
  await expect(page).toHaveURL(/\/games\/north-star$/);

  await howToPlay.click();
  await expect(help).toBeVisible();
  await help.press("Escape");
  await expect(help).toBeHidden();
  await createButton(page).click();
  await expect(page.getByRole("heading", { name: "Create room" })).toBeVisible();
});

test("an old help address leads to the landing page", async ({ page }) => {
  await page.goto("/help/skipping-stones");
  await expect(page).toHaveURL(/\/games\/skipping-stones$/);
  await expect(page.getByRole("heading", { level: 1, name: "Skipping Stones" })).toBeVisible();

  await page.goto("/help/tic-tac-toe");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("a game with nobody to credit has no credits on its landing page", async ({ page }) => {
  await page.goto("/games/playground");
  await expect(createButton(page)).toBeVisible();
  await expect(page.getByText("Game design by")).toBeHidden();
  await expect(page.getByRole("region", { name: "Credits" })).toBeHidden();
});

test("a landing page creates a room for its game", async ({ browser }) => {
  const ann = await phone(browser);
  await ann.goto("/games/north-star");
  await createButton(ann).click();

  await expect(ann.getByRole("heading", { name: "Create room" })).toBeVisible();
  await join(ann, "Ann", "Create");
  await expect(ann.getByRole("button", { name: "Needs 1 more player" })).toBeVisible();
  await expect(ann.getByText("North Star", { exact: true })).toBeVisible();
});

test("a link opens its page at the top, and Back returns to the same place", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 320 });
  await page.goto("/games/north-star");
  const allCredits = page.getByRole("link", { name: "All credits" });
  await allCredits.scrollIntoViewIfNeeded();
  const placeOnLandingPage = await page.evaluate(() => window.scrollY);
  expect(placeOnLandingPage).toBeGreaterThan(0);

  await allCredits.click();
  await expect(page.getByRole("heading", { name: "Credits", level: 1 })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

  await page.goBack();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(placeOnLandingPage);
});

test("a room that cannot be created can be asked for again", async ({ browser }) => {
  const ann = await phone(browser);
  await ann.route("**/api/rooms", (route) => route.fulfill({ status: 500 }));
  await ann.goto("/games/surfwords");
  await createButton(ann).click();
  await expect(ann.getByRole("alert")).toHaveText(
    "Couldn't start a room. Check your connection and try again.",
  );

  await ann.unroute("**/api/rooms");
  await createButton(ann).click();
  await expect(ann.getByRole("heading", { name: "Create room" })).toBeVisible();
});

test("there is no landing page for a game that does not exist", async ({ page }) => {
  await page.goto("/games/tic-tac-toe");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("pages outside a room link home", async ({ page }) => {
  for (const path of ["/games/surfwords", "/credits", "/games/tic-tac-toe", "/BCDF"]) {
    await page.goto(path);
    await homeLink(page).click();
    await expectHomePage(page);
  }
});

test("going home from a room keeps the seat", async ({ browser }) => {
  const ann = await phone(browser);
  const bob = await phone(browser);
  await ann.setViewportSize({ width: 360, height: 640 });
  const code = await startRoom(ann, "Ann", "Trick Paper Scissors");

  // Before joining.
  await bob.goto(`/${code}`);
  await homeLink(bob).click();
  await expectHomePage(bob);
  await bob.goBack();
  await join(bob, "Bob");

  // From the lobby.
  await homeLink(bob).click();
  await expectHomePage(bob);
  await expect(player(ann, "Bob")).toBeVisible();
  await bob.goBack();
  await expect(player(bob, "Bob")).toContainText("(you)");

  // From a game in progress.
  const cat = await phone(browser);
  await cat.goto(`/${code}`);
  await join(cat, "Cat");
  await ann.getByRole("button", { name: "Start Trick Paper Scissors" }).click();
  await expect(ann.getByRole("button", { name: `Room ${code}` })).toBeVisible();
  await expectFits(ann);
  await homeLink(ann).click();
  await expectHomePage(ann);
  await ann.goBack();
  await expect(ann.getByRole("button", { name: `Room ${code}` })).toBeVisible();
  await ann.getByRole("button", { name: `Room ${code}` }).click();
  await expect(player(ann, "Ann")).toContainText("(you)");
});
