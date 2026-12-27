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
sockets that miss a 30-second heartbeat.

**Reconnecting** uses increasing, randomised delays of up to 10 seconds. On
shutdown the server closes sockets with code 1012, so clients reconnect promptly.

**The server rejects** messages that fail validation, messages over 64 KiB,
sockets that send no `hello` within 10 seconds, and sockets opened by other sites.

## Builds

- `apps/web` builds to static files. Hashed assets are cached forever; the HTML
  is always revalidated, so a reload picks up a new version.
- `apps/server` bundles to one file, so the production image has no `node_modules`.
