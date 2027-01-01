import { readFile } from "node:fs/promises";
import type { IncomingHttpHeaders } from "node:http";
import { join } from "node:path";
import { type GameMeta, playerCount, tabTitle } from "@gaggle/game-kit";
import { releaseSchema, roomCodeSchema } from "@gaggle/protocol";
import type { HttpBindings } from "@hono/node-server";
import type { Handler } from "hono";
import { type AddressLimits, BEHIND_FLY, clientAddress } from "./limits.ts";
import type { RoomRegistry } from "./rooms.ts";

/** The part of index.html that describes the page, which apps/web marks with these comments. */
const PREVIEW_BLOCK = /<!-- link-preview\b[\s\S]*?<!-- \/link-preview -->/;

interface GamePreview {
  game: GameMeta;
  title: string;
  /** The page's address without its origin. */
  path: string;
}

/**
 * Serves the web app's page with tags that describe what the address leads to. Services that
 * show link previews run no JavaScript, so the tags must already be in the HTML.
 */
export function servePage(
  webRoot: string,
  rooms: RoomRegistry,
  limits: AddressLimits,
  release: string | undefined,
): Handler<{ Bindings: HttpBindings }> {
  let page: string | undefined;

  function previewFor(path: string, address: string): GamePreview | null {
    const gameId = /^\/games\/([^/]+)\/?$/i.exec(path)?.[1];
    if (gameId !== undefined) {
      const game = rooms.findGame(gameId)?.meta;
      return game ? { game, title: game.name, path: `/games/${game.id}` } : null;
    }

    const segment = /^\/([^/]+)\/?$/.exec(path)?.[1];
    const code = roomCodeSchema.safeParse(segment?.toUpperCase());
    // A preview tells whether a code is real, so guesses count as they do on a socket.
    if (!code.success || !limits.wrongCode.allows(address)) return null;
    const room = rooms.get(code.data);
    if (!room) {
      limits.wrongCode.take(address);
      return null;
    }
    const game = room.gameMeta;
    return { game, title: `Join a game of ${game.name}`, path: `/${room.code}` };
  }

  return async (c) => {
    // Kept once read. It is missing where the web app is not built, as in development.
    page ??= await readFile(join(webRoot, "index.html"), "utf8").then(
      (built) => withRelease(built, release),
      () => undefined,
    );
    if (page === undefined) return c.notFound();

    const { headers, socket } = c.env.incoming;
    const origin = requestOrigin(headers);
    const preview = previewFor(c.req.path, clientAddress(headers, socket.remoteAddress));
    // A function, because `$` is special in a replacement string.
    const html = page.replace(PREVIEW_BLOCK, (general) =>
      preview ? gameTags(preview, origin) : withAbsoluteImage(general, origin),
    );
    c.header("Cache-Control", "no-cache");
    return c.html(html);
  };
}

/**
 * Tells the page which commit it belongs to, for its error reports. Building the commit into
 * the scripts would rename them on every deploy, so phones would download them again.
 */
function withRelease(page: string, release: string | undefined): string {
  const commit = releaseSchema.safeParse(release);
  if (!commit.success) return page;
  return page.replace("</head>", `  <meta name="release" content="${commit.data}" />\n  </head>`);
}

function requestOrigin(headers: IncomingHttpHeaders): string {
  const secure = BEHIND_FLY && headers["x-forwarded-proto"] === "https";
  return `${secure ? "https" : "http"}://${headers.host ?? ""}`;
}

function withAbsoluteImage(tags: string, origin: string): string {
  return tags.replace(
    /(property="og:image" content=")(?=\/)/,
    (_match, start: string) => `${start}${escapeHtml(origin)}`,
  );
}

function gameTags({ game, title, path }: GamePreview, origin: string): string {
  const description = `${game.description} ${playerCount(game)}.`;
  const properties = {
    "og:site_name": "Gaggle",
    "og:type": "website",
    "og:title": title,
    "og:description": description,
    "og:url": `${origin}${path}`,
    "og:image": `${origin}/previews/${game.id}.png`,
    "og:image:width": "1200",
    "og:image:height": "630",
    "og:image:alt": `Cover art for ${game.name}`,
  };
  return [
    `<title>${escapeHtml(tabTitle(game.name))}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    ...Object.entries(properties).map(
      ([property, content]) => `<meta property="${property}" content="${escapeHtml(content)}" />`,
    ),
    `<meta name="twitter:card" content="summary_large_image" />`,
  ].join("\n    ");
}

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character] ?? character);
}
