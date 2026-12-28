import { ROOMS_PATH } from "@gaggle/protocol";
import type { HttpBindings } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { type AddressLimits, clientAddress } from "./limits.ts";
import type { RoomRegistry } from "./rooms.ts";

export function createApp(
  webRoot: string,
  rooms: RoomRegistry,
  limits: AddressLimits,
): Hono<{ Bindings: HttpBindings }> {
  const app = new Hono<{ Bindings: HttpBindings }>();

  app.get("/healthz", (c) => c.text("ok"));

  app.post(ROOMS_PATH, (c) => {
    const { headers, socket } = c.env.incoming;
    if (!limits.createRoom.take(clientAddress(headers, socket.remoteAddress))) {
      return c.json({ error: "Too many rooms from this address" }, 429);
    }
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
