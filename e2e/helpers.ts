import { type Browser, expect, type Page } from "@playwright/test";

/** Opens a page as a separate phone, with its own storage. */
export async function phone(browser: Browser): Promise<Page> {
  return (await browser.newContext()).newPage();
}

export async function join(page: Page, name: string) {
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(player(page, name)).toContainText("(you)");
}

/** Starts a room as its host and returns the code. */
export async function startRoom(page: Page, name: string): Promise<string> {
  await page.goto("/");
  await page.getByRole("button", { name: "Start a room" }).click();
  await expect(page).toHaveURL(/\/[A-Z]{4}$/);
  await join(page, name);
  return page.url().slice(-4);
}

export const player = (page: Page, name: string) =>
  page.getByRole("listitem").filter({ hasText: name });
