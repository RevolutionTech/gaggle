# Gaggle

Party games for people in the same room, played on everyone's own phone. No
download, account or shared screen.

**Status:** players can pick a game to start a room, join it by code or QR, and play
Surfwords, a cooperative word game, Skipping Stones, a strategy game for two, Around the
Word, a competitive spelling game, Plumped Together, a guessing game about odd picnic
objects, Trick Paper Scissors, a trick-taking card game, North Star, a cooperative
search for a secret word, Tie-ara, a jewelry auction, or Take a Gander, a cooperative game
about labels you cannot see, while others watch. See the [roadmap](docs/roadmap.md).

## Run it

You need Node 26 and pnpm 12.

```sh
pnpm install
pnpm dev
```

Open http://localhost:5173. To use a phone on the same Wi-Fi, open the "Network"
address that Vite prints. To act as several players on one computer, open tabs with
`?as=alice`, `?as=bob` and so on.

## Test it

```sh
pnpm check                                      # lint, types, unit tests
pnpm exec playwright install chromium webkit    # once
pnpm e2e                                        # browser tests
```

## More

- [Adding a game](docs/adding-a-game.md)
- [Architecture](docs/architecture.md)
- [Deploying](docs/deploying.md)
- [Working on the repo](AGENTS.md)
