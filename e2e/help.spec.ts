import { expect, type Page } from "@playwright/test";
import { join, phone, startRoom, test } from "./helpers.ts";

async function expectFits(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

for (const { id, name } of [
  { id: "surfwords", name: "Surfwords" },
  { id: "skipping-stones", name: "Skipping Stones" },
  { id: "around-the-word", name: "Around the Word" },
  { id: "plumped-together", name: "Plumped Together" },
  { id: "trick-paper-scissors", name: "Trick Paper Scissors" },
  { id: "north-star", name: "North Star" },
  { id: "tie-ara", name: "Tie-ara" },
  { id: "take-a-gander", name: "Take a Gander" },
  { id: "playground", name: "Playground" },
]) {
  test(`help for ${name} has its own page, and opens from the lobby and the game`, async ({
    browser,
  }) => {
    const ann = await phone(browser);
    await ann.setViewportSize({ width: 360, height: 640 });
    await ann.goto(`/help/${id}?labs`);
    await expect(ann.getByRole("heading", { name: "How to play" })).toBeVisible();
    await expect(ann.getByRole("heading", { name: "Example" })).toBeVisible();
    await expectFits(ann);

    const code = await startRoom(ann, "Ann", name);
    const help = ann.getByRole("dialog", { name: `How to play ${name}` });
    await ann.getByRole("button", { name: "How to play" }).click();
    await expect(help).toBeVisible();
    await help.getByRole("button", { name: "Close" }).click();
    await expect(help).toBeHidden();

    const needsThree = [
      "plumped-together",
      "trick-paper-scissors",
      "tie-ara",
      "take-a-gander",
    ].includes(id);
    for (const guest of ["Bob", "Cat"].slice(0, needsThree ? 2 : 1)) {
      const page = await phone(browser);
      await page.goto(`/${code}`);
      await join(page, guest);
    }
    await ann.getByRole("button", { name: `Start ${name}` }).click();
    await ann.getByRole("button", { name: "Help" }).click();
    await expect(help).toBeVisible();
    await help.press("Escape");
    await expect(help).toBeHidden();
    await expect(ann.getByRole("button", { name: `Room ${code}` })).toBeVisible();
    await expectFits(ann);
  });
}

test("there is no help page for a game that does not exist", async ({ page }) => {
  await page.goto("/help/tic-tac-toe");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});
