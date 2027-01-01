/**
 * Draws each game's link preview, packages/games/src/<id>/preview.png, from its splash image
 * and name. Link previews cannot show SVG, so the PNGs are kept in the repository.
 */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { games } from "../packages/games/src/server.ts";

const GAMES = new URL("../packages/games/src/", import.meta.url);

// The strip matches the one under the splash image in apps/web/src/GameCard.tsx, scaled up.
const STYLE = `
  body { margin: 0; width: 1200px; height: 630px; font-family: ui-sans-serif, system-ui, sans-serif; }
  img { display: block; width: 100%; height: 100%; object-fit: cover; }
  div {
    position: absolute; inset: auto 0 0; box-sizing: border-box; height: 150px; padding: 0 44px;
    display: flex; align-items: center; border-top: 8px solid #18304a; background: #ffffff;
    color: #18304a; font-size: 72px; font-weight: 800; letter-spacing: -0.025em;
  }
`;

const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
);
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (const { meta } of games) {
    const splash = await readFile(new URL(`${meta.id}/splash.svg`, GAMES), "base64");
    await page.setContent(
      `<style>${STYLE}</style><img src="data:image/svg+xml;base64,${splash}"><div></div>`,
    );
    await page.locator("div").evaluate((strip, name) => {
      strip.textContent = name;
    }, meta.name);
    await page.evaluate(async () => {
      await Promise.all([...document.images].map((image) => image.decode()));
      await document.fonts.ready;
    });
    await page.screenshot({ path: fileURLToPath(new URL(`${meta.id}/preview.png`, GAMES)) });
  }
} finally {
  await browser.close();
}
