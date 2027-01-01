import { mkdir, readdir, readFile, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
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

const SOURCE_MAPS = fileURLToPath(new URL("./sourcemaps/", import.meta.url));

/** The server serves everything in the output folder, so no map may stay there. */
const moveSourceMapsAway: Plugin = {
  name: "move-source-maps-away",
  apply: "build",
  async writeBundle({ dir }) {
    if (!dir) return;
    await rm(SOURCE_MAPS, { recursive: true, force: true });
    for (const file of await readdir(dir, { recursive: true })) {
      if (!file.endsWith(".map")) continue;
      const moved = join(SOURCE_MAPS, file);
      await mkdir(dirname(moved), { recursive: true });
      await rename(join(dir, file), moved);
    }
  },
};

export default defineConfig({
  build: {
    // Writes maps without pointing the scripts at them, which leaves the scripts unchanged.
    sourcemap: "hidden",
  },
  plugins: [moveSourceMapsAway, keepGameLogicOnServer, emitPreviewImages, react(), tailwindcss()],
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
