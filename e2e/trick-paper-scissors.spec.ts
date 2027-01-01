import { expect, type Page } from "@playwright/test";
import { join, phone, startRoom, test } from "./helpers.ts";

const NAMES = ["Ann", "Bob", "Cat"];
const TRICKS = 11;

const heading = (page: Page) => page.getByRole("heading", { level: 2 });
const hand = (page: Page) => page.getByRole("list", { name: "Your cards" }).getByRole("button");
const scores = (page: Page) => page.getByRole("list", { name: "Scores" }).getByRole("listitem");

async function expectFits(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

test("three play a full game while a fourth watches", async ({ browser }) => {
  test.slow();
  const ann = await phone(browser);
  await ann.setViewportSize({ width: 360, height: 640 });
  const code = await startRoom(ann, "Ann", "Trick Paper Scissors");
  const players = [ann];
  for (const name of NAMES.slice(1)) {
    const page = await phone(browser);
    await page.goto(`/${code}`);
    await join(page, name);
    players.push(page);
  }
  await ann.getByRole("button", { name: "Start Trick Paper Scissors" }).click();
  const watcher = await phone(browser);
  await watcher.goto(`/${code}`);
  await watcher.getByLabel("Your name").fill("Dan");
  await watcher.getByRole("button", { name: "Join", exact: true }).click();
  await expect(heading(watcher)).toHaveText("Everyone is passing a card");
  await expect(hand(watcher)).toHaveCount(0);

  for (let round = 1; round <= 3; round++) {
    for (const [i, page] of players.entries()) {
      await expect(page.getByText(`Round ${round} of 3`)).toBeVisible();
      await expect(heading(page)).toHaveText(`Pass a card to ${NAMES[(i + 1) % 3]}`);
      await expect(hand(page)).toHaveCount(TRICKS);
      await hand(page).first().click();
      await page.getByRole("button", { name: /^Pass (Rock|Paper|Scissors|Star) / }).click();
      if (round === 1 && i === 0) {
        await expectFits(page);
        await expect(page.getByText("Waiting for Bob, Cat…")).toBeVisible();
        await page.getByRole("button", { name: "Pass something else" }).click();
        await hand(page).nth(1).click();
        await page.getByRole("button", { name: /^Pass (Rock|Paper|Scissors|Star) / }).click();
      }
    }

    // Whoever leads a round is the next player along each time.
    let turn = round - 1;
    for (let played = 0; played < TRICKS * 3; played++) {
      if (played % 3 === 0 && played > 0) {
        // The winner of the last trick leads.
        await expect(watcher.getByText(`Trick ${played / 3 + 1} of ${TRICKS}`)).toBeVisible();
        const next = await heading(watcher).textContent();
        turn = NAMES.findIndex((name) => next === `${name}'s turn`);
      }
      const page = players[turn] as Page;
      await expect(heading(page)).toHaveText("Your turn");
      await expect(heading(watcher)).toHaveText(`${NAMES[turn]}'s turn`);
      const left = await hand(page).count();
      const choices = hand(page).and(page.locator(":enabled"));
      // A single choice, which the last card always is, is picked already.
      if ((await choices.count()) > 1) await choices.first().click();
      await page.getByRole("button", { name: /^Play (Rock|Paper|Scissors|Star) / }).click();
      await expect(hand(page)).toHaveCount(left - 1);
      if (round === 1 && played === 4) {
        await expectFits(ann);
        // The hand is kept through a reload.
        await page.reload();
        await expect(hand(page)).toHaveCount(left - 1);
      }
      turn = (turn + 1) % 3;
    }

    if (round < 3) {
      for (const page of [...players, watcher]) {
        await expect(heading(page)).toHaveText(`Round ${round} is over`);
      }
      await expect(scores(watcher).filter({ hasText: "the most: +0" }).first()).toBeVisible();
      await expectFits(ann);
      await expect(watcher.getByRole("button", { name: /^Start round/ })).toHaveCount(0);
      await ann.getByRole("button", { name: `Start round ${round + 1}` }).click();
    }
  }

  for (const page of [...players, watcher])
    await expect(heading(page)).toHaveText(/wins?!|the win!/);
  await expectFits(ann);
  await ann.getByRole("button", { name: "Play again" }).click();
  await expect(ann.getByText("Round 1 of 3")).toBeVisible();
});
