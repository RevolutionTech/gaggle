import { expect } from "@playwright/test";
import { phone, startRoom, test } from "./helpers.ts";

test("reports an error that nothing caught, without saying what or who", async ({ browser }) => {
  const ann = await phone(browser);
  const code = await startRoom(ann, "Zebedee");

  // A game that this page does not know breaks it while it draws the room.
  await ann.routeWebSocket("/ws", (ws) => {
    const server = ws.connectToServer();
    server.onMessage((message) =>
      ws.send(String(message).replaceAll('"skipping-stones"', '"no-such-game"')),
    );
  });
  const sent = ann.waitForRequest("**/api/client-errors");
  await ann.reload();
  const request = await sent;

  const body = request.postData() ?? "";
  expect(JSON.parse(body)).toEqual({
    type: "Error",
    room: code,
    positions: expect.arrayContaining([expect.stringMatching(/^\/assets\/[\w.-]+\.js:\d+:\d+$/)]),
  });
  for (const secret of ["Zebedee", "no-such-game", "localhost", "http"]) {
    expect(body).not.toContain(secret);
  }
  expect(await request.allHeaders()).not.toHaveProperty("referer");
  expect((await request.response())?.status()).toBe(204);
});

test("does not serve source maps", async ({ page, request }) => {
  await page.goto("/");
  const script = await page.locator("script[type=module]").getAttribute("src");
  expect((await request.get(script ?? "")).status()).toBe(200);
  expect((await request.get(`${script}.map`)).status()).toBe(404);
});
