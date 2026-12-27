import { expect, test } from "vitest";
import { clientGames } from "./client.ts";
import { games } from "./server.ts";

test("the server and the web app list the same games, each with its own id", () => {
  const ids = games.map((game) => game.meta.id).sort();
  expect(clientGames.map((game) => game.meta.id).sort()).toEqual(ids);
  expect(new Set(ids).size).toBe(ids.length);
});
