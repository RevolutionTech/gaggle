import {
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test as playwrightTest,
} from "@playwright/test";

const openPhones = new Set<BrowserContext>();

/**
 * Closes every phone when its test ends. The browser is shared between tests, so phones left
 * open would add up until CI runs out of memory.
 */
export const test = playwrightTest.extend<{ closePhones: undefined }>({
  closePhones: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured argument
    async ({}, use) => {
      await use(undefined);
      await Promise.all([...openPhones].map((context) => context.close()));
      openPhones.clear();
    },
    { auto: true },
  ],
});

/** Opens a page as a separate phone, with its own storage. */
export async function phone(browser: Browser, baseURL?: string): Promise<Page> {
  // Each gets its own address, or the tests together would hit the limit on new rooms.
  const byte = () => Math.floor(Math.random() * 256);
  const extraHTTPHeaders = { "fly-client-ip": `10.${byte()}.${byte()}.${byte()}` };
  const context = await browser.newContext({
    extraHTTPHeaders,
    ...(baseURL ? { baseURL } : {}),
  });
  openPhones.add(context);
  return context.newPage();
}

export async function join(page: Page, name: string, button: "Join" | "Create" = "Join") {
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: button, exact: true }).click();
  await expect(player(page, name)).toContainText("(you)");
}

/** Starts a room as its host and returns the code. */
export async function startRoom(
  page: Page,
  name: string,
  game = "Skipping Stones",
  startPath = "/",
): Promise<string> {
  await page.goto(startPath);
  await page.getByRole("button", { name: game }).click();
  await expect(page).toHaveURL(/\/[A-Z]{4}$/);
  await expect(page.getByRole("heading", { name: "Create room" })).toBeVisible();
  await join(page, name, "Create");
  return page.url().slice(-4);
}

export const player = (page: Page, name: string) =>
  page.getByRole("listitem").filter({ hasText: name });

/** The heading that says whose turn it is or who won. */
export const headline = (page: Page) =>
  page.getByRole("heading", { name: /turn|wins?!|draw|skip|shift/ });

/** Returns two players' pages, with whoever goes first at the front. */
export async function inTurnOrder(a: Page, b: Page): Promise<[Page, Page]> {
  await expect(headline(a)).toContainText("turn");
  return (await headline(a).textContent()) === "Your turn" ? [a, b] : [b, a];
}

/** The arrows that shift the picked stone's row or column in Skipping Stones. */
export const arrows = (page: Page) => page.getByRole("button", { name: /^Shift / });

/** The player's own stones that they can pick in Skipping Stones. */
export const stones = (page: Page) =>
  page.getByRole("button", { name: /your (smooth|ripple) stone$/, disabled: false });

/** The cards that the picked stone can skip to. */
export const targets = (page: Page) =>
  page.getByRole("button", { name: /^Row .* underneath$/, disabled: false });

/** Takes any one turn in Skipping Stones. `pick` chooses from a number of options. */
export async function skipStone(page: Page, pick = (_options: number) => 0) {
  await expect(headline(page)).toHaveText("Your turn");
  await stones(page)
    .nth(pick(await stones(page).count()))
    .click();
  const shifts = await arrows(page).count();
  if ((await targets(page).count()) === 0 || (shifts > 0 && pick(2) === 1)) {
    await arrows(page).nth(pick(shifts)).click();
    await expect(page.getByRole("button", { name: "Undo shift" })).toBeVisible();
  }
  await targets(page)
    .nth(pick(await targets(page).count()))
    .click();
  await expect(headline(page)).not.toHaveText("Your turn");
}
