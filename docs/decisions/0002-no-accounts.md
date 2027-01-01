# 2. No accounts or database

December 2026. Accepted.

**Decision:** players enter a nickname and nothing else. Nothing about individual
players, rooms or matches is kept after a room expires. Anonymous totals for each day and
game are kept indefinitely in one file.

_Amended January 2027, to add the totals._

**Why:** joining must take seconds, and storing nothing avoids privacy obligations.

**Turn notifications** are the one thing shared with others: if a player turns them on,
their browser maker's push service learns when we send one, but not what it is about. The
phone's address is deleted with the room.

**Consequences:** no history or identity across devices, so there is no count of unique
or returning players. There is still no database. Adding history or identity later means
adding a database and a retention policy.
