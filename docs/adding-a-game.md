# Adding a game

A game is a set of pure rules that run on the server and a React component that runs
on phones. The room handles joining, reconnecting, spectators and rematches, so a game
never deals with them. Use `packages/games/src/tic-tac-toe` as the example.

## 1. Create the files

In `packages/games/src/<your-game>/`:

| File            | Runs on | Holds                                                     |
| --------------- | ------- | --------------------------------------------------------- |
| `shared.ts`     | Both    | `meta`, `actionSchema`, and the `Action` and `View` types |
| `logic.ts`      | Server  | The rules, made with `defineGame`                         |
| `ui.tsx`        | Phones  | The component                                             |
| `logic.test.ts` | Tests   | Tests of the rules                                        |

Put word lists, answers and anything else secret in `logic.ts` or files only it imports.
The web build fails if it reaches a `logic.ts` or `server.ts`, but it cannot recognise a
secret kept in another file.

## 2. Write the rules

The comments on `GameRules` in `packages/game-kit/src/game.ts` define each function.
The ones that are easy to get wrong:

- **`view`** is the only way state leaves the server. Leave secrets out for every viewer
  who should not know them, including spectators, for whom the viewer is `null`.
- **`act`** returns `null` when a move is not allowed. Check everything here: the UI
  disabling a button proves nothing.
- **`phaseKey`** must change whenever an old move should stop counting. For turns, use
  the move number. When everyone answers at once, keep it the same for the whole round,
  or one player's answer would cancel another's.
- **`removePlayer`** must leave a game that can still finish. Do not wait for the player
  who left.

Matches are saved so that they survive a deploy. **Bump `stateVersion` whenever the shape
of the state changes**, or a match saved by the old code could break the new code.

State must be plain JSON: no classes, `Map`, `Set`, `Date` or `undefined`. Return new
state instead of changing the old one. Use `ctx.random` for randomness, never
`Math.random()`.

## 3. Write the component

It receives `GameUiProps`: the view, who you are (`null` when watching), the players,
whether the phone is online, and `act`. The room already shows who is away, the
"Play again" button and the "You're watching" note.

- Every phone must show the shared state, because there is no central screen.
- Always make clear what to do now, or who everyone is waiting for.
- Disable actions while `online` is false.
- Fit 360 px wide, and never rely on colour alone.

## 4. Register it

Add the rules to `packages/games/src/server.ts` and the component to
`packages/games/src/client.ts`. A test fails if the two lists differ.

## 5. Test it

- **Rules:** start a match with `seededRandom` and play through `match.act`. Cover every
  ending, moves out of turn, invalid actions and a player leaving.
- **Saving:** save a match part way, pass it through `JSON.parse(JSON.stringify(...))`,
  restore it and finish the game.
- **Secrets:** if the game has any, change one player's secret and check that every other
  player's view, and the spectator's, stays exactly the same.
- **Browser:** add a Playwright test that plays one full game on several phones.
