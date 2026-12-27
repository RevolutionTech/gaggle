import { ROOMS_PATH } from "@gaggle/protocol";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import type { RoomRegistry } from "./rooms.ts";

export function createApp(webRoot: string, rooms: RoomRegistry): Hono {
  const app = new Hono();

  app.get("/healthz", (c) => c.text("ok"));

  app.post(ROOMS_PATH, (c) => {
    const room = rooms.create();
    return room ? c.json({ code: room.code }, 201) : c.json({ error: "Too many rooms" }, 503);
  });

  // Vite puts a content hash in these file names, so they never change.
  app.use(
    "/assets/*",
    serveStatic({
      root: webRoot,
      onFound: (_path, c) => c.header("Cache-Control", "public, max-age=31536000, immutable"),
    }),
  );
  // A missing asset must be a 404, not the HTML page served below.
  app.all("/assets/*", (c) => c.notFound());

  const revalidate = serveStatic({
    root: webRoot,
    onFound: (_path, c) => c.header("Cache-Control", "no-cache"),
  });
  app.use("*", revalidate);

  // Every other path is a client-side route.
  app.get(
    "*",
    serveStatic({
      root: webRoot,
      path: "index.html",
      onFound: (_path, c) => c.header("Cache-Control", "no-cache"),
    }),
  );

  return app;
}
