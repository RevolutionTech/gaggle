import { expect, test, type WebSocketRoute } from "@playwright/test";

test("a phone connects, and reconnects after losing its socket", async ({ page }) => {
  const sockets: WebSocketRoute[] = [];
  await page.routeWebSocket("/ws", (ws) => {
    ws.connectToServer();
    sockets.push(ws);
  });

  await page.goto("/");
  const status = page.getByRole("status");
  await expect(status).toHaveText("Connected");

  await sockets[0]?.close();
  await expect(status).toHaveText("Reconnecting…");
  await expect(status).toHaveText("Connected");
  expect(sockets).toHaveLength(2);
});

test("the page fits a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Gaggle" })).toBeInViewport();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});
