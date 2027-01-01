# Adding a game

A game is a set of pure rules that run on the server and a React component that runs
on phones. The room handles joining, reconnecting, spectators and rematches, so a game
never deals with them. Use `packages/games/src/skipping-stones` as the example of a
turn-based game, and `packages/games/src/playground` for secrets, drawing, timers and voting.

## 1. Create the files

In `packages/games/src/<your-game>/`:

| File            | Runs on | Holds                                                     |
| --------------- | ------- | --------------------------------------------------------- |
| `shared.ts`     | Both    | `meta`, `actionSchema`, and the `Action` and `View` types |
| `logic.ts`      | Server  | The rules, made with `defineGame`                         |
| `ui.tsx`        | Phones  | The component                                             |
| `help.tsx`      | Phones  | How to play. Leave it out if everyone knows the game      |
| `splash.svg`    | Phones  | The picture on the game's button and in the lobby         |
| `preview.png`   | Others  | The picture in link previews, drawn by `pnpm previews`    |
| `credits.ts`    | Phones  | Who made the art. Leave it out if nobody needs credit     |
| `logic.test.ts` | Tests   | Tests of the rules                                        |

Put word lists, answers and anything else secret in `logic.ts` or files only it imports.
The web build fails if it reaches a `logic.ts`, `words.ts` or `server.ts`, but it cannot recognise a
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
- **`awaiting`** lists the players the game cannot go on without. They get a notification if
  they turned them on and are not looking at the game. Everyone listed is told at most once
  per `phaseKey`, and not again until they have looked. Leave out moves that anyone may make.
- **`removePlayer`** must leave a game that can still finish. Do not wait for the player
  who left.

Matches are saved so that they survive a deploy. **Bump `stateVersion` whenever the shape
of the state changes**, or a match saved by the old code could break the new code.

State must be plain JSON: no classes, `Map`, `Set`, `Date` or `undefined`. Return new
state instead of changing the old one. Use `ctx.random` for randomness, never
`Math.random()`, and `ctx.now` for the time.

To try a game on real phones before it is ready for everyone, set `visible: false` in its
`meta`. The game is then listed only on gaggle.cc/everything, not on the home page.

### Timers

Store a deadline in the state, such as `ctx.now + 60_000`, and add `timer` to the rules.
`expire` must move the deadline later or clear it. It must also cope with missing answers,
because a phone may be locked or gone.

The server waits 1.5 seconds past the deadline. In the component, use `useTimeUp` to hand
in what is on screen during that time, and show `<Countdown>` whenever `endsAt` is set.

### Text, votes and teams

`playerTextSchema(maxLength)` cleans up typed text and rejects blanks. Store answers as
`Answers<T>`, keyed by player, then use `waitingFor`, `countVotes` and `splitTeams`.

### Drawing

`<DrawingPad>` makes drawings and `<DrawingView>` shows them. A finished drawing is a
normal action checked with `drawingSchema`. While it is being made, choose one:

- **Others watch it live:** add `stream` to the rules with `drawingChunkSchema`, and use
  `useLiveDrawing` for the artist and `useStreamedDrawing` for everyone else.
- **It stays private:** keep it in `useState` and update it with `applyChunk`. Never stream
  a secret: streams go to everyone in the room.

## 3. Write the component

It receives `GameUiProps`: the view, who you are (`null` when watching), the players,
whether the phone is online, when time runs out, the live `stream`, and `act`. The room already shows who is away, the
"Play again" button and the "You're watching" note.

- Every phone must show the shared state, because there is no central screen.
- Always make clear what to do now, or who everyone is waiting for.
- Disable actions while `online` is false.
- Fit 360 px wide, and never rely on colour alone.
- Draw highlights inside an element with `<HighlightFrame>` from `@gaggle/game-kit/ui`, not around
  it with a ring or box shadow, because Safari can leave traces of those behind.

## 4. Explain how to play

Write a component in `help.tsx` from `<HelpIntro>`, `<HelpSection>` and `<HelpExample>`, all
in `@gaggle/game-kit/ui`. Once it is registered, the app gives the game buttons that open it
on its landing page, `/games/<id>`, in the lobby and during play. Help has no page of its own:
it opens over the page underneath, so nobody loses their place.

Import numbers such as round counts from `shared.ts` instead of repeating them. Phones
receive this file, so keep secrets out of it. A game that everyone knows can leave help out.

## 5. Find the art

**Strongly prefer illustrations made by people.** This covers icons, pieces, cards and the
splash image. Look in this order:

1. **Free, open sets**, such as [Lucide](https://lucide.dev),
   [Tabler](https://tabler.io/icons), [Phosphor](https://phosphoricons.com),
   [Hugeicons](https://hugeicons.com), [Game-icons.net](https://game-icons.net),
   [Twemoji](https://github.com/jdecked/twemoji) and
   [Noto Emoji](https://github.com/googlefonts/noto-emoji). They need no account and have no
   download limit. [Iconify](https://icon-sets.iconify.design) searches most of them at once.
2. **[The Noun Project](https://thenounproject.com)**, only when no open set has something that
   fits. Its files must be downloaded by hand, a few a day.

**AI-generated art needs explicit approval first.** That includes SVG paths that an AI agent
writes itself. An agent that cannot find something suitable must say what it looked for and
ask, not draw it. Plain shapes such as circles, lines and rounded boxes are fine.

- **Check the licence** of each piece. It must allow changes and commercial use, as CC BY,
  MIT, ISC and Apache 2.0 do. Avoid NonCommercial (NC), NoDerivatives (ND) and ShareAlike (SA).
- **Credit it.** List it in the game's `credits.ts`, and pass that to `defineClientGame`. The
  pages at `/credits` and `/games/<id>` then show it, below the game design credit from
  `designer` in `meta`, which is optional. Add a new licence to `packages/game-kit/src/credits.ts`,
  and its text to `apps/web/public/licenses.txt` if it must be included in copies.
- **Download Noun Project icons by hand**, from an account. Its terms ban automated
  collection, so an agent should suggest icons with links and ask for the files. Its previews
  are not for use in the app.
- **Make it match:** recolour it with our palette and thick navy outlines. Check that it is
  clear at its smallest size, and that pieces can be told apart without colour.

## 6. Make the splash image

The rules for art above apply here too.

Make it twice as wide as it is tall, such as 800 × 400. SVG is best, and WebP works too
once `packages/games/src/assets.d.ts` declares it. Match the logo: flat colours, thick
navy outlines, and geese where they fit. Give it a coloured background so that it stands
out from the white page. The game's name covers the bottom quarter, so keep that part
simple.

Link previews cannot show SVG. Run `pnpm previews` after you make or change the splash image
or the game's name, and commit the `preview.png` that it draws. The web build fails without
one.

## 7. Register it

Add the rules to `packages/games/src/server.ts`, and the splash image, component, help and
credits to `packages/games/src/client.ts`. A test fails if the two lists differ.

## 8. Test it

- **Rules:** start a match with `testEnv` from `@gaggle/game-kit/testing` and play through `match.act`. Cover every
  ending, moves out of turn, invalid actions and a player leaving.
- **Saving:** save a match part way, pass it through `JSON.parse(JSON.stringify(...))`,
  restore it and finish the game.
- **Secrets:** if the game has any, change one player's secret and check that every other
  player's view, and the spectator's, stays exactly the same.
- **Browser:** add a Playwright test that plays one full game on several phones.
