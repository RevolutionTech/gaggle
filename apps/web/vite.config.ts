import { ROOMS_PATH, SOCKET_PATH } from "@gaggle/protocol";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Lets phones on the same network open the dev server.
    host: true,
    proxy: {
      [SOCKET_PATH]: { target: "ws://localhost:8080", ws: true },
      [ROOMS_PATH]: "http://localhost:8080",
    },
  },
});
