import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";

export function createApp(webRoot: string): Hono {
  const app = new Hono();

  app.get("/healthz", (c) => c.text("ok"));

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
