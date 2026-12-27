import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { games } from "@gaggle/games/server";
import { getRequestListener } from "@hono/node-server";
import { createApp } from "./app.ts";
import { RoomRegistry } from "./rooms.ts";
import { attachSockets } from "./sockets.ts";

export interface ServerOptions {
  /** 0 picks a free port. */
  port: number;
  /** Directory holding the built web app. */
  webRoot: string;
}

export interface RunningServer {
  port: number;
  close(): Promise<void>;
}

export async function startServer({ port, webRoot }: ServerOptions): Promise<RunningServer> {
  const rooms = new RoomRegistry(games);
  const http = createServer(getRequestListener(createApp(webRoot, rooms).fetch));
  const sockets = attachSockets(http, rooms);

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
      http.closeAllConnections();
      await closed;
    },
  };
}
