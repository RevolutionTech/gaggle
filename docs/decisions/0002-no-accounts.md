# 2. No accounts or database

December 2026. Accepted.

**Decision:** players enter a nickname and nothing else. Nothing about players or
games is kept after a room expires.

**Why:** joining must take seconds, and storing nothing avoids privacy obligations.

**Turn notifications** are the one thing shared with others: if a player turns them on,
their browser maker's push service learns when we send one, but not what it is about. The
phone's address is deleted with the room.

**Consequences:** no stats, history or identity across devices. Adding them later
means adding a database and a retention policy.
