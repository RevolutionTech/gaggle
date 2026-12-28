import { fileURLToPath } from "node:url";
import { startServer } from "./server.ts";

// Resolves to apps/web/dist from both src/main.ts and dist/main.mjs.
const webRoot = fileURLToPath(new URL("../../web/dist", import.meta.url));

const server = await startServer({
  port: Number(process.env.PORT ?? 8080),
  webRoot,
  dataDir: process.env.DATA_DIR,
});
console.log(`Gaggle server listening on port ${server.port}`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    console.log(`${signal} received, shutting down`);
    await server.close();
    process.exit(0);
  });
}
