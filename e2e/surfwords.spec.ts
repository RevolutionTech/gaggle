import { expect, type Page, test } from "@playwright/test";
import { join, phone, startRoom } from "./helpers.ts";

const heading = (page: Page) => page.getByRole("heading", { level: 2 });
const words = (page: Page) => page.getByRole("list", { name: "Words" }).getByRole("button");
const board = (page: Page, number: number) =>
  page.getByRole("button", { name: new RegExp(`^Board ${number}:`) });
const guess = (page: Page, number: number) =>
  page.getByLabel(`Name for board ${number}`, { exact: true });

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
  const code = await startRoom(ann, "Ann", "Surfwords");
  const players = [ann];
  for (const name of ["Bob", "Cat"]) {
    const page = await phone(browser);
    await page.goto(`/${code}`);
    await join(page, name);
    players.push(page);
  }
  await ann.getByRole("button", { name: "Start Surfwords" }).click();
  const watcher = await phone(browser);
  await watcher.goto(`/${code}`);
  await watcher.getByLabel("Your name").fill("Dan");
  await watcher.getByRole("button", { name: "Join", exact: true }).click();
  await expect(watcher.getByText("You're watching.")).toBeVisible();

  await expect(heading(ann)).toContainText("turn");
  const designs = await watcher
    .getByRole("region", { name: /^Board/ })
    .evaluateAll((boards) => boards.map((board) => getComputedStyle(board).background));
  expect(new Set(designs).size).toBe(6);
  const texts = await Promise.all(players.map((page) => heading(page).textContent()));
  const first = texts.indexOf("Your turn");
  for (let i = 0; i < 12; i++) {
    const page = players[(first + i) % 3] as Page;
    const number = (i % 6) + 1;
    await expect(heading(page)).toHaveText("Your turn");
    await expect(words(page)).toHaveCount(10);
    await expect(board(page, number)).toBeDisabled();
    const word = (await words(page).first().textContent()) ?? "";
    await words(page).first().click();
    if (i < 5) await expect(board(page, number + 1)).toBeDisabled();
    await board(page, number).click();
    if (i < 11) {
      await expect(board(watcher, number)).toHaveAccessibleName(new RegExp(`\\b${word}$`));
      await expect(words(watcher).first()).toBeDisabled();
    }
    if (i === 1) {
      // Naming goes on while others place words, and survives the change of turn and phase.
      await guess(ann, 1).fill("The Seas");
      await expect(board(ann, 4)).toBeDisabled();
      await expect(ann.getByText("Opens once board 3 has a word")).toBeVisible();
      await expect(watcher.getByRole("textbox")).toHaveCount(0);
    }
    if (i === 8) await expectFits(ann);
  }

  await expect(heading(watcher)).toHaveText("Names are coming in");
  await expect(watcher.getByRole("textbox")).toHaveCount(0);

  for (const page of players) {
    await expect(heading(page)).toHaveText("Name every board");
    await expect(heading(page)).toBeInViewport();
  }

  // Unfinished guesses survive opening the lobby at once, and a reload.
  await expect(guess(ann, 1)).toHaveValue("The Seas");
  await guess(ann, 1).fill("The Sea");
  await ann.getByRole("button", { name: /^Room/ }).click();
  await ann.getByRole("button", { name: "Back to the game" }).click();
  await expect(guess(ann, 1)).toHaveValue("The Sea");
  await ann.reload();
  await expect(guess(ann, 1)).toHaveValue("The Sea");

  for (const [i, page] of players.entries()) {
    await expect(page.getByRole("button", { name: /to go$/ })).toBeDisabled();
    if (i > 0) await guess(page, 1).fill("seas");
    await guess(page, 2).fill(`only ${i}`);
    for (let number = 3; number <= 6; number++) await guess(page, number).fill("same");
    if (i === 0) {
      const words = await page.getByRole("region", { name: "Board 5" }).innerText();
      const word = words.match(/(\w+) · /)?.[1] ?? "";
      await guess(page, 5).fill(`${word}s`);
      await expect(page.getByText(`You can't use “${word}”`)).toBeVisible();
      await expect(page.getByRole("button", { name: "1 name to fix" })).toBeDisabled();
      await guess(page, 5).fill("same");
    }
    await page.getByRole("button", { name: "I'm done" }).click();
    if (i === 0) {
      await expect(page.getByText("Waiting for Bob, Cat…")).toBeVisible();
      await page.getByRole("button", { name: "Change my names" }).click();
      await expect(guess(page, 2)).toHaveValue("only 0");
      await page.getByRole("button", { name: "I'm done" }).click();
      await expect(watcher.getByText("Waiting for Bob, Cat…")).toBeVisible();
      await expect(watcher.getByText("only 0")).toBeHidden();
    }
  }

  for (const page of [...players, watcher]) {
    await expect(heading(page)).toHaveText("The team scored 10 out of 12");
    await expect(heading(page)).toBeInViewport();
    const first = page.getByRole("region", { name: "Board 1", exact: true });
    await expect(first).toContainText("2 points");
    await expect(first).toContainText("Match: Ann, Bob, Cat");
    await expect(page.getByRole("region", { name: "Board 2" })).toContainText("0 points");
  }
  await expectFits(ann);
  await ann.getByRole("button", { name: "Play again" }).click();
  await expect(words(watcher)).toHaveCount(10);
  await expect(board(watcher, 1)).toHaveAccessibleName("Board 1: empty");
});

test("help opens from the start page, the lobby and the game", async ({ browser }) => {
  const ann = await phone(browser);
  await ann.setViewportSize({ width: 360, height: 640 });
  await ann.goto("/");
  await ann.getByRole("link", { name: "How to play Surfwords" }).click();
  await expect(ann).toHaveURL(/\/help\/surfwords$/);
  await expect(ann.getByRole("heading", { name: "How to play" })).toBeVisible();
  await expectFits(ann);

  const code = await startRoom(ann, "Ann", "Surfwords");
  const help = ann.getByRole("dialog", { name: "How to play Surfwords" });
  await ann.getByRole("button", { name: "How to play" }).click();
  await expect(help).toBeVisible();
  await help.getByRole("button", { name: "Close" }).click();
  await expect(help).toBeHidden();

  const bob = await phone(browser);
  await bob.goto(`/${code}`);
  await join(bob, "Bob");
  await ann.getByRole("button", { name: "Start Surfwords" }).click();
  await ann.getByRole("button", { name: "Help" }).click();
  await expect(help).toBeVisible();
  await help.press("Escape");
  await expect(help).toBeHidden();
  await expect(words(ann)).toHaveCount(10);
  await expectFits(ann);
});
