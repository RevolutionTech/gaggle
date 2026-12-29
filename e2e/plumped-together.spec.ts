import { expect, type Page } from "@playwright/test";
import { join, phone, startRoom, test } from "./helpers.ts";

const NAMES = ["Ann", "Bob", "Cat"];

const heading = (page: Page) => page.getByRole("heading", { level: 2 });
const hand = (page: Page) => page.getByRole("list", { name: "Your objects" }).getByRole("button");
const objectOf = (page: Page, name: string) =>
  page.getByRole("region", { name: new RegExp(`^${name}: `) });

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
  const code = await startRoom(ann, "Ann", "Plumped Together");
  const players = [ann];
  for (const name of NAMES.slice(1)) {
    const page = await phone(browser);
    await page.goto(`/${code}`);
    await join(page, name);
    players.push(page);
  }
  await ann.getByRole("button", { name: "Start Plumped Together" }).click();
  const watcher = await phone(browser);
  await watcher.goto(`/${code}`);
  await watcher.getByLabel("Your name").fill("Dan");
  await watcher.getByRole("button", { name: "Join", exact: true }).click();
  await expect(heading(watcher)).toHaveText("Everyone is packing");

  for (let round = 1; round <= 4; round++) {
    const secrets: string[] = [];
    for (const [i, page] of players.entries()) {
      await expect(page.getByText(`Round ${round} of 4`)).toBeVisible();
      await expect(hand(page)).toHaveCount(5);
      const card = page.getByRole("region", { name: "Your category" });
      secrets.push((await card.locator("p").last().textContent()) ?? "");
      await hand(page).first().click();
      await page.getByRole("button", { name: /^Bring “/ }).click();
      if (round === 1 && i === 0) {
        await expectFits(page);
        await expect(page.getByText("Waiting for Bob, Cat…")).toBeVisible();
        await page.getByRole("button", { name: "Bring something else" }).click();
        await hand(page).nth(1).click();
        await page.getByRole("button", { name: /^Bring “/ }).click();
      }
    }
    await expect(heading(watcher)).toHaveText("Everyone is matching");

    // Ann is always right. The others mix up the two objects they can see.
    for (const [i, page] of players.entries()) {
      const others = [0, 1, 2].filter((other) => other !== i);
      await expect(page.getByRole("button", { name: "2 objects to go" })).toBeDisabled();
      for (const other of others) {
        const answer = i === 0 ? other : others.find((id) => id !== other);
        const section = objectOf(page, NAMES[other] ?? "");
        // The next object opens by itself.
        await expect(section.getByRole("button", { expanded: true })).toBeVisible();
        await expect(section.getByRole("button", { name: secrets[i] ?? "" })).toHaveCount(0);
        await section.getByRole("button", { name: secrets[answer ?? 0] ?? "" }).click();
      }
      await expect(page.getByText("You think the decoy is")).toBeVisible();
      if (round === 1 && i === 0) {
        await expectFits(page);
        // Matches are kept through a reload.
        await page.reload();
        await expect(objectOf(page, "Bob")).toContainText(secrets[1] ?? "");
      }
      await page.getByRole("button", { name: "I'm done" }).click();
      if (round === 1 && i === 0) {
        await page.getByRole("button", { name: "Change my matches" }).click();
        await page.getByRole("button", { name: "I'm done" }).click();
      }
    }

    for (const page of [...players, watcher]) {
      await expect(heading(page)).toHaveText("All matched up!");
    }
    await expect(watcher.getByRole("button", { name: /^Reveal/ })).toHaveCount(0);
    await ann.getByRole("button", { name: /^Reveal your “/ }).click();
    for (const page of [...players, watcher]) {
      await expect(page.getByText("Nobody got it")).toBeVisible();
    }
    await players[1]?.getByRole("button", { name: /^Reveal your “/ }).click();
    await expect(watcher.getByText("got it: +1, and +1 for Bob")).toBeVisible();
    await expect(watcher.getByText("The ants' decoy was")).toHaveCount(0);
    await ann.getByRole("button", { name: /^Reveal Cat's “/ }).click();
    await expect(watcher.getByText("The ants' decoy was")).toBeVisible();
    await expectFits(ann);
    const next = round === 4 ? "See who won" : `Start round ${round + 1}`;
    await ann.getByRole("button", { name: next }).click();
  }

  await expect(heading(ann)).toHaveText("You win!");
  for (const page of [...players.slice(1), watcher]) {
    await expect(heading(page)).toHaveText("Ann wins!");
  }
  const scores = watcher.getByRole("list", { name: "Scores" }).getByRole("listitem");
  await expect(scores).toHaveText(["Ann8 points", "Bob4 points", "Cat4 points"]);
  await expectFits(ann);
  await ann.getByRole("button", { name: "Play again" }).click();
  await expect(ann.getByText("Round 1 of 4")).toBeVisible();
});
