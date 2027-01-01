import { expect, type Page } from "@playwright/test";
import { join, phone, startRoom, test } from "./helpers.ts";

const NAMES = ["Ann", "Bob", "Cat"];
const CLUES = 12;

const heading = (page: Page) => page.getByRole("heading", { level: 2 });
const market = (page: Page) => page.getByRole("list", { name: "Market" });
const stall = (page: Page, name: string) =>
  market(page).getByRole("listitem").filter({ hasText: name });
const yours = (page: Page) => page.getByRole("list", { name: "Your boxes" });

async function expectFits(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

/** Reads the word on one of another player's boxes, before any clue covers it. */
async function readLabel(page: Page, name: string, box: number): Promise<string> {
  const label = stall(page, name).getByRole("button").nth(box).locator("span.font-extrabold");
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
    words.push(await Promise.all([0, 1, 2, 3].map((box) => readLabel(reader, name, box))));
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
  await expect(ann.getByText(/^Everyone will be told: 1 [a-z]+$/)).toBeVisible();
  await ann.getByRole("button", { name: "Give clue for 1 box" }).click();
  await expect(heading(bob)).toHaveText("zigzag");
  for (const page of [...players, watcher]) {
    const counts = page.getByRole("list", { name: "Boxes in this clue" });
    await expect(counts.getByRole("listitem")).toHaveText([/^1 (wood|metal|plastic|cardboard)$/]);
  }
  // Only the box made of that material can be picked.
  await expect(yours(bob).getByRole("button")).toHaveCount(1);
  await expect(yours(bob).getByText("Not in this clue")).toHaveCount(3);
  await yours(bob).getByRole("button").first().click();
  await bob.getByRole("button", { name: /^Pick / }).click();
  await expect(bob.getByText("Waiting for Cat…")).toBeVisible();
  await bob.getByRole("button", { name: "Change my answer" }).click();
  await bob.getByRole("button", { name: /^Pick / }).click();
  await cat.getByRole("button", { name: "It's about none of mine" }).click();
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
    await page.getByRole("button", { name: "Give clue for 1 box" }).click();
    for (const i of others) {
      await players[i]?.getByRole("button", { name: "It's about none of mine" }).click();
    }
  }

  for (const [i, page] of players.entries()) {
    await expect(heading(page)).toHaveText("What do your labels say?");
    const list = page.getByRole("list", { name: "Words" });
    await expect(list.getByRole("button")).toHaveCount(19);
    // Cat gets the first two the wrong way round.
    const [first = "", second = "", ...rest] = words[i] ?? [];
    const answers = i === 2 ? [second, first, ...rest] : [first, second, ...rest];
    for (const word of answers) await list.getByRole("button", { name: word, exact: true }).click();
    if (i === 0) await expectFits(page);
    await page.getByRole("button", { name: "Lock in my guess" }).click();
  }
  for (const page of [...players, watcher]) {
    await expect(heading(page)).toHaveText("You scored 10 out of 12!");
  }
  await expect(watcher.getByText("✓ Right")).toHaveCount(10);
  await expectFits(ann);
  await ann.getByRole("button", { name: "Play again" }).click();
  await expect(heading(ann)).toHaveText("Who has a clue?");
});
