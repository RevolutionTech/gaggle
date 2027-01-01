# AGENTS.md

Gaggle (gaggle.cc) is a web app for playing party games with people in the same
room. Everyone uses their own phone; there is no shared screen, download or
account. One Node process owns all room state.

Read `docs/roadmap.md` to see what exists and what comes next.

## Commands

- `pnpm dev`: server on 8080 and web on 5173. Open http://localhost:5173.
- `pnpm check`: lint, types and unit tests. Run before finishing any change.
- `pnpm fix`: apply lint and format fixes.
- `pnpm stats`: print the production server's daily totals.
- `pnpm check-metrics`: run the daily alert checks. Needs `FLY_METRICS_TOKEN`.
- `pnpm error-position <release> <position>...`: find the source lines of a browser error.
- `pnpm previews`: redraw each game's link preview image from its splash image and name.
- `pnpm e2e`: build, then run browser tests. Run after changing sockets, rooms or UI flow.
  Where Playwright cannot download browsers, run
  `CHROMIUM_PATH=/path/to/chromium pnpm e2e --project android`.

## Layout

- `apps/server`: HTTP and WebSocket server
- `apps/web`: React single-page app
- `packages/game-kit`: what a game is, and helpers for writing one
- `packages/games`: the games themselves
- `packages/protocol`: every message between the two, as Zod schemas
- `e2e`: Playwright tests
- `ops`: the Grafana dashboard
- `docs`: architecture, deploying, roadmap and decision records

Create a new package only when there is code to put in it.

## Rules

1. The server is authoritative. Clients send intentions, never results.
2. Never send a client something its player must not see, even if the UI hides it.
3. Validate every inbound message with a schema in `packages/protocol`. Bump
   `PROTOCOL_VERSION` when older clients would break.
4. Assume any phone can disconnect at any moment, without a close event.
5. Never log player names, text, drawings or secrets, and never send them in browser error
   reports. Room codes are fine. Log with `apps/server/src/log.ts`, which leaves out error
   messages because they can quote players. Metric labels come only from fixed lists.
6. A change to `apps/server/src/savedRoom.ts` must still read files from the last deploy,
   or bump its `version` and accept that open rooms end. `daily-totals.json` must stay readable
   for ever, because its history cannot be rebuilt: a changed shape needs a migration.
7. Production runs exactly one machine. Never add autoscaling or a second machine.

## Games

Follow `docs/adding-a-game.md`. In short:

- Rules are pure functions over plain JSON. Use `ctx.random` and `ctx.now`; never the clock
  or I/O.
- Bump a game's `stateVersion` when the shape of its state changes, or saved matches break.
- State leaves the server only through `view`, and `stream` reaches everyone. A game with secrets needs a test that
  changing one player's secret changes nobody else's view.
- Nothing the web app imports may import a game's `logic.ts`. The web build enforces it.
- Strongly prefer illustrations made by people: first from open sets such as Lucide, Tabler and
  Game-icons.net, then from The Noun Project. Credit them in the game's `credits.ts`.
  AI-generated art, including SVG you write yourself, needs explicit approval.
- Keep game-specific code out of `apps/server` and `apps/web`.

## Style

- Node runs the TypeScript source directly in development: use only erasable syntax
  (no enums or parameter properties) and include `.ts` in relative imports.
- Colours come from the logo and live in `apps/web/src/styles.css`. The page is pure white
  (`#ffffff`), never off-white; outline cards and buttons in navy instead.
- Mobile first: check at 360 px wide. Never convey meaning by colour alone.
- Text is in English and written inline; there is no translation framework.
- Ask before adding a runtime dependency.
- Record choices that are hard to reverse in `docs/decisions/`.
