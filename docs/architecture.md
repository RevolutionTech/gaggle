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

Creating a room means choosing its game, which never changes. To play something else, people
create another room.

`POST /api/rooms` creates an empty room and returns its code. The home page and each game's
landing page send it. Only the page for a room, `/:code`, opens a socket.

1. After `welcome`, the client sends `enter` with the room code and its seat token.
2. The server replies `noRoom`, or `room` with the full view for that client. It
   sends every client a fresh view after every change.
3. A client without a seat sends `join` with a name. The first player to join is host.
   Whoever created the room joins without being asked if their phone remembers a name.

**Seats.** Each device makes a random token, keeps it in `localStorage` and never
shows it. Whoever holds the token holds the seat, so entering again after a dropped
connection is all it takes to return. Two tabs with one token share a seat.

**Names.** No two players in a room share a name. A player can change theirs with `rename`,
even during a match, and the phone remembers it for the next room.

**Lost tokens.** A QR scanner's built-in browser may not share storage with the
player's usual one. Such a player asks for their seat with `claim`. If the host
approves, the seat moves to the new token and the old device loses it.

**Host.** Only the host can approve claims, remove players or hand over the role. A
removed player can join again. If the host leaves, or is away for 60 seconds, the
connected player who joined earliest takes over.

**Lifetime.** A room is deleted 30 minutes after its last connection closes. The server
holds at most 2,000 rooms.

`room.ts` holds the rules for one room and knows nothing about sockets. `rooms.ts`
finds and expires rooms. `sockets.ts` connects them to the network.

## Games

If there are more people than the game allows, the host picks who plays. Everyone
else with a seat watches. People who have not joined the room see nothing of the game.

- `packages/game-kit` defines what a game is. `defineGame` turns a game's rules into a
  `Game`, and starting one gives a `Match`, which is all the room deals with.
- `packages/games` holds the games, with separate lists for the server and the web app.

Each game has a landing page at `/games/:gameId`, for links from elsewhere: the app itself
does not link to it. How to play has no page of its own, and opens over the landing page, the
lobby or the game. The page at `/credits` lists each game's designer, if its `meta` names one,
and whoever made the art, from its `credits.ts`.

**A move** arrives as `act` with the match ID and the phase it was made in. The match
drops it if either is out of date, so double taps and late messages are harmless.

**Players who disconnect** keep their place and see the current state on return. Those
who leave or are removed drop out for good, and the game decides what that means.

**When a game ends**, the result stays until the host starts another or closes it. A new
game cannot start while one is in progress.

See [Adding a game](adding-a-game.md).

## Timers and streams

**Timers.** A game keeps its deadline in its state and the room sets one timer for it.
Phones receive the time left rather than a clock time, because their clocks differ. After
a restart, nothing times out for 15 seconds, so that people can reconnect first.

**Streams.** Live pen strokes go around the game state: the room checks each one with the
game's schema and passes it on without sending new views. It keeps up to 128 KB for the
current phase, to catch up anyone who arrives or reloads. Streams are never saved. After a
restart, the artist's phone sends its whole drawing again.

## Link previews

Services that show a preview of a link run no JavaScript, so the server writes the tags into
`index.html`. It replaces the block marked `link-preview` with tags for the game on
`/games/:gameId` and on the page of a room that exists. Other pages keep the general tags.
The images are each game's `preview.png`, served at `/previews/<id>.png`.

A room's preview names its game and nothing else about the room. It also tells whether a code
is real, so a wrong code counts against the same limit as on a socket. An address that has
run out gets the general tags for every room.

## Turn notifications

Players can turn on notifications in the settings, on any page. A locked phone suspends the page, so these
use Web Push: the server asks the browser maker's push service to wake `sw.js`, which shows
the notification.

- **Who gets one:** a player whom the game has started waiting for, unless one of their
  pages is on screen. Pages report this with `visible`. A phone that vanishes without
  reporting it counts as looking until its socket is dropped.
- **Only one at a time:** after one is sent, no more follow until one of the player's pages
  reports that it is on screen. Reconnecting is not enough, and a failed send does not count.
- **Turning them on shows a sample.** Chrome on Android hides notifications whose words look
  like spam until the player taps "Always allow", and offers no way to ask for that. The
  sample has the same words as a real one, so any warning comes up at once. Chrome can also
  withdraw a site's permission after repeated warnings.
- **No content is sent**, so push services learn only that something happened. The page
  saves the room's address on the phone for the notification to open.
- **The address of a phone** is a secret, saved with its room and deleted with it. The
  server only calls the push services that browsers use, never any other address.
- **The server's key** is made on first start and kept in `DATA_DIR`. If it is lost, phones
  sign up again when they next open a room.
- **iPhones and iPads** allow this only for sites added to the Home Screen, which is what the
  web app manifest is for. That copy has its own storage, so it joins as a new device.

A new kind of push service must be added to `pushEndpointSchema`.

## Surviving a restart

Each room is saved as one JSON file under `DATA_DIR`, within a second of a change and
again on shutdown. A deploy therefore loses nothing, and a crash loses at most the last
second. In production the directory is a Fly volume. Without `DATA_DIR`, rooms live only
in memory.

On start the server loads every file before it accepts connections. Everyone starts out
away and returns to their seat by entering as usual. The host has a full minute to do so
before the role passes on.

- **A game whose `stateVersion` changed** cannot continue, so its room returns to the lobby.
- **A file that cannot be read** is deleted, and the other rooms load normally.
- **Files hold seat tokens and game secrets.** Only the server's user can read them, they
  are deleted with their room, and volume snapshots are off so that no copies remain.
- **Requests from other devices for a seat** are not saved. The player asks again.

## Limits

People at a party usually share one internet address, so joining a real room is never
limited by address. These are:

| What                         | Limit                                            |
| ---------------------------- | ------------------------------------------------ |
| New rooms per address        | 20 at once, then one every 30 seconds            |
| Wrong codes per address      | 30 at once, then one every 2 seconds             |
| Open connections per address | 200                                              |
| Messages per connection      | 100 at once, then 20 a second                    |
| Open pages per room          | 40, though players with a seat can always return |
| Browser errors per address   | 30 at once, then one every 10 seconds            |

Wrong codes sent on sockets and in page requests count together. An address that runs out
cannot enter any room until it slows down. For IPv6, a whole /64 network counts as one
address. The address comes from Fly's `Fly-Client-IP` header, which is trusted only when
running on Fly.

A bug that throws while handling a message is logged and affects only that message. If a game's
rules throw while the room prepares everyone's views, when time runs out or after a restart, that
match ends and its room returns to the lobby. Other rooms carry on.

## Logs

The server writes one line of JSON per event, which `fly logs` shows. `log.ts` adds the commit
that was deployed. Errors also have their type, code and stack, and the room, game and match
where there is one. Their messages are left out, because they can quote what a player typed.

An error that nothing catches is logged as `crash` and stops the server, which Fly restarts.

### Browser errors

A production build reports errors that nothing catches in the page, including those from drawing
it, to `POST /api/client-errors`. The server logs each one as `browser-error`.

- **Sent:** the error's type, up to 10 positions in our own scripts, the room code if the page
  is a room's, and the commit of the page.
- **Never sent or logged:** the error's message, the page's address, names, or anything a player
  typed. The request carries no `Referer`, and nothing else about it is logged.
- **Skipped:** errors from elsewhere, such as browser extensions. A rejected promise with no
  stack or no error cannot be placed, so it is sent without positions.
- **Limits:** each page load sends at most 5 reports, and each error once. The server accepts
  only JSON, which other sites cannot make a browser send to us.
- **The commit** is not built into the scripts, because that would rename them on every deploy.
  The server adds it to the page in a `release` meta tag.

To find the source lines, see [Deploying](deploying.md#browser-errors).

## Metrics

The server counts load, failures, refused requests, and rooms and matches for each game.
`metrics.ts` serves these in Prometheus's text format at `/metrics` on port 9091. That port is
not in Fly's `http_service`, so it is private. Fly reads it every 15 seconds and keeps the
values for about 15 days. A daily job checks them and sends [alerts](deploying.md#alerts).

Metrics never contain names, text, drawings, seat tokens, push addresses, network addresses,
room codes or match IDs. Every label comes from a fixed list, such as the game IDs. A new value
therefore creates no new series.

Counters start again at zero when the server does. To add one, declare it with its fixed values
in `metrics.ts`, render it there, and call `increment` where the event happens.

## Daily totals

Fly drops metrics after about 15 days, so `dailyTotals.ts` also keeps totals for ever in
`DATA_DIR/daily-totals.json`. For each day and game it counts rooms created, matches started,
finished and abandoned, the players who started them, and the length of finished matches. It
counts matches, not people, and holds nothing about one player, room or match. Without
`DATA_DIR`, nothing is written.

- **Days are UTC.** Each event counts on the day it happens, so one match can start on one day
  and finish on the next.
- **Abandoned** means that a match started but the game's rules never ended it. The host ended
  it early, the rules threw, its room expired, or a restart could not continue it.
- **Saving** happens every minute and on shutdown. A crash loses at most a minute of counts. A
  normal restart loses none.
- **A damaged file** does not stop the server. It is renamed to `daily-totals.damaged-<ms>.json`
  and counting starts again from nothing. If it cannot be renamed, it is left alone and the
  new counts are not saved.

To read the totals, see [Deploying](deploying.md#daily-totals).

## Capacity

Measured in December 2026 with `apps/server/src/loadTest.ts`, in the production container
with 256 MB: 80 rooms of 12 people, each room making a move about every second.

| CPU            | Move reaches all 12 phones        | Memory |
| -------------- | --------------------------------- | ------ |
| One full core  | 95% within 1 ms                   | 52 MB  |
| 1/16 of a core | 95% within 195 ms, slowest 799 ms | 61 MB  |

With one person in each room drawing live for the other 11:

| CPU            | Rooms | Pen strokes reach all 11 phones | Memory |
| -------------- | ----- | ------------------------------- | ------ |
| One full core  | 80    | 95% within 5 ms                 | 61 MB  |
| 1/16 of a core | 10    | 95% within 17 ms                | 35 MB  |
| 1/16 of a core | 30    | 95% within 298 ms               | 39 MB  |

These exclude internet delay. Fly's proxy is set to allow 1,000 connections, which is
therefore the limit that is reached first.

## Builds

- `apps/web` builds to static files. Hashed assets are cached forever; the HTML
  is always revalidated, so a reload picks up a new version.
- The web build writes source maps, then moves them to `apps/web/sourcemaps`, so the server
  never serves them. CI keeps those of each push to `main` for 90 days.
- `apps/server` bundles to one file, so the production image has no `node_modules`.
