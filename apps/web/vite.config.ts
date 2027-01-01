import { readdir, readFile } from "node:fs/promises";
import { PUSH_KEY_PATH, ROOMS_PATH, SOCKET_PATH } from "@gaggle/protocol";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** Game logic can hold answers and word lists, so it must never reach a browser. */
const keepGameLogicOnServer: Plugin = {
  name: "keep-game-logic-on-server",
  enforce: "pre",
  load(id) {
    if (/\/packages\/games\/src\/(server|.+\/logic|.+\/words)\.ts$/.test(id.split("?")[0] ?? "")) {
      this.error(`${id} is server only, but the web app imports it`);
    }
  },
};

const GAMES = new URL("../../packages/games/src/", import.meta.url);

/** Link previews name these images, so unlike other assets they keep a fixed address. */
const emitPreviewImages: Plugin = {
  name: "emit-preview-images",
  apply: "build",
  async buildStart() {
    // Each folder is a game, named by its id.
    for (const entry of await readdir(GAMES, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      this.emitFile({
        type: "asset",
        fileName: `previews/${entry.name}.png`,
        source: await readFile(new URL(`${entry.name}/preview.png`, GAMES)),
      });
    }
  },
};

export default defineConfig({
  plugins: [keepGameLogicOnServer, emitPreviewImages, react(), tailwindcss()],
  server: {
    // Lets phones on the same network open the dev server.
    host: true,
    proxy: {
      [SOCKET_PATH]: { target: "ws://localhost:8080", ws: true },
      [ROOMS_PATH]: "http://localhost:8080",
      [PUSH_KEY_PATH]: "http://localhost:8080",
    },
  },
});
