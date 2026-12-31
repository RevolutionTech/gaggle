import { expect, type Page } from "@playwright/test";
import { join, phone, startRoom, test } from "./helpers.ts";

const heading = (page: Page) => page.getByRole("heading", { level: 2 });
const hand = (page: Page) => page.getByRole("list", { name: "Your adjectives" });
const spectrum = (page: Page, colour: "Blue" | "Yellow") =>
  page.getByRole("list", { name: new RegExp(`^${colour} spectrum`) });
const slot = (page: Page, colour: "Blue" | "Yellow", place: number) =>
  page.getByRole("button", { name: `${colour} spectrum, place ${place} of 13`, exact: true });

async function expectFits(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

/** Plays the next adjective that is still in hand, and returns it. */
async function playAdjective(page: Page, place: number): Promise<string> {
  const card = hand(page).getByRole("button").filter({ hasNotText: "Take back" }).first();
  const word = (await card.textContent()) ?? "";
  await card.click();
  await slot(page, "Blue", place).click();
  await expect(spectrum(page, "Blue")).toContainText(`${word}, place ${place} of 13`);
  return word;
}

/** Drags a card to the middle of a place on a spectrum. */
async function drag(page: Page, name: RegExp, colour: "Blue" | "Yellow", place: number) {
  const card = page.getByRole("button", { name });
  await spectrum(page, colour).scrollIntoViewIfNeeded();
  // Waits for a card that is still sliding to stop.
  await card.hover();
  const to = await spectrum(page, colour).boundingBox();
  if (!to) throw new Error("Not on screen");
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + (to.height * (place - 0.5)) / 13, { steps: 5 });
  await page.mouse.up();
}

test("three find the secret word together while a fourth watches", async ({ browser }) => {
  test.slow();
  const ann = await phone(browser);
  await ann.setViewportSize({ width: 360, height: 640 });
  const code = await startRoom(ann, "Ann", "North Star");
  const [bob, cat] = [await phone(browser), await phone(browser)];
  for (const [page, name] of [
    [bob, "Bob"],
    [cat, "Cat"],
  ] as const) {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto(`/${code}`);
    await join(page, name);
  }
  await ann.getByRole("button", { name: "Start North Star" }).click();
  const watcher = await phone(browser);
  await watcher.goto(`/${code}`);
  await watcher.getByLabel("Your name").fill("Dan");
  await watcher.getByRole("button", { name: "Join", exact: true }).click();
  await expect(heading(watcher)).toHaveText("Who will be the Guide?");
  await expect(watcher.getByRole("button", { name: "I'll be the Guide" })).toHaveCount(0);

  await ann.getByRole("button", { name: "I'll be the Guide" }).click();
  await expect(heading(bob)).toHaveText("Ann is the Guide");
  await ann.getByRole("button", { name: /^Easy/ }).click();
  const card = ann.getByRole("region", { name: "Your secret word" });
  const secret = (await card.locator("p").last().textContent()) ?? "";
  await expect(heading(bob)).toHaveText("Ann is choosing a clue");

  // Two adjectives, one of them taken back first, then a swap.
  await expect(ann.getByRole("button", { name: "2 adjectives to place" })).toBeDisabled();
  await playAdjective(ann, 13);
  await hand(ann).getByRole("button", { name: "Take back" }).click();
  await expect(ann.getByRole("button", { name: "2 adjectives to place" })).toBeVisible();
  const first = await playAdjective(ann, 1);
  const second = await playAdjective(ann, 12);
  await expectFits(ann);
  await hand(ann).getByRole("button").filter({ hasNotText: "Take back" }).first().click();
  await ann.getByRole("button", { name: "Swap 1 and finish" }).click();

  for (const page of [bob, cat, watcher]) {
    await expect(heading(page)).toHaveText("10 guesses left");
    await expect(spectrum(page, "Blue")).toContainText(`${first}, place 1 of 13`);
    await expect(page.getByText(secret, { exact: true })).toHaveCount(0);
  }
  await expect(heading(ann)).toHaveText("Shh! They're thinking");
  // The Guide's word is covered after their first move, until they ask to see it.
  await expect(card).toContainText("Hidden");
  await expect(card).not.toContainText(secret);
  await ann.getByRole("button", { name: "Show secret word" }).click();
  await expect(card).toContainText(secret);
  await ann.getByRole("button", { name: "Hide secret word" }).click();
  await expect(card).not.toContainText(secret);

  // One guesser suggests and the other replaces it.
  await bob.getByRole("textbox").fill("ice cream");
  await expect(bob.getByText("Use a single word, with only letters.")).toBeVisible();
  await bob.getByRole("textbox").fill("Skateboard");
  await bob.getByRole("button", { name: "Suggest" }).click();
  await expect(cat.getByText("Bob suggests")).toBeVisible();
  await expectFits(cat);
  await cat.getByRole("textbox").fill("Submarine");
  await cat.getByRole("button", { name: "Suggest" }).click();
  await bob.getByRole("button", { name: "Lock in “Submarine”" }).click();

  await expect(heading(bob)).toHaveText("It's not “Submarine”");
  await slot(ann, "Yellow", 4).click();
  await ann.getByRole("button", { name: /^Add “as” tokens/ }).click();
  await spectrum(ann, "Blue").getByRole("button", { name: second }).click();
  await spectrum(ann, "Yellow").getByRole("button", { name: "Submarine" }).click();
  await expectFits(ann);
  await ann.getByRole("button", { name: "Finish turn" }).click();
  for (const page of [bob, watcher]) {
    await expect(page.getByRole("list", { name: "Comparisons" })).toHaveText(
      `as ${second} as Submarine`,
    );
  }

  // The second guess, placed by dragging, which also moves the first guess out of the way.
  await expect(heading(bob)).toHaveText("9 guesses left");
  await bob.getByRole("textbox").fill("submarine");
  await expect(bob.getByText("That has been guessed already.")).toBeVisible();
  await bob.getByRole("textbox").fill("Skateboard");
  await bob.getByRole("button", { name: "Suggest" }).click();
  await cat.getByRole("button", { name: "Lock in “Skateboard”" }).click();
  await expect(heading(ann)).toHaveText("Place “Skateboard”");
  await drag(ann, /Skateboard/, "Yellow", 4);
  await expect(spectrum(ann, "Yellow")).toContainText("Skateboard, place 4 of 13");
  await expect(spectrum(ann, "Yellow")).toContainText("Submarine, place 5 of 13");
  await drag(ann, /Submarine ?, place/, "Yellow", 10);
  await expect(spectrum(ann, "Yellow")).toContainText("Submarine, place 10 of 13");
  await ann.getByRole("button", { name: "Finish turn" }).click();

  await expect(heading(ann)).toHaveText("Play an adjective");
  await playAdjective(ann, 7);
  await ann.getByRole("button", { name: "Finish turn" }).click();
  await expect(bob.getByRole("heading", { name: "8 guesses left" })).toBeVisible();
  await bob.getByRole("textbox").fill(secret.toLowerCase());
  await bob.getByRole("button", { name: "Suggest" }).click();
  await cat.getByRole("button", { name: /^Lock in/ }).click();

  for (const page of [ann, bob, cat, watcher]) {
    await expect(heading(page)).toHaveText("You found it in 3 guesses!");
    await expect(page.getByText("You're all stars!")).toBeVisible();
    await expect(page.getByRole("region", { name: "The secret word was" })).toContainText(secret);
  }
  await expectFits(ann);
  await ann.getByRole("button", { name: "Play again" }).click();
  await expect(heading(bob)).toHaveText("Who will be the Guide?");
});
