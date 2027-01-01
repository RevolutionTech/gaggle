import { expect, type Page } from "@playwright/test";
import { join, phone, startRoom, test } from "./helpers.ts";

const NAMES = ["Ann", "Bob", "Cat"];

const heading = (page: Page) => page.getByRole("heading", { level: 2 });
const cards = (page: Page) =>
  page.getByRole("list", { name: "Your bid cards" }).getByRole("button", { disabled: false });
const jewelry = (page: Page) =>
  page.getByRole("list", { name: "Your jewelry" }).getByRole("button");

async function expectFits(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

/** Bids a player's nth lowest unused card, or their highest if they have fewer. */
async function bid(page: Page, nth: number) {
  await cards(page)
    .nth(Math.min(nth, (await cards(page).count()) - 1))
    .click();
  await page.getByRole("button", { name: /^Bid \$\d+$/ }).click();
}

test("three play a full game while a fourth watches", async ({ browser }) => {
  test.slow();
  const ann = await phone(browser);
  await ann.setViewportSize({ width: 360, height: 640 });
  const code = await startRoom(ann, "Ann", "Tie-ara");
  const players = [ann];
  for (const name of NAMES.slice(1)) {
    const page = await phone(browser);
    await page.goto(`/${code}`);
    await join(page, name);
    players.push(page);
  }
  const [, bob, cat] = players as [Page, Page, Page];
  await ann.getByRole("button", { name: "Start Tie-ara" }).click();
  const watcher = await phone(browser);
  await watcher.goto(`/${code}`);
  await watcher.getByLabel("Your name").fill("Dan");
  await watcher.getByRole("button", { name: "Join", exact: true }).click();
  await expect(heading(watcher)).toHaveText("Everyone is bidding");
  await expect(cards(watcher)).toHaveCount(0);
  await expect(ann.getByRole("region", { name: "Next up" })).toBeVisible();

  // A bid can be changed, and is kept through a reload.
  await bid(ann, 0);
  await expect(heading(ann)).toHaveText("Your bid is in");
  await expect(ann.getByText("Waiting for Bob, Cat…")).toBeVisible();
  await ann.reload();
  await ann.getByRole("button", { name: "Change my bid" }).click();
  await expect(heading(ann)).toHaveText("Place your bid");

  // Everyone ties, whether the highest or the lowest bid takes the lot.
  for (const page of players) await bid(page, 3);
  for (const page of players) await expect(heading(page)).toHaveText("You tied! Bid again");
  await expect(heading(watcher)).toHaveText("Ann, Bob and Cat tied");
  await expect(ann.getByText("so their $13s became $12s")).toBeVisible();
  await expect(cards(ann)).toHaveText(["$2", "$5", "$9", "$12", "$16"]);
  await expectFits(ann);
  await bid(ann, 0);
  await bid(bob, 1);
  await bid(cat, 2);
  await expect(ann.getByRole("region", { name: "Last result" })).toContainText(/won|stuck/);

  // Everyone acts whenever their phone lets them, until the game is over.
  const over = heading(watcher).filter({ hasText: /wins!|the win!/ });
  const action = /^(Bid \$\d+|Give up a .+|Lose the \$\d+)$/;
  while (!(await over.isVisible())) {
    let tied = 0;
    for (const [i, page] of players.entries()) {
      const title = (await heading(page).textContent()) ?? "";
      if (title === "Place your bid") {
        await bid(page, i * 2);
      } else if (title === "You tied! Bid again") {
        // Tied cards come straight back, so the same bids could tie at $1 for ever.
        await bid(page, tied === 0 ? 0 : 4);
        tied++;
      } else if (title.startsWith("Give up")) {
        await expectFits(page);
        await (title.endsWith("jewelry") ? jewelry(page) : cards(page)).first().click();
        await page.getByRole("button", { name: action }).click();
      } else continue;
      // Gone once the server has answered.
      await expect(page.getByRole("button", { name: action })).toHaveCount(0);
    }
    await expectFits(ann);
  }

  for (const page of players) await expect(heading(page)).toHaveText(/wins?!|the win!/);
  await expectFits(ann);
  await ann.getByRole("button", { name: "Play again" }).click();
  await expect(ann.getByText("Round 1 of 5 · Lot 1 of 4")).toBeVisible();
});
