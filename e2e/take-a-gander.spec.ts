import { expect, type Page } from "@playwright/test";
import { join, phone, startRoom, test } from "./helpers.ts";

const NAMES = ["Ann", "Bob", "Cat"];
const CLUES = 12;

const heading = (page: Page) => page.getByRole("heading", { level: 2 });
const market = (page: Page) => page.getByRole("list", { name: "Market" });
const stall = (page: Page, name: string) =>
  market(page).getByRole("listitem").filter({ hasText: name });
const yours = (page: Page) => page.getByRole("list", { name: "Your boxes" });
const yourBox = (page: Page, box: number) => yours(page).getByRole("listitem").nth(box);
const guesses = (page: Page) => page.getByRole("list", { name: "Latest guesses" });
const guessField = (page: Page) => page.getByLabel(/^Guess your [a-z]+ word$/);
const guessButton = (page: Page) => page.getByRole("button", { name: "Guess", exact: true });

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

const hintFor = (word: string) => `Starts with ${word[0]}, ${word.length} letters`;
/** Fits the hint for a word, without being it. */
const wrongFor = (word: string) => `${word[0]}${"q".repeat(word.length - 1)}`;

async function guess(page: Page, box: number, word: string) {
  await yourBox(page, box).getByRole("button").click();
  await guessField(page).fill(word);
  await guessButton(page).click();
}

test("three play a full game while a fourth watches", async ({ browser }) => {
  test.slow();
  const ann = await phone(browser);
  await ann.setViewportSize({ width: 360, height: 640 });
  const code = await startRoom(ann, "Ann", "Take a Gander");
  const bob = await phone(browser);
  await bob.setViewportSize({ width: 360, height: 640 });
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
  const [annWords = [], bobWords = [], catWords = []] = words;
  for (const [i, page] of players.entries()) {
    for (const [box, word] of (words[i] ?? []).entries()) {
      await expect(page.getByText(word, { exact: true })).toHaveCount(0);
      await expect(yourBox(page, box)).toContainText(hintFor(word));
    }
  }
  for (const word of words.flat()) {
    await expect(watcher.getByText(word, { exact: true })).toHaveCount(0);
  }
  await expect(watcher.getByText(hintFor(annWords[0] ?? "")).first()).toBeAttached();
  // Yours and both of the others' say how many clues they hold.
  await expect(ann.getByText("3 own clues left")).toHaveCount(3);
  await expect(ann.getByText("3 shared clues left")).toBeAttached();
  await expect(ann.getByText("Strikes: 0 of 3")).toBeVisible();

  // Bob starts a clue and a guess, but Ann gives her clue first.
  await bob.getByLabel("Your one-word clue").fill("unfinished");
  await yourBox(bob, 1).getByRole("button").click();
  await guessField(bob).fill(bobWords[1]?.slice(0, 1) ?? "");
  await expect(bob.getByText(`It needs ${bobWords[1]?.length} letters.`)).toBeVisible();
  await expect(guessButton(bob)).toBeDisabled();
  await expectFits(bob);

  await stall(ann, "Bob").getByRole("button").first().click();
  await ann.getByLabel("Your one-word clue").fill(bobWords[0] ?? "");
  await expect(ann.getByRole("alert")).toHaveText("That word is on a label you can see.");
  await ann.getByLabel("Your one-word clue").fill("zigzag");
  await expect(ann.getByText(/^Everyone will be told: 1 [a-z]+$/)).toBeVisible();
  await ann.getByRole("button", { name: "Give clue for 1 box" }).click();
  await expect(heading(bob)).toHaveText("zigzag");
  for (const page of [...players, watcher]) {
    const counts = page.getByRole("list", { name: "Boxes in this clue" });
    await expect(counts.getByRole("listitem")).toHaveText([/^1 (cardboard|wood|metal|plastic)$/]);
  }
  for (const page of [bob, cat, watcher]) {
    await expect(page.getByRole("region", { name: "Ann's boxes" })).toContainText(
      "Ann gave this clue, so it is not about these.",
    );
    await expect(stall(page, "Ann")).toHaveCount(0);
  }
  await expectFits(bob);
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
  await expect(guessField(bob)).toHaveValue(bobWords[1]?.slice(0, 1) ?? "");

  // Ann starts a clue about the word that Bob is about to guess.
  await stall(ann, "Bob").getByRole("button").nth(1).click();
  await expect(ann.getByRole("button", { name: "Type a clue" })).toBeVisible();
  await guessField(bob).fill(bobWords[1] ?? "");
  await guessButton(bob).click();
  await expect(guesses(bob)).toContainText(`You guessed ${bobWords[1]}`);
  for (const page of [ann, cat, watcher]) {
    await expect(guesses(page)).toContainText(`Bob guessed ${bobWords[1]}`);
    await expect(guesses(page)).toContainText("right! +1");
    await expect(page.getByText("Score: 1")).toBeVisible();
  }
  await expect(ann.getByRole("button", { name: "Tap the boxes it fits" })).toBeVisible();
  await expect(guessField(bob)).toHaveValue("");
  const bobNext = await readLabel(ann, "Bob", 1);
  expect(bobNext).not.toBe(bobWords[1]);
  await expect(yourBox(bob, 1)).toContainText(hintFor(bobNext));

  await expect(guesses(cat)).toContainText("right! +1");
  await guess(cat, 0, wrongFor(catWords[0] ?? ""));
  for (const page of [...players, watcher]) {
    await expect(guesses(page)).toContainText("wrong, strike 1");
    await expect(page.getByText("Strikes: 1 of 3")).toBeVisible();
  }
  await expect(yourBox(cat, 0)).toContainText(`Not ${wrongFor(catWords[0] ?? "")}`);
  await expect(cat.getByText("You already tried that.")).toBeVisible();
  await expect(guessButton(cat)).toBeDisabled();
  await expectFits(cat);
  await expectFits(ann);

  for (let given = 1; given < CLUES; given++) {
    const giver = given % 3;
    const page = players[giver] ?? ann;
    const others = [0, 1, 2].filter((i) => i !== giver);
    await expect(heading(page)).toHaveText("Who has a clue?");
    await stall(page, NAMES[others[0] ?? 0] ?? "")
      .getByRole("button")
      .first()
      .click();
    await page.getByLabel("Your one-word clue").fill("wobbly");
    await page.getByRole("button", { name: "Give clue for 1 box" }).click();
    if (given === CLUES - 1) await expect(ann.getByText("This is the last clue")).toBeVisible();
    for (const i of others) {
      await players[i]?.getByRole("button", { name: "It's about none of mine" }).click();
    }
    if (given === 1) await expect(yourBox(ann, 0)).toContainText("wobbly: not picked");
  }

  for (const page of [...players, watcher]) await expect(heading(page)).toHaveText("Last guesses");
  await guess(ann, 0, annWords[0] ?? "");
  await expect(yourBox(ann, 0)).toContainText("✓ Solved");
  await yourBox(ann, 1).getByRole("button").click();
  await guessField(ann).fill(annWords[1] ?? "");
  await guessButton(ann).click();
  await expect(yourBox(ann, 1)).toContainText("✓ Solved");
  await expectFits(ann);
  await ann.getByRole("button", { name: "I'm done guessing" }).click();
  await expect(bob.getByText("Still guessing: you and Cat.")).toBeVisible();
  await ann.getByRole("button", { name: "Keep guessing" }).click();
  await expect(bob.getByText("Still guessing: Ann, you and Cat.")).toBeVisible();
  await ann.getByRole("button", { name: "I'm done guessing" }).click();

  await expect(guesses(cat)).toContainText(`Ann guessed ${annWords[1]}`);
  await guess(cat, 1, wrongFor(catWords[1] ?? ""));
  await expect(guesses(bob)).toContainText("wrong, strike 2");
  await cat.getByRole("button", { name: "I'm done guessing" }).click();
  await expect(bob.getByText("Still guessing: you.")).toBeVisible();
  await bob.getByRole("button", { name: "I'm done guessing" }).click();

  for (const page of [...players, watcher]) {
    await expect(heading(page)).toHaveText("You scored 3 points!");
  }
  await expect(watcher.getByText("Everyone has finished guessing.")).toBeVisible();
  await expect(watcher.getByText("✓ Solved")).toHaveCount(3);
  await expect(watcher.getByText("✗ Not solved")).toHaveCount(10);
  await expectFits(ann);
  await ann.getByRole("button", { name: "Play again" }).click();
  await expect(heading(ann)).toHaveText("Who has a clue?");
});
