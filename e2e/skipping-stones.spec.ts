import { type Browser, expect, type Page } from "@playwright/test";
import {
  arrows,
  headline,
  inTurnOrder,
  join,
  phone,
  player,
  skipStone,
  startRoom,
  stones,
  targets,
  test,
} from "./helpers.ts";

const cards = (page: Page) => page.getByRole("button", { name: /^Row / });
const START = "Start Skipping Stones";

/** Two players' pages at least, with the host's first. */
async function room(browser: Browser, ...guests: string[]): Promise<[Page, Page, ...Page[]]> {
  const ann = await phone(browser);
  const code = await startRoom(ann, "Ann");
  const pages: Page[] = [];
  for (const name of guests) {
    const page = await phone(browser);
    await page.goto(`/${code}`);
    await join(page, name);
    pages.push(page);
  }
  return [ann, ...pages] as [Page, Page, ...Page[]];
}

test("two play a full game while a third watches, then rematch", async ({ browser }) => {
  test.slow();
  const [ann, bob, cat] = (await room(browser, "Bob", "Cat")) as [Page, Page, Page];
  // Skips the replay of each move, which would take minutes over a whole game.
  for (const page of [ann, bob, cat]) await page.emulateMedia({ reducedMotion: "reduce" });

  await ann.getByRole("button", { name: "Choose players" }).click();
  await ann.getByRole("checkbox", { name: "Ann" }).check();
  await ann.getByRole("checkbox", { name: "Bob" }).check();
  await expect(ann.getByRole("checkbox", { name: "Cat" })).toBeDisabled();
  await ann.getByRole("button", { name: START }).click();

  await expect(cat.getByText("You're watching.")).toBeVisible();
  await expect(cards(cat)).toHaveCount(20);
  const enabled = (page: Page) => page.getByRole("button", { name: /^Row /, disabled: false });
  const [first, second] = await inTurnOrder(ann, bob);
  await expect(enabled(first)).toHaveCount(2);
  await expect(enabled(second)).toHaveCount(0);
  await expect(enabled(cat)).toHaveCount(0);
  // Each player's own stones start on their nearest row, with the smooth one on the left.
  for (const page of [first, second]) {
    await expect(page.getByRole("button", { name: /^Row 4, column 2.*your smooth/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Row 4, column 4.*your ripple/ })).toBeVisible();
  }

  const random = (options: number) => Math.floor(Math.random() * options);
  const again = ann.getByRole("button", { name: "Play again" });
  for (let move = 0; !(await again.isVisible()); move++) {
    await skipStone(move % 2 === 0 ? first : second, random);
    const next = move % 2 === 0 ? second : first;
    await expect(headline(next)).toHaveText(/Your turn|win|draw/);
    // The room adds the button in the same update as the result.
    if ((await headline(next).textContent()) !== "Your turn") await expect(again).toBeVisible();
  }
  await expect(headline(cat)).toHaveText(/wins!|draw/);
  await expect(cat.getByText(/has no moves left/)).toBeVisible();
  await expect(cat.getByText("Waiting for Ann to start the next game.")).toBeVisible();

  await again.click();
  for (const page of [ann, bob, cat]) {
    await expect(headline(page)).toContainText("turn");
    await expect(cards(page)).toHaveCount(20);
  }
});

test("each move is replayed, and a stone can be put back", async ({ browser }) => {
  const [ann, bob] = await room(browser, "Bob");
  await ann.getByRole("button", { name: START }).click();
  const [first, second] = await inTurnOrder(ann, bob);

  const stone = first.getByRole("button", { name: /your smooth stone$/ });
  const instruction = first.getByText("Now tap a highlighted card to skip to.");
  await stone.click();
  await expect(instruction).toBeVisible();
  await stone.click();
  await expect(instruction).toBeHidden();

  await skipStone(first);
  await expect(headline(second)).toHaveText(/^(Ann|Bob) skips a stone$/);
  await expect(headline(second)).toHaveText("Your turn");
  await expect(second.getByText(/^(Ann|Bob) collected .* Tap /)).toBeVisible();
});

test("a player can shift the pond, undo it, and shift it again", async ({ browser }) => {
  test.slow();
  const [ann, bob] = await room(browser, "Bob");
  for (const page of [ann, bob]) await page.emulateMedia({ reducedMotion: "reduce" });
  await ann.getByRole("button", { name: START }).click();
  let [mover, other] = await inTurnOrder(ann, bob);
  await expect(arrows(mover)).toHaveCount(0);

  /** Picks a stone with an arrow in its row or column, if there is one. */
  const pickShiftable = async (page: Page) => {
    for (const stone of await stones(page).all()) {
      await stone.click();
      if ((await arrows(page).count()) > 0) return true;
      await stone.click();
    }
    return false;
  };
  // There is nowhere to shift to until someone has collected a card.
  const random = (options: number) => Math.floor(Math.random() * options);
  while (!(await pickShiftable(mover))) {
    await skipStone(mover, random);
    [mover, other] = [other, mover];
    await expect(headline(mover)).toHaveText("Your turn");
  }
  await expect(arrows(other)).toHaveCount(0);

  const names = (page: Page) =>
    cards(page).evaluateAll((all) => all.map((card) => card.getAttribute("aria-label")));
  const before = await names(mover);
  const theirs = await names(other);
  await arrows(mover).first().click();
  expect(await names(mover)).not.toEqual(before);
  await expect(arrows(mover)).toHaveCount(0);
  await mover.getByRole("button", { name: "Undo shift" }).click();
  expect(await names(mover)).toEqual(before);

  // Others see a shift only once the turn is taken, and then it is replayed.
  await other.emulateMedia({ reducedMotion: "no-preference" });
  await arrows(mover).first().click();
  expect(await names(other)).toEqual(theirs);
  await targets(mover).first().click();
  await expect(headline(other)).toHaveText(/ shifts the pond$/);
  await expect(headline(other)).toHaveText(/ skips a stone$/);
  await expect(headline(other)).toHaveText(/Your turn|win|draw/);
});

test("a player who drops off returns to the same game", async ({ browser }) => {
  const [ann, bob] = await room(browser, "Bob");
  await ann.getByRole("button", { name: START }).click();
  const [first, second] = await inTurnOrder(ann, bob);
  await skipStone(first);
  await expect(headline(second)).toHaveText("Your turn");

  const url = bob.url();
  const context = bob.context();
  const turn = (await headline(bob).textContent()) ?? "";
  await bob.close();
  await expect(ann.getByText("Waiting for Bob to come back…")).toBeVisible();

  const reopened = await context.newPage();
  await reopened.goto(url);
  await expect(headline(reopened)).toHaveText(turn);
  await expect(ann.getByText("Waiting for Bob to come back…")).toBeHidden();
});

test("leaving forfeits, and the host can open the room during a game", async ({ browser }) => {
  const [ann, bob] = await room(browser, "Bob");
  await ann.getByRole("button", { name: START }).click();

  await ann.getByRole("button", { name: /^Room/ }).click();
  await expect(player(ann, "Bob")).toBeVisible();
  await ann.getByRole("button", { name: "Back to the game" }).click();

  await bob.getByRole("button", { name: /^Room/ }).click();
  await bob.getByRole("button", { name: "Leave room" }).click();
  await expect(headline(ann)).toHaveText("You win!");
  await expect(ann.getByText("Bob left.")).toBeVisible();
  await expect(ann.getByRole("button", { name: "Play again" })).toBeHidden();
  await ann.getByRole("button", { name: /^Room/ }).click();
  await expect(ann.getByRole("button", { name: "End the game" })).toBeHidden();
  await expect(ann.getByRole("button", { name: "Needs 1 more player" })).toBeDisabled();

  const cat = await phone(browser);
  await cat.goto(ann.url());
  // Cat lands on the finished game rather than the lobby, so `join` does not fit.
  await cat.getByLabel("Your name").fill("Cat");
  await cat.getByRole("button", { name: "Join", exact: true }).click();
  await expect(player(ann, "Cat")).toBeVisible();
  await ann.getByRole("button", { name: START }).click();
  for (const page of [ann, cat]) await expect(headline(page)).toContainText("turn");
});

test("the pond and the help fit a narrow phone", async ({ browser }) => {
  const [ann] = await room(browser, "W".repeat(16));
  await ann.setViewportSize({ width: 360, height: 640 });
  await ann.getByRole("button", { name: START }).click();
  await expect(cards(ann)).toHaveCount(20);
  for (const card of await cards(ann).all()) await expect(card).toBeInViewport({ ratio: 1 });

  const overflow = () =>
    ann.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(await overflow()).toBe(0);
  await ann.getByRole("button", { name: "Help" }).click();
  await expect(ann.getByRole("heading", { name: "On your turn" })).toBeVisible();
  expect(await overflow()).toBe(0);
});
