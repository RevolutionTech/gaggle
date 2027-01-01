import { fileURLToPath } from "node:url";
import { exitOnCrash, logInfo } from "./log.ts";
import { startServer } from "./server.ts";

exitOnCrash();

// Resolves to apps/web/dist from both src/main.ts and dist/main.mjs.
const webRoot = fileURLToPath(new URL("../../web/dist", import.meta.url));

const server = await startServer({
  port: Number(process.env.PORT ?? 8080),
  webRoot,
  dataDir: process.env.DATA_DIR,
  metricsPort: process.env.METRICS_PORT ? Number(process.env.METRICS_PORT) : undefined,
});
logInfo("server-started", { port: server.port });

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    logInfo("server-stopping", { signal });
    await server.close();
    process.exit(0);
  });
}
