# Gaggle

Party games for people in the same room, played on everyone's own phone. No
download, account or shared screen.

**Status:** foundation only. The app loads and holds a live connection to the
server; rooms and games come next. See the [roadmap](docs/roadmap.md).

## Run it

You need Node 26 and pnpm 12.

```sh
pnpm install
pnpm dev
```

Open http://localhost:5173. To use a phone on the same Wi-Fi, open the "Network"
address that Vite prints.

## Test it

```sh
pnpm check                                      # lint, types, unit tests
pnpm exec playwright install chromium webkit    # once
pnpm e2e                                        # browser tests
```

## More

- [Architecture](docs/architecture.md)
- [Deploying](docs/deploying.md)
- [Working on the repo](AGENTS.md)
