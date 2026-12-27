# Architecture

This describes what is built today. Planned work is in the [roadmap](roadmap.md).

One Node process serves the web app over HTTP and holds a WebSocket at `/ws` for
each open page. There is no database.

## Connection

1. The client opens a socket and sends `hello` with its protocol version.
2. The server replies `welcome`, or `reload` if the page is out of date. A page
   that is still outdated after reloading asks the player to reopen the tab.
3. The client sends a `ping` every 20 seconds and expects a `pong` within 5.

**Both sides check for dead connections.** Phones suspend pages and change
networks without closing sockets. The client replaces a socket that stops
answering, and checks at once when the page becomes visible. The server drops
sockets that miss a heartbeat, which takes up to 30 seconds to notice.

**Reconnecting** uses increasing, randomised delays of up to 10 seconds. On
shutdown the server closes sockets with code 1012, so clients reconnect promptly.

**The server rejects** messages that fail validation, messages over 64 KiB,
sockets that send no `hello` within 10 seconds, and sockets opened by other sites.

## Rooms

`POST /api/rooms` creates an empty room and returns its code. The page for a room,
`/:code`, then opens a socket. The home page has none.

1. After `welcome`, the client sends `enter` with the room code and its seat token.
2. The server replies `noRoom`, or `room` with the full view for that client. It
   sends every client a fresh view after every change.
3. A client without a seat sends `join` with a name. The first player to join is host.

**Seats.** Each device makes a random token, keeps it in `localStorage` and never
shows it. Whoever holds the token holds the seat, so entering again after a dropped
connection is all it takes to return. Two tabs with one token share a seat.

**Lost tokens.** A QR scanner's built-in browser may not share storage with the
player's usual one. Such a player asks for their seat with `claim`. If the host
approves, the seat moves to the new token and the old device loses it.

**Host.** Only the host can approve claims, remove players or hand over the role. A
removed player can join again. If the host leaves, or is away for 60 seconds, the
connected player who joined earliest takes over.

**Lifetime.** Rooms exist only in memory, so a restart ends them until milestone 4.
A room is deleted 30 minutes after its last connection closes. The server holds at
most 2,000 rooms.

`room.ts` holds the rules for one room and knows nothing about sockets. `rooms.ts`
finds and expires rooms. `sockets.ts` connects them to the network.

## Games

The host picks a game and, if there are more people than it allows, who plays. Everyone
else with a seat watches. People who have not joined the room see nothing of the game.

- `packages/game-kit` defines what a game is. `defineGame` turns a game's rules into a
  `Game`, and starting one gives a `Match`, which is all the room deals with.
- `packages/games` holds the games, with separate lists for the server and the web app.

**A move** arrives as `act` with the match ID and the phase it was made in. The match
drops it if either is out of date, so double taps and late messages are harmless.

**Players who disconnect** keep their place and see the current state on return. Those
who leave or are removed drop out for good, and the game decides what that means.

**When a game ends**, the result stays until the host starts another or closes it. A new
game cannot start while one is in progress.

See [Adding a game](adding-a-game.md).

## Builds

- `apps/web` builds to static files. Hashed assets are cached forever; the HTML
  is always revalidated, so a reload picks up a new version.
- `apps/server` bundles to one file, so the production image has no `node_modules`.
