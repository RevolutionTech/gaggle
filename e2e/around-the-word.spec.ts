import { type Browser, expect, type Locator, type Page } from "@playwright/test";
import { type Tile, TURN_SECONDS, travel } from "../packages/games/src/around-the-word/shared.ts";
import { join, phone, startRoom, test } from "./helpers.ts";

const GAME = "Around the Word";
const heading = (page: Page) =>
  page.getByRole("heading", { name: /turn$|^Accept .*\?$|sets? off$|wins?!$|tie$/ });
const tile = (page: Page, letter: string) =>
  page.getByRole("button", { name: new RegExp(`^${letter}(, locked)?$`) });
const tiles = (page: Page | Locator) => page.getByRole("button", { name: /^[A-Z](, locked)?$/ });

async function room(browser: Browser, ...guests: string[]): Promise<Page[]> {
  const ann = await phone(browser);
  const code = await startRoom(ann, "Ann", GAME);
  const pages = [ann];
  for (const name of guests) {
    const page = await phone(browser);
    await page.goto(`/${code}`);
    await join(page, name);
    pages.push(page);
  }
  return pages;
}

const ready = (page: Page) => page.getByRole("button", { name: "Ready" });

async function type(page: Page, word: string) {
  for (const letter of word.toUpperCase()) await tile(page, letter).click();
}

const go = (page: Page) => page.getByRole("button", { name: /^Go/ });
const ask = (page: Page) => page.getByRole("button", { name: "Ask others" });

/** The page of whoever's turn it is, once any replay is over. */
async function current(pages: Page[]): Promise<Page> {
  for (const page of pages) await expect(heading(page)).toHaveText(/turn$/);
  for (const page of pages) {
    if ((await heading(page).textContent()) === "Your turn") return page;
  }
  throw new Error("Nobody's turn");
}

async function expectFits(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

const WORDS =
  "quiz jumped whack glove years fox banana vexing zebra night mixture kayak wizard oxygen backup average revive quoted squeezed exotic jejune pizzazz keepsake civic minimum hallelujah maximum taxation wigwam effigy pajamas voodoo cherub hothead kinks bubbles queue".split(
    " ",
  );

/** Reads the board, and picks the word that locks the most, so that the game ends soon. */
async function bestWord(page: Page): Promise<string> {
  const countries = await page.getByRole("region", { name: /^(?!Your word)/ }).all();
  const board: Tile[] = [];
  for (const [home, country] of countries.entries()) {
    const labels = await tiles(country).evaluateAll((all) => all.map((e) => e.ariaLabel ?? ""));
    for (const label of labels) {
      board.push({ letter: label.charAt(0).toLowerCase(), home, locked: label.includes("locked") });
    }
  }
  // A player's own country comes first. Claiming counts for less, or two players could take
  // the same tiles from each other for ever.
  const worth = (word: string) =>
    travel(board, 0, word).reduce(
      (sum, { effect }) => sum + (effect === "lock" ? 2 : effect === "claim" ? 1 : 0),
      0,
    );
  return WORDS.toSorted((a, b) => worth(b) - worth(a))[0] as string;
}

test("two play a full game while a third watches, then rematch", async ({ browser }) => {
  test.slow();
  const pages = await room(browser, "Bob");
  const [ann] = pages as [Page];
  await ann.getByRole("button", { name: `Start ${GAME}` }).click();
  await expect(heading(ann)).toBeVisible();
  const cat = await phone(browser);
  await cat.goto(ann.url());
  await cat.getByLabel("Your name").fill("Cat");
  await cat.getByRole("button", { name: "Join", exact: true }).click();
  pages.push(cat);
  // Skips the replay of each word, which would take minutes over a whole game.
  for (const page of pages) await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(cat.getByText("You're watching.")).toBeVisible();
  await expect(cat.getByText("No player lives here")).toBeVisible();
  await expect(tiles(cat)).toHaveCount(0);

  const again = ann.getByRole("button", { name: "Play again" });
  while (!(await again.isVisible())) {
    const page = await current(pages.slice(0, 2));
    await ready(page).click();
    for (const each of [page, cat]) await expect(tiles(each)).toHaveCount(26);
    await expect(tiles(cat).first()).toBeDisabled();
    await type(page, await bestWord(page));
    await go(page).click();
    await expect(heading(page)).not.toHaveText("Your turn");
    await expect(heading(cat)).toHaveText(/turn$|wins!$|tie$/);
    // The room adds the button in the same update as the result.
    if (!(await heading(page).textContent())?.endsWith("turn")) await expect(again).toBeVisible();
  }
  await expect(heading(cat)).toHaveText(/wins!|tie/);

  await again.click();
  for (const page of pages) await expect(heading(page)).toContainText("turn");
});

test("the others vote on an unlisted word, and a word is replayed", async ({ browser }) => {
  const pages = await room(browser, "Bob", "Cat");
  const [ann] = pages as [Page];
  await ann.getByRole("button", { name: `Start ${GAME}` }).click();
  const page = await current(pages);
  const [other, third] = pages.filter((p) => p !== page) as [Page, Page];

  // The letters are hidden from everyone, and no clock runs, until the player is ready.
  for (const each of pages) {
    await expect(tiles(each)).toHaveCount(0);
    await expect(each.getByRole("timer")).toHaveCount(0);
  }
  await expect(ready(other)).toHaveCount(0);
  await ready(page).click();
  for (const each of pages) {
    await expect(tiles(each)).toHaveCount(26);
    await expect(each.getByRole("timer")).toHaveText(/^1:[23]\d$/);
  }

  await type(page, "zzxq");
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(page.getByText("Tap letters to spell a word.")).toBeVisible();

  await type(page, "taxx");
  await go(page).click();
  await expect(page.getByText("“TAXX” isn't in the word list.")).toBeVisible();
  await expect(other.getByText("TAXX")).toHaveCount(0);
  await ask(page).click();
  for (const each of pages) {
    await expect(heading(each)).toHaveText("Accept TAXX?");
    await expect(tiles(each)).toHaveCount(0);
    await expect(each.getByRole("timer")).toHaveCount(0);
  }
  await other.getByRole("button", { name: "Accept" }).click();
  await expect(other.getByText(/^Waiting for (Ann|Bob|Cat)…$/)).toBeVisible();
  await third.getByRole("button", { name: "No", exact: true }).click();
  for (const each of pages) {
    await expect(each.getByText("“TAXX” wasn't accepted.")).toBeVisible();
  }
  await expect(go(page)).toBeDisabled();

  await page.getByRole("button", { name: "Clear" }).click();
  await type(page, "zoxq");
  await go(page).click();
  await ask(page).click();
  await page.getByRole("button", { name: "Take it back" }).click();
  await expect(heading(page)).toHaveText("Your turn");

  await page.getByRole("button", { name: "Clear" }).click();
  await type(page, "london");
  await go(page).click();
  await ask(page).click();
  for (const each of [other, third]) await each.getByRole("button", { name: "Accept" }).click();
  await expect(heading(other)).toHaveText(/ sets off$/);
  const next = await current(pages.filter((p) => p !== page));
  await expect(next.getByText(/^(Ann|Bob|Cat) spelled LONDON for \d+ points?\.$/)).toBeVisible();
  await expect(tiles(next)).toHaveCount(0);

  await next.getByRole("button", { name: /^Passport of .*: [1-9] stamp/ }).click();
  await expect(next.getByText("No stamps yet")).toBeHidden();

  // A reload returns to the same turn without replaying it.
  await next.reload();
  await expect(heading(next)).toHaveText("Your turn");
});

test("the path of a word names the countries it crosses into", async ({ browser }) => {
  const pages = await room(browser, "Bob");
  const [ann] = pages as [Page];
  await ann.getByRole("button", { name: `Start ${GAME}` }).click();
  const page = await current(pages);
  await ready(page).click();
  await expect(tiles(page)).toHaveCount(26);

  // Your own country is listed first.
  const [own, other] = (await page.getByRole("region", { name: /^(?!Your word)/ }).all()) as [
    Locator,
    Locator,
  ];
  const nameOf = async (country: Locator) =>
    ((await country.getAttribute("aria-label")) ?? "").split(",")[0] as string;
  const lettersOf = async (country: Locator) =>
    (await tiles(country).evaluateAll((all) => all.map((e) => e.ariaLabel ?? ""))).map((label) =>
      label.charAt(0),
    );
  const [home, abroad] = [await nameOf(own), await nameOf(other)];
  const [first, second] = (await lettersOf(other)) as [string, string];
  const [third] = (await lettersOf(own)) as [string];

  await type(page, `${first}${second}${third}`);

  const path = page.getByRole("region", { name: "Your word" }).getByRole("listitem");
  await expect(path).toHaveCount(3);
  await expect(path.nth(0)).toHaveAccessibleName(`${first}: ${abroad}, claims it`);
  await expect(path.nth(1)).toHaveAccessibleName(`${second}: still in ${abroad}`);
  await expect(path.nth(2)).toHaveAccessibleName(`${third}: ${home}, locks it`);
});

test("a word on screen when time runs out can still be accepted", async ({ browser }) => {
  const pages = await room(browser, "Bob");
  const [ann, bob] = pages as [Page, Page];
  await ann.getByRole("button", { name: `Start ${GAME}` }).click();
  const page = await current(pages);
  const other = page === ann ? bob : ann;
  await page.clock.install();
  await ready(page).click();
  await type(page, "london");
  // Only this phone's clock skips ahead, which is enough for it to hand in the word.
  await page.clock.fastForward(TURN_SECONDS * 1000);

  await expect(tiles(page)).toHaveCount(0);
  await expect(other.getByText(/^Time's up! Waiting for (Ann|Bob)\.$/)).toBeVisible();
  await ask(page).click();
  await expect(heading(other)).toHaveText("Accept LONDON?");
  for (const each of pages) {
    await expect(each.getByText(/^Time's up!/)).toBeVisible();
    await expect(tiles(each)).toHaveCount(0);
  }
  await other.getByRole("button", { name: "Accept" }).click();
  await expect(heading(other)).toHaveText("Your turn", { timeout: 10_000 });
  await expect(other.getByText(/^(Ann|Bob) spelled LONDON for /)).toBeVisible();
});

test("the world fits a narrow phone with a full table", async ({ browser }) => {
  const pages = await room(browser, "W".repeat(16), "Cat", "Dan", "Eve", "Fay");
  for (const page of pages) await page.setViewportSize({ width: 360, height: 640 });
  await (pages[0] as Page).getByRole("button", { name: `Start ${GAME}` }).click();
  const page = await current(pages);
  await expectFits(page);
  await ready(page).click();
  await expect(tiles(page)).toHaveCount(26);
  await type(page, "internationalization");
  await expectFits(page);
  await go(page).click();
  await expect(heading(page)).toHaveText("You set off");
  await expectFits(page);
});
