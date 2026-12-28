# Roadmap

1. **Foundation** (deployed): workspace, CI, docs and a page with a live
   socket. _Done when a phone connects at the live URL._
2. **Rooms** (done): create, join by code or QR, lobby, host controls and seat recovery.
   _Done when a locked phone returns to its seat._
3. **Game contract and Tic-Tac-Toe** (live, needs testing on real phones):
   two play, others spectate, then rematch.
   _Done when a full game passes in Playwright and on real phones._
4. **Recovery and limits** (code complete): save rooms to a Fly volume, rate limits and a
   load test at 256 MB. Matches are saved with a state version per game.
   _Done when a deploy mid-game loses nothing._
5. **Primitives and playground:** hidden information, text, drawing, timers, voting,
   teams and keeping the screen awake, exercised by a development-only game.
   _Done when secrecy tests pass and drawing feels good on an iPhone and an Android phone._

## Decided for later milestones

- Live drawing strokes are sent separately from game state and are not saved. A finished
  drawing is a normal action.

## Not planned

Accounts, a database, stats, audience mode, native apps, public matchmaking, a
third-party SDK, multiple servers, or an application-level outbound data limit.
