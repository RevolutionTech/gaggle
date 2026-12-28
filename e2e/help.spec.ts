import { expect, type Page, test } from "@playwright/test";
import { join, phone, startRoom } from "./helpers.ts";

async function expectFits(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

for (const { id, name } of [
  { id: "surfwords", name: "Surfwords" },
  { id: "playground", name: "Playground" },
]) {
  test(`help for ${name} opens from the start page, the lobby and the game`, async ({
    browser,
  }) => {
    const ann = await phone(browser);
    await ann.setViewportSize({ width: 360, height: 640 });
    await ann.goto("/?labs");
    await ann.getByRole("link", { name: `How to play ${name}` }).click();
    await expect(ann).toHaveURL(new RegExp(`/help/${id}$`));
    await expect(ann.getByRole("heading", { name: "How to play" })).toBeVisible();
    await expect(ann.getByRole("heading", { name: "Example" })).toBeVisible();
    await expectFits(ann);

    const code = await startRoom(ann, "Ann", name);
    const help = ann.getByRole("dialog", { name: `How to play ${name}` });
    await ann.getByRole("button", { name: "How to play" }).click();
    await expect(help).toBeVisible();
    await help.getByRole("button", { name: "Close" }).click();
    await expect(help).toBeHidden();

    const bob = await phone(browser);
    await bob.goto(`/${code}`);
    await join(bob, "Bob");
    await ann.getByRole("button", { name: `Start ${name}` }).click();
    await ann.getByRole("button", { name: "Help" }).click();
    await expect(help).toBeVisible();
    await help.press("Escape");
    await expect(help).toBeHidden();
    await expect(ann.getByRole("button", { name: `Room ${code}` })).toBeVisible();
    await expectFits(ann);
  });
}

test("a game without help has no button or page for it", async ({ browser }) => {
  const ann = await phone(browser);
  await ann.goto("/help/tic-tac-toe");
  await expect(ann.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await startRoom(ann, "Ann");
  await expect(ann.getByRole("button", { name: "How to play" })).toBeHidden();
});
