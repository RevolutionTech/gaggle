import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;
// Set this where a browser is already installed and Playwright cannot download its own.
const chromiumPath = process.env.CHROMIUM_PATH;

export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: `http://localhost:${PORT}`, trace: "on-first-retry" },
  projects: [
    {
      name: "android",
      use: {
        ...devices["Pixel 7"],
        ...(chromiumPath ? { launchOptions: { executablePath: chromiumPath } } : {}),
      },
    },
    { name: "iphone", use: { ...devices["iPhone 15"] } },
  ],
  webServer: {
    command: "pnpm start",
    // FLY_APP_NAME makes the server trust the client addresses that the tests make up.
    env: { PORT: String(PORT), FLY_APP_NAME: "e2e" },
    url: `http://localhost:${PORT}/healthz`,
    reuseExistingServer: false,
  },
});
