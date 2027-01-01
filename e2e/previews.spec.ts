import { expect } from "@playwright/test";
import { join, phone, test } from "./helpers.ts";

for (const id of [
  "surfwords",
  "skipping-stones",
  "around-the-word",
  "plumped-together",
  "trick-paper-scissors",
  "north-star",
  "tie-ara",
  "take-a-gander",
]) {
  test(`a link to ${id} previews with an image of the right size`, async ({ request }) => {
    const html = await (await request.get(`/games/${id}`)).text();
    const address = /property="og:image" content="([^"]+)"/.exec(html)?.[1] ?? "";
    expect(address).toMatch(new RegExp(`^http://localhost:\\d+/previews/${id}\\.png$`));

    const image = await request.get(address);
    expect(image.headers()["content-type"]).toBe("image/png");
    // A PNG starts with its signature, then its width and height.
    const bytes = await image.body();
    expect(bytes.subarray(1, 4).toString()).toBe("PNG");
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1200, 630]);
  });
}

test("previews use https behind the proxy that says so", async ({ request }) => {
  const headers = { "x-forwarded-proto": "https" };
  const html = await (await request.get("/", { headers })).text();
  expect(html).toMatch(/property="og:image" content="https:\/\/localhost:\d+\/apple-touch-icon/);
});

test("the tab is named after the game on its landing page and in its room", async ({ browser }) => {
  const ann = await phone(browser);
  const home = ann.getByRole("link", { name: "Gaggle home" });

  await ann.goto("/games/north-star");
  await expect(ann).toHaveTitle("Gaggle: North Star");
  await home.click();
  await expect(ann).toHaveTitle("Gaggle");
  await ann.goBack();
  await expect(ann).toHaveTitle("Gaggle: North Star");

  // Reached from the home page, so the title cannot be the one the server sent.
  await ann.goto("/");
  await ann.getByRole("button", { name: "Skipping Stones" }).click();
  await expect(ann.getByRole("heading", { name: "Create room" })).toBeVisible();
  await expect(ann).toHaveTitle("Gaggle: Skipping Stones");
  await join(ann, "Ann", "Create");
  await expect(ann).toHaveTitle("Gaggle: Skipping Stones");

  const bob = await phone(browser);
  await bob.goto(ann.url());
  await join(bob, "Bob");
  await ann.getByRole("button", { name: "Start Skipping Stones" }).click();
  await expect(ann.getByRole("button", { name: /^Room / })).toBeVisible();
  await expect(ann).toHaveTitle("Gaggle: Skipping Stones");

  await home.click();
  await expect(ann).toHaveTitle("Gaggle");
  await ann.goBack();
  await expect(ann).toHaveTitle("Gaggle: Skipping Stones");
});

test("the tab is not named after a game where there is none", async ({ page }) => {
  for (const path of ["/credits", "/games/tic-tac-toe", "/BCDF"]) {
    await page.goto(path);
    await expect(page.getByRole("heading").first()).toBeVisible();
    await expect(page).toHaveTitle("Gaggle");
  }
});
