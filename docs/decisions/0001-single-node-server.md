# 1. One Node server on Fly.io

December 2026. Accepted.

**Decision:** run one long-lived Node process on one Fly.io machine, using `ws`
directly, with room state in memory.

**Why:** rooms are small, and one owner per room makes game logic, timers and hidden
information simple. It is portable to any Docker host and fits Fly's Free plan.

**Alternatives:** Cloudflare Durable Objects suit rooms well and return errors at
their free limits instead of charging, but tie the project to one platform. Colyseus
would impose its synced-state model on every game. Render's free services sleep.

**Consequences:** deploys briefly disconnect everyone, and rooms are saved to one volume
so that they survive. Growing beyond one machine
would mean routing players by room code. Fly has no spending cap, which we accept
with a spend alert and a fixed machine count.
