import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { games } from "@gaggle/games/server";
import { getRequestListener } from "@hono/node-server";
import { createApp } from "./app.ts";
import { AddressLimits } from "./limits.ts";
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
}

export interface RunningServer {
  port: number;
  close(): Promise<void>;
}

export async function startServer({
  port,
  webRoot,
  dataDir,
}: ServerOptions): Promise<RunningServer> {
  const pushKey = await loadPushKey(dataDir);
  const rooms = new RoomRegistry(
    games,
    dataDir ? new RoomStore(join(dataDir, "rooms")) : null,
    turnNotifier(pushKey),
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

  return {
    port: (http.address() as AddressInfo).port,
    async close() {
      const closed = new Promise<void>((resolve) => http.close(() => resolve()));
      await sockets.close();
      await rooms.save();
      http.closeAllConnections();
      await closed;
    },
  };
}
