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

export default defineConfig({
  plugins: [keepGameLogicOnServer, react(), tailwindcss()],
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
