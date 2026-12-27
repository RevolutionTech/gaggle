# Roadmap

1. **Foundation** (code complete, first deploy pending): workspace, CI, docs and a
   page with a live socket. _Done when a phone connects at the live URL._
2. **Rooms:** create, join by code or QR, lobby, host controls and seat recovery.
   _Done when a locked phone returns to its seat._
3. **Game contract and Tic-Tac-Toe:** two play, others spectate, then rematch.
   _Done when a full game passes in Playwright and on real phones._
4. **Recovery and limits:** save rooms to a Fly volume, room expiry, rate limits and
   a load test at 256 MB. _Done when a deploy mid-game loses nothing._
5. **Primitives and playground:** hidden information, text, drawing, timers, voting
   and teams, exercised by a development-only game. _Done when secrecy tests pass and
   drawing feels good on an iPhone and an Android phone._

## Decided for later milestones

- Rooms hold up to about 12 players. Room links look like `gaggle.cc/BCDF`: four
  letters from 20 consonants, case-insensitive.
- The host is always a player. The role passes on after the host is away 60 seconds.
- A secret seat token in `localStorage` restores a player's seat. It is sent in the
  first socket message and never appears in a URL. The host can also restore a seat.
- Late arrivals spectate until the next game and see public information only.
- Rooms expire 30 minutes after the last player disconnects.
- Games live in this repo as pure logic plus UI. State is plain JSON, and a
  per-viewer `view()` function is the only way it reaches a client.
- The server sends full snapshots, not diffs. Live drawing strokes are not saved.
- CI must stop the web bundle importing server-only game logic, such as word lists.

## Not planned

Accounts, a database, stats, audience mode, native apps, public matchmaking, a
third-party SDK, multiple servers, or an application-level outbound data limit.
