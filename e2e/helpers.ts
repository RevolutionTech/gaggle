import { type Browser, expect, type Page } from "@playwright/test";

/** Opens a page as a separate phone, with its own storage. */
export async function phone(browser: Browser, baseURL?: string): Promise<Page> {
  // Each gets its own address, or the tests together would hit the limit on new rooms.
  const byte = () => Math.floor(Math.random() * 256);
  const extraHTTPHeaders = { "fly-client-ip": `10.${byte()}.${byte()}.${byte()}` };
  const context = await browser.newContext({
    extraHTTPHeaders,
    ...(baseURL ? { baseURL } : {}),
  });
  return context.newPage();
}

export async function join(page: Page, name: string) {
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(player(page, name)).toContainText("(you)");
}

/** Starts a room as its host and returns the code. */
export async function startRoom(page: Page, name: string, game = "Tic-Tac-Toe"): Promise<string> {
  await page.goto("/");
  await page.getByRole("button", { name: game }).click();
  await expect(page).toHaveURL(/\/[A-Z]{4}$/);
  await join(page, name);
  return page.url().slice(-4);
}

export const player = (page: Page, name: string) =>
  page.getByRole("listitem").filter({ hasText: name });
