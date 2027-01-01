import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { games } from "@gaggle/games/server";
import { getRequestListener } from "@hono/node-server";
import { createApp } from "./app.ts";
import { DailyTotals } from "./dailyTotals.ts";
import { AddressLimits } from "./limits.ts";
import { serveMetrics } from "./metrics.ts";
import { loadPushKey, turnNotifier } from "./push.ts";
import { RoomStore } from "./roomStore.ts";
import { RoomRegistry } from "./rooms.ts";
import { attachSockets } from "./sockets.ts";

export interface ServerOptions {
  /** 0 picks a free port. */
  port: number;
  /** Directory holding the built web app. */
  webRoot: string;
  /** Where to save rooms. Without it, they end when the server stops. */
  dataDir?: string | undefined;
  /** Where to serve metrics, apart from the public port. 0 picks a free one. */
  metricsPort?: number | undefined;
}

export interface RunningServer {
  port: number;
  /** Null if metrics are not served. */
  metricsPort: number | null;
  close(): Promise<void>;
}

export async function startServer({
  port,
  webRoot,
  dataDir,
  metricsPort,
}: ServerOptions): Promise<RunningServer> {
  const pushKey = await loadPushKey(dataDir);
  const totals = await DailyTotals.load(dataDir);
  const rooms = new RoomRegistry(
    games,
    dataDir ? new RoomStore(join(dataDir, "rooms")) : null,
    turnNotifier(pushKey),
    totals,
  );
  await rooms.restore();
  const limits = new AddressLimits();
  const app = createApp(webRoot, rooms, limits, pushKey.publicKey);
  const http = createServer(getRequestListener(app.fetch));
  const sockets = attachSockets(http, rooms, limits);

  await new Promise<void>((resolve, reject) => {
    http.once("error", reject);
    http.listen(port, "0.0.0.0", () => {
      http.off("error", reject);
      resolve();
    });
  });

  const metrics =
    metricsPort === undefined
      ? null
      : await serveMetrics(metricsPort, () => ({
          sockets: sockets.openCount,
          rooms: rooms.openCount,
          matches: rooms.activeMatchCount,
        }));

  return {
    port: (http.address() as AddressInfo).port,
    metricsPort: metrics?.port ?? null,
    async close() {
      const closed = new Promise<void>((resolve) => http.close(() => resolve()));
      await sockets.close();
      await rooms.save();
      await totals.save();
      http.closeAllConnections();
      await closed;
      await metrics?.close();
    },
  };
}
