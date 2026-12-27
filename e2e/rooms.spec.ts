import {
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test,
  type WebSocketRoute,
} from "@playwright/test";

/** Opens a page as a separate phone, with its own storage. */
async function phone(browser: Browser): Promise<Page> {
  return (await browser.newContext()).newPage();
}

async function join(page: Page, name: string) {
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(player(page, name)).toContainText("(you)");
}

/** Starts a room as its host and returns the code. */
async function startRoom(page: Page, name: string): Promise<string> {
  await page.goto("/");
  await page.getByRole("button", { name: "Start a room" }).click();
  await expect(page).toHaveURL(/\/[A-Z]{4}$/);
  await join(page, name);
  return page.url().slice(-4);
}

const player = (page: Page, name: string) => page.getByRole("listitem").filter({ hasText: name });

test("a friend joins by typing the code", async ({ browser }) => {
  const ann = await phone(browser);
  const bob = await phone(browser);
  const code = await startRoom(ann, "Ann");
  await expect(player(ann, "Ann")).toContainText("Host");
  await expect(ann.getByRole("img", { name: `QR code to join room ${code}` })).toBeVisible();

  await bob.goto("/");
  await bob.getByLabel("Room code").fill(code.toLowerCase());
  await bob.getByRole("button", { name: "Join room" }).click();
  await join(bob, "Bob");
  await expect(player(ann, "Bob")).toBeVisible();
  await expect(player(bob, "Ann")).toContainText("Host");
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

test("leaving frees the seat", async ({ browser }) => {
  const ann = await phone(browser);
  const bob = await phone(browser);
  const code = await startRoom(ann, "Ann");
  await bob.goto(`/${code}`);
  await join(bob, "Bob");
  await bob.getByRole("button", { name: "Leave room" }).click();
  await expect(bob.getByRole("button", { name: "Start a room" })).toBeVisible();
  await expect(player(ann, "Bob")).toBeHidden();
});

test("an unknown code leads back to the start", async ({ page }) => {
  for (const path of ["/BCDF", "/hello"]) {
    await page.goto(path);
    await expect(page.getByRole("heading")).toContainText("No room called");
  }
  await page.getByRole("link", { name: "Back to start" }).click();
  await expect(page.getByRole("button", { name: "Start a room" })).toBeVisible();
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
  await expectFits();
  await page.getByRole("button", { name: "Start a room" }).click();
  await expect(page.getByLabel("Your name")).toBeVisible();
  await expectFits();
  const longName = "W".repeat(16);
  await join(page, longName);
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
