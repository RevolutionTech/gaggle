import { expect } from "@playwright/test";
import { test } from "./helpers.ts";

test("the home page leads to the credits, which fit a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/");
  await page.getByRole("link", { name: "Credits" }).click();
  await expect(page.getByRole("heading", { name: "Credits" })).toBeVisible();

  const northStar = page.getByRole("region", { name: "North Star" });
  await expect(northStar).toContainText("Game design by Lucas Connors");
  await expect(northStar).toContainText("Star by Delapouite, from Game-icons.net (CC BY 3.0)");
  // It has no art to credit, but still has a designer.
  const surfwords = page.getByRole("region", { name: "Surfwords" });
  await expect(surfwords).toContainText("Game design by Lucas Connors");
  await expect(page.getByRole("region", { name: "Playground" })).toBeHidden();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);

  const licenses = await page.request.get("/licenses.txt");
  expect(await licenses.text()).toContain("Lucide");
  await page.getByRole("link", { name: "Gaggle home" }).click();
  await expect(page.getByRole("heading", { name: "Gaggle" })).toBeVisible();
});
