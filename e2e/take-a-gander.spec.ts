import { expect, type Page } from "@playwright/test";
import { join, phone, startRoom, test } from "./helpers.ts";

const NAMES = ["Ann", "Bob", "Cat"];
const CLUES = 12;

const heading = (page: Page) => page.getByRole("heading", { level: 2 });
const market = (page: Page) => page.getByRole("list", { name: "Market" });
const stall = (page: Page, name: string) =>
  market(page).getByRole("listitem").filter({ hasText: name });
const yours = (page: Page) => page.getByRole("list", { name: "Your cartons" });

async function expectFits(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

/** Reads the fruit and word on one of another player's cartons, before any clue covers it. */
async function readLabel(page: Page, name: string, carton: number): Promise<string> {
  const label = stall(page, name).getByRole("button").nth(carton).locator("span.font-extrabold");
  return (await label.textContent()) ?? "";
}

test("three play a full game while a fourth watches", async ({ browser }) => {
  test.slow();
  const ann = await phone(browser);
  await ann.setViewportSize({ width: 360, height: 640 });
  const code = await startRoom(ann, "Ann", "Take a Gander");
  const bob = await phone(browser);
  const cat = await phone(browser);
  for (const [page, name] of [
    [bob, "Bob"],
    [cat, "Cat"],
  ] as const) {
    await page.goto(`/${code}`);
    await join(page, name);
  }
  await ann.getByRole("button", { name: "Start Take a Gander" }).click();
  const watcher = await phone(browser);
  await watcher.goto(`/${code}`);
  await watcher.getByLabel("Your name").fill("Dan");
  await watcher.getByRole("button", { name: "Join", exact: true }).click();
  await expect(heading(watcher)).toHaveText("Waiting for a clue");

  const players = [ann, bob, cat];
  await expect(heading(ann)).toHaveText("Who has a clue?");
  await expectFits(ann);
  // Each player's words are read from the phone of the next.
  const words: string[][] = [];
  for (const [i, name] of NAMES.entries()) {
    const reader = players[(i + 1) % 3] ?? ann;
    words.push([await readLabel(reader, name, 0), await readLabel(reader, name, 1)]);
  }
  for (const [i, page] of players.entries()) {
    for (const word of words[i] ?? []) await expect(page.getByText(word)).toHaveCount(0);
  }
  for (const word of words.flat()) await expect(watcher.getByText(word)).toHaveCount(0);

  // Bob starts a clue, but Ann gives hers first.
  await bob.getByLabel("Your one-word clue").fill("unfinished");
  await stall(ann, "Bob").getByRole("button").first().click();
  await ann.getByLabel("Your one-word clue").fill(words[1]?.[0] ?? "");
  await expect(ann.getByRole("alert")).toHaveText("That word is on a label you can see.");
  await ann.getByLabel("Your one-word clue").fill("zigzag");
  await ann.getByRole("button", { name: "Give clue for 1 carton" }).click();
  await expect(heading(bob)).toHaveText("zigzag");
  await yours(bob).getByRole("button").first().click();
  await bob.getByRole("button", { name: /^Pick / }).click();
  await expect(bob.getByText("Waiting for Cat…")).toBeVisible();
  await bob.getByRole("button", { name: "Change my answer" }).click();
  await bob.getByRole("button", { name: /^Pick / }).click();
  await cat.getByRole("button", { name: "It's about neither" }).click();
  await expect(watcher.getByRole("region", { name: "Last clue" })).toContainText("1 of 1 right");
  await expect(yours(bob)).toContainText("✓ zigzag: yes");
  await expect(bob.getByLabel("Your one-word clue")).toHaveValue("unfinished");
  await expectFits(ann);

  for (let given = 1; given < CLUES; given++) {
    const giver = given % 3;
    const page = players[giver] ?? ann;
    const others = [0, 1, 2].filter((i) => i !== giver);
    await stall(page, NAMES[others[0] ?? 0] ?? "")
      .getByRole("button")
      .first()
      .click();
    await page.getByLabel("Your one-word clue").fill("wobbly");
    await page.getByRole("button", { name: "Give clue for 1 carton" }).click();
    for (const i of others) {
      await players[i]?.getByRole("button", { name: "It's about neither" }).click();
    }
  }

  for (const [i, page] of players.entries()) {
    await expect(heading(page)).toHaveText("What do your labels say?");
    const list = page.getByRole("list", { name: "Words" });
    await expect(list.getByRole("button")).toHaveCount(17);
    // Cat gets both the wrong way round.
    const [first = "", second = ""] = words[i] ?? [];
    const answers = i === 2 ? [second, first] : [first, second];
    for (const word of answers) await list.getByRole("button", { name: word, exact: true }).click();
    if (i === 0) await expectFits(page);
    await page.getByRole("button", { name: "Lock in my guess" }).click();
  }
  for (const page of [...players, watcher]) {
    await expect(heading(page)).toHaveText("You scored 4 out of 6!");
  }
  await expect(watcher.getByText("✓ Right")).toHaveCount(4);
  await expectFits(ann);
  await ann.getByRole("button", { name: "Play again" }).click();
  await expect(heading(ann)).toHaveText("Who has a clue?");
});
