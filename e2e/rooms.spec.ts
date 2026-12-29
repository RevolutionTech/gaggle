import { type BrowserContext, expect, test, type WebSocketRoute } from "@playwright/test";
import { join, phone, player, startRoom } from "./helpers.ts";

test("a friend joins by typing the code", async ({ browser }) => {
  const ann = await phone(browser);
  const bob = await phone(browser);
  const code = await startRoom(ann, "Ann");
  await expect(player(ann, "Ann")).toContainText("Host");
  await expect(ann.getByRole("img", { name: `QR code to join room ${code}` })).toBeVisible();

  await bob.goto("/");
  await bob.getByLabel("Room code").fill(code.toLowerCase());
  await bob.getByRole("button", { name: "Join" }).click();
  await join(bob, "Bob");
  await expect(player(ann, "Bob")).toBeVisible();
  await expect(player(bob, "Ann")).toContainText("Host");
});

test("a player with a name goes straight into a room they create", async ({ browser }) => {
  const ann = await phone(browser);
  const bob = await phone(browser);
  const first = await startRoom(ann, "Ann");
  await ann.getByRole("button", { name: "Leave room" }).click();
  await ann.getByRole("button", { name: "Surfwords" }).click();
  await expect(player(ann, "Ann")).toContainText("Host");
  await expect(ann).not.toHaveURL(new RegExp(first));

  // Joining someone else's room still asks, with the name filled in.
  const code = await startRoom(bob, "Bob");
  await ann.goto(`/${code}`);
  await expect(ann.getByRole("heading", { name: `Join room ${code}` })).toBeVisible();
  await expect(ann.getByLabel("Your name")).toHaveValue("Ann");
});

test("a phone that drops off returns to its seat", async ({ browser }) => {
  const ann = await phone(browser);
  const code = await startRoom(ann, "Ann");

  const context: BrowserContext = await browser.newContext();
  const bob = await context.newPage();
  let socket: WebSocketRoute | undefined;
  await bob.routeWebSocket("/ws", (ws) => {
    ws.connectToServer();
    socket = ws;
  });
  await bob.goto(`/${code}`);
  await join(bob, "Bob");

  await socket?.close();
  await expect(bob.getByRole("status")).toHaveText("Reconnecting…");
  await expect(bob.getByRole("status")).toBeHidden();
  await expect(player(bob, "Bob")).toContainText("(you)");

  await bob.close();
  await expect(player(ann, "Bob")).toContainText("Away");
  const reopened = await context.newPage();
  await reopened.goto(`/${code}`);
  await expect(player(reopened, "Bob")).toContainText("(you)");
  await expect(player(ann, "Bob")).not.toContainText("Away");
});

test("the host lets a player back in from another browser", async ({ browser }) => {
  const ann = await phone(browser);
  const bob = await phone(browser);
  const code = await startRoom(ann, "Ann");
  await bob.goto(`/${code}`);
  await join(bob, "Bob");
  await bob.close();

  const otherBrowser = await phone(browser);
  await otherBrowser.goto(`/${code}`);
  await otherBrowser.getByText("Already in this room?").click();
  await otherBrowser.getByRole("button", { name: "I'm Bob" }).click();
  await expect(otherBrowser.getByText("Ask the host to let you back in")).toBeVisible();

  await ann.getByRole("button", { name: "Let them in" }).click();
  await expect(player(otherBrowser, "Bob")).toContainText("(you)");
  await expect(ann.getByRole("listitem")).toHaveCount(2);
});

test("the host hands over the role and is removed", async ({ browser }) => {
  const ann = await phone(browser);
  const bob = await phone(browser);
  const code = await startRoom(ann, "Ann");
  await bob.goto(`/${code}`);
  await join(bob, "Bob");

  await ann.getByRole("button", { name: "Manage Bob" }).click();
  await ann.getByRole("button", { name: "Make host" }).click();
  await expect(player(bob, "Bob")).toContainText("Host");
  await bob.getByRole("button", { name: "Manage Ann" }).click();
  await bob.getByRole("button", { name: "Remove" }).click();
  await expect(ann.getByRole("alert")).toHaveText("The host removed you from the room.");
  await expect(bob.getByRole("listitem")).toHaveCount(1);
});

test("a player changes their name in the settings", async ({ browser }) => {
  const ann = await phone(browser);
  const bob = await phone(browser);
  const code = await startRoom(ann, "Ann");
  await bob.goto(`/${code}`);
  await join(bob, "Bob");

  await bob.getByRole("button", { name: "Settings" }).click();
  const settings = bob.getByRole("dialog", { name: "Settings" });
  const save = settings.getByRole("button", { name: "Save name" });
  await expect(save).toBeDisabled();
  await settings.getByLabel("Your name").fill("ann");
  await save.click();
  await expect(settings.getByRole("alert")).toContainText("already has that name");
  await settings.getByLabel("Your name").fill("Rob");
  await save.click();
  await expect(settings.getByRole("status")).toHaveText("Saved");
  await expect(settings.getByRole("alert")).toBeHidden();
  await settings.getByRole("button", { name: "Close" }).click();
  await expect(player(bob, "Rob")).toContainText("(you)");
  await expect(player(ann, "Rob")).toBeVisible();

  // The next room uses the new name.
  await bob.getByRole("button", { name: "Leave room" }).click();
  await bob.getByRole("button", { name: "Surfwords" }).click();
  await expect(player(bob, "Rob")).toContainText("Host");
});

test("the settings are on every page, and a name set outside a room is used in the next", async ({
  browser,
}) => {
  const ann = await phone(browser);
  const code = await startRoom(ann, "Ann");
  const bob = await phone(browser);
  const settings = bob.getByRole("button", { name: "Settings" });
  for (const path of ["/help/surfwords", "/help/nothing", "/BCDF", `/${code}`, "/"]) {
    await bob.goto(path);
    await expect(settings).toBeVisible();
  }
  await settings.click();
  await bob.getByLabel("Your name").fill("Bob");
  await bob.getByRole("button", { name: "Save name" }).click();
  await expect(bob.getByRole("status")).toHaveText("Saved");

  // On the page for joining, the form follows the setting.
  await bob.goto(`/${code}`);
  await expect(bob.getByLabel("Your name")).toHaveValue("Bob");
  await settings.click();
  const dialog = bob.getByRole("dialog", { name: "Settings" });
  await dialog.getByLabel("Your name").fill("Rob");
  await dialog.getByRole("button", { name: "Save name" }).click();
  await dialog.getByRole("button", { name: "Close" }).click();
  await bob.getByRole("button", { name: "Join", exact: true }).click();
  await expect(player(bob, "Rob")).toContainText("(you)");

  await ann.getByRole("button", { name: "Start Skipping Stones" }).click();
  await settings.click();
  await expect(dialog.getByLabel("Your name")).toHaveValue("Rob");
});

test("the share button copies the link where there is no share sheet", async ({ browser }) => {
  const ann = await phone(browser);
  await ann.addInitScript(() => {
    Reflect.deleteProperty(Navigator.prototype, "share");
    const writeText = async (text: string) => void Object.assign(window, { copied: text });
    Object.defineProperty(navigator, "clipboard", { value: { writeText } });
  });
  await startRoom(ann, "Ann");
  await ann.getByRole("button", { name: "Copy link" }).click();
  await expect(ann.getByRole("status")).toHaveText("Link copied");
  expect(await ann.evaluate(() => Reflect.get(window, "copied"))).toBe(ann.url());
});

test("leaving frees the seat", async ({ browser }) => {
  const ann = await phone(browser);
  const bob = await phone(browser);
  const code = await startRoom(ann, "Ann");
  await bob.goto(`/${code}`);
  await join(bob, "Bob");
  await bob.getByRole("button", { name: "Leave room" }).click();
  await expect(bob.getByRole("button", { name: "Skipping Stones" })).toBeVisible();
  await expect(player(ann, "Bob")).toBeHidden();
});

test("the home page lists games alphabetically with their genres", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: /players/ })).toHaveText([
    /^Around the Word.*Spelling.*Puzzle$/,
    /^North Star.*Cooperative.*Word Guessing$/,
    /^Plumped Together.*Party.*Deduction$/,
    /^Skipping Stones.*Abstract.*Puzzle$/,
    /^Surfwords.*Party.*Cooperative.*Word Association$/,
    /^Take a Gander.*Cooperative.*Word Guessing$/,
    /^Tie-ara.*Bidding.*Set Collection$/,
    /^Trick Paper Scissors.*Trick-taking$/,
  ]);
});

test("an unknown code leads back to the start", async ({ page }) => {
  for (const path of ["/BCDF", "/hello"]) {
    await page.goto(path);
    await expect(page.getByRole("heading")).toContainText("No room called");
  }
  await page.getByRole("link", { name: "Back to start" }).click();
  await expect(page.getByRole("button", { name: "Skipping Stones" })).toBeVisible();
});

test("every screen fits a narrow phone", async ({ browser, page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const expectFits = async () => {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  };
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Gaggle" })).toBeVisible();
  const logo = page.getByRole("img", { name: /geese/ });
  await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(656);
  await expectFits();
  await page.getByRole("button", { name: "Skipping Stones" }).click();
  await expect(page.getByLabel("Your name")).toBeVisible();
  await expectFits();
  const longName = "W".repeat(16);
  await join(page, longName, "Create");
  await expectFits();

  // A second player, so that the long name is listed for a visitor to claim.
  const bob = await phone(browser);
  await bob.goto(page.url());
  await join(bob, "Bob");
  await page.getByRole("button", { name: "Manage Bob" }).click();
  await page.getByRole("button", { name: "Make host" }).click();
  await expect(player(bob, "Bob")).toContainText("Host");

  const visitor = await phone(browser);
  await visitor.setViewportSize({ width: 360, height: 640 });
  await visitor.goto(page.url());
  await visitor.getByText("Already in this room?").click();
  const claim = visitor.getByRole("button", { name: `I'm ${longName}` });
  expect(await claim.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
});
