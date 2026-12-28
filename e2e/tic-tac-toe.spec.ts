import { type Browser, expect, type Page, test } from "@playwright/test";
import { join, phone, player, startRoom } from "./helpers.ts";

const cell = (page: Page, row: number, column: number) =>
  page.getByRole("button", { name: `Row ${row}, column ${column}` });
const headline = (page: Page) => page.getByRole("heading", { name: /turn|win|draw/ });

async function room(browser: Browser, ...guests: string[]): Promise<Page[]> {
  const ann = await phone(browser);
  const code = await startRoom(ann, "Ann");
  const pages = [ann];
  for (const name of guests) {
    const page = await phone(browser);
    await page.goto(`/${code}`);
    await join(page, name);
    pages.push(page);
  }
  return pages;
}

/** Returns the two players' pages, with whoever goes first at the front. */
async function inTurnOrder(a: Page, b: Page): Promise<[Page, Page]> {
  await expect(headline(a)).toContainText("turn");
  return (await headline(a).textContent()) === "Your turn" ? [a, b] : [b, a];
}

test("two play while a third watches, then rematch", async ({ browser }) => {
  const [ann, bob, cat] = (await room(browser, "Bob", "Cat")) as [Page, Page, Page];
  await expect(cat.getByText("Waiting for Ann to start the game.")).toBeVisible();

  await ann.getByRole("button", { name: "Choose players" }).click();
  await ann.getByRole("checkbox", { name: "Ann" }).check();
  await ann.getByRole("checkbox", { name: "Bob" }).check();
  await expect(ann.getByRole("checkbox", { name: "Cat" })).toBeDisabled();
  await ann.getByRole("button", { name: "Start Tic-Tac-Toe" }).click();

  await expect(cat.getByText("You're watching.")).toBeVisible();
  await expect(cell(cat, 1, 1)).toBeDisabled();

  const [first, second] = await inTurnOrder(ann, bob);
  await expect(cell(second, 1, 1)).toBeDisabled();
  await cell(first, 1, 1).click();
  await cell(second, 2, 1).click();
  await cell(first, 1, 2).click();
  await cell(second, 2, 2).click();
  await cell(first, 1, 3).click();

  await expect(headline(first)).toHaveText("You win!");
  await expect(headline(second)).toHaveText(first === ann ? "Ann wins!" : "Bob wins!");
  await expect(headline(cat)).toHaveText(first === ann ? "Ann wins!" : "Bob wins!");
  await expect(cat.getByText("Waiting for Ann to start the next game.")).toBeVisible();

  await ann.getByRole("button", { name: "Play again" }).click();
  for (const page of [ann, bob, cat]) {
    await expect(headline(page)).toContainText("turn");
    await expect(cell(page, 1, 1)).toHaveAccessibleName("Row 1, column 1, empty");
  }
});

test("a player who drops off returns to the same game", async ({ browser }) => {
  const [ann, bob] = (await room(browser, "Bob")) as [Page, Page];
  await ann.getByRole("button", { name: "Start Tic-Tac-Toe" }).click();
  const [first] = await inTurnOrder(ann, bob);
  await cell(first, 2, 2).click();
  await expect(cell(bob, 2, 2)).toHaveAccessibleName(/X$/);

  const url = bob.url();
  const context = bob.context();
  await bob.close();
  await expect(ann.getByText("Waiting for Bob to come back…")).toBeVisible();

  const reopened = await context.newPage();
  await reopened.goto(url);
  await expect(cell(reopened, 2, 2)).toHaveAccessibleName(/X$/);
  await expect(ann.getByText("Waiting for Bob to come back…")).toBeHidden();
});

test("leaving forfeits, and the host can open the room during a game", async ({ browser }) => {
  const [ann, bob] = (await room(browser, "Bob")) as [Page, Page];
  await ann.getByRole("button", { name: "Start Tic-Tac-Toe" }).click();

  await ann.getByRole("button", { name: /^Room/ }).click();
  await expect(player(ann, "Bob")).toBeVisible();
  await ann.getByRole("button", { name: "Back to the game" }).click();

  await bob.getByRole("button", { name: /^Room/ }).click();
  await bob.getByRole("button", { name: "Leave room" }).click();
  await expect(headline(ann)).toHaveText("Bob left. You win!");
  await expect(ann.getByRole("button", { name: "Play again" })).toBeHidden();
  await ann.getByRole("button", { name: "Change game or players" }).click();
  await expect(ann.getByRole("button", { name: "Needs 1 more player" })).toBeDisabled();
});

test("the board fits a narrow phone", async ({ browser }) => {
  const [ann, guest] = (await room(browser, "W".repeat(16))) as [Page, Page];
  await ann.setViewportSize({ width: 360, height: 640 });
  await ann.getByRole("button", { name: "Start Tic-Tac-Toe" }).click();
  await expect(cell(ann, 3, 3)).toBeInViewport({ ratio: 1 });

  const [first] = await inTurnOrder(ann, guest);
  await cell(first, 1, 1).click();
  await expect(cell(ann, 1, 1)).toHaveAccessibleName(/X$/);
  const marked = await cell(ann, 1, 1).boundingBox();
  const empty = await cell(ann, 3, 3).boundingBox();
  expect(marked?.height).toBeCloseTo(empty?.height ?? 0, 0);

  const overflow = await ann.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});
