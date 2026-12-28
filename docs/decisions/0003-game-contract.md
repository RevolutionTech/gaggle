# 3. Games are pure rules behind one interface

December 2026. Accepted.

**Decision:** each game is a set of pure functions over plain JSON state, wrapped by
`defineGame`. The room sees only a `Match`, which takes actions and gives out a view per
player. Every change sends each client its whole view.

**Why:** rules can be tested without a server, one `view` function is the single place
where secrets can leak, and rooms need no knowledge of any game. Plain state is what will
let a match survive a restart. Whole views avoid the bugs that come with sending changes,
and are small at 12 players.

**Consequences:** a phone shows a move only after the server confirms it. Very frequent
updates, such as live drawing, use a separate `stream` that everyone can see. Changing `GameRules` means
changing every game, which is acceptable while they all live in this repo.
