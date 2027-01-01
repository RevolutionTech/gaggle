import {
  CLIENT_ERRORS_PATH,
  clientErrorSchema,
  createRoomRequestSchema,
  PUSH_KEY_PATH,
  ROOMS_PATH,
} from "@gaggle/protocol";
import type { HttpBindings } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { type AddressLimits, clientAddress } from "./limits.ts";
import { servePage } from "./linkPreview.ts";
import { release as deployedRelease, logError } from "./log.ts";
import { roomsRejected } from "./metrics.ts";
import type { RoomRegistry } from "./rooms.ts";

export function createApp(
  webRoot: string,
  rooms: RoomRegistry,
  limits: AddressLimits,
  pushKey: string,
  release = deployedRelease,
): Hono<{ Bindings: HttpBindings }> {
  const app = new Hono<{ Bindings: HttpBindings }>();

  // Hono's own handler would log the message.
  app.onError((error, c) => {
    if (error instanceof HTTPException) return error.getResponse();
    logError("request-failed", error, { method: c.req.method });
    return c.text("Internal Server Error", 500);
  });

  app.get("/healthz", (c) => c.text("ok"));

  app.get(PUSH_KEY_PATH, (c) => {
    c.header("Cache-Control", "no-store");
    return c.json({ publicKey: pushKey });
  });

  app.post(ROOMS_PATH, bodyLimit({ maxSize: 1024 }), async (c) => {
    const { headers, socket } = c.env.incoming;
    if (!limits.createRoom.take(clientAddress(headers, socket.remoteAddress))) {
      roomsRejected.increment("address-limit");
      return c.json({ error: "Too many rooms from this address" }, 429);
    }
    const request = createRoomRequestSchema.safeParse(await c.req.json().catch(() => null));
    const game = request.success ? rooms.findGame(request.data.gameId) : null;
    if (!game) return c.json({ error: "Unknown game" }, 400);
    const room = rooms.create(game);
    if (room) return c.json({ code: room.code }, 201);
    roomsRejected.increment("server-full");
    return c.json({ error: "Too many rooms" }, 503);
  });

  app.post(
    CLIENT_ERRORS_PATH,
    async (c, next) => {
      const { headers, socket } = c.env.incoming;
      if (!limits.browserError.take(clientAddress(headers, socket.remoteAddress))) {
        return c.body(null, 429);
      }
      // Another site can make its visitors' browsers post plain text here without asking.
      // For JSON the browser asks first, and we never allow it.
      const type = c.req.header("content-type")?.split(";")[0]?.trim().toLowerCase();
      if (type !== "application/json") return c.body(null, 415);
      return next();
    },
    bodyLimit({ maxSize: 4 * 1024 }),
    async (c) => {
      const report = clientErrorSchema.safeParse(await c.req.json().catch(() => null));
      if (!report.success) return c.body(null, 400);
      const { type, release: pageRelease, room, positions } = report.data;
      logError("browser-error", undefined, { error: type, pageRelease, room, positions });
      return c.body(null, 204);
    },
  );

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

  const page = servePage(webRoot, rooms, limits, release);
  // Ahead of the static files, which would otherwise send the page as it was built.
  app.get("/", page);
  app.get("/index.html", page);

  const revalidate = serveStatic({
    root: webRoot,
    onFound: (_path, c) => c.header("Cache-Control", "no-cache"),
  });
  app.use("*", revalidate);

  // Every other path is a client-side route.
  app.get("*", page);

  return app;
}
