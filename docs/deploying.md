# Deploying

Gaggle runs on Fly.io as one always-on 256 MB machine. CI deploys each push to
`main` that passes its checks.

## First-time setup

Install [flyctl](https://fly.io/docs/flyctl/install/), then:

1. Sign in with `fly auth login`. Turn on two-factor authentication.
2. Create the app with `fly apps create gaggle`. If the name is taken, choose
   another and change `app` in `fly.toml`.
3. Check that `primary_region` in `fly.toml` is near your players.
4. Create the volume with
   `fly volumes create gaggle_data --size 1 --region sjc --scheduled-snapshots=false`. CI
   does this by itself if there is none.
5. Run `fly deploy --ha=false`. Without that flag, Fly may create two machines.
6. Run `fly machine list` and confirm there is exactly one.
7. Open the app's `.fly.dev` address on a phone. Pick a game to start a room, then join it from another phone.

**Domain:** in the repo folder,

1. Run `fly ips list`. Use the shared IPv4 address; a dedicated one costs extra. If
   there is no IPv6 address, run `fly ips allocate-v6`.
2. Run `fly certs add gaggle.cc`. It shows the DNS records Fly expects.
3. At the DNS provider, add an `A` record for `gaggle.cc` with the IPv4 address and an
   `AAAA` record with the IPv6 one, plus any other record step 2 showed. Remove other
   `A` or `AAAA` records for `gaggle.cc`, such as a parking page. On Cloudflare, set
   the records to "DNS only".
4. Run `fly certs check gaggle.cc` until the certificate is issued.

**Spend alert:** in the Fly dashboard's billing settings, set an alert at $5.

**Automatic deploys:** create a deploy token, which is limited to this app, with
`fly tokens create deploy` or on the app's Tokens page in the Fly dashboard. Save it
as the secret `FLY_API_TOKEN` in the GitHub repository's Actions settings. Each deploy
also scales the app back to one machine.

## Metrics

Fly collects the server's metrics and shows them in Grafana at https://fly-metrics.net.

- **Dashboard:** in Grafana, import `ops/grafana-dashboard.json` and choose the Prometheus data
  source.
- **Check after a deploy:** open Explore and query `gaggle_rooms_open`. A result means that Fly
  is collecting.

Fly currently charges nothing extra for this. It says that this can change, with notice. Checked
January 2027 at https://docs.fly.io/monitoring/metrics. Fly's hosted Grafana has no alerting, so
a GitHub job sends [alerts](#alerts).

## Alerts

The "Daily alerts" GitHub Actions job runs at 05:07 UTC, which is 9pm Pacific in winter and
10pm in summer. It asks Fly's Prometheus about the last 26 hours, and fails if it finds a
problem.

| Check                                           | Problem when      |
| ----------------------------------------------- | ----------------- |
| Saves of rooms or daily totals that failed      | more than 0       |
| Failed messages, requests and games             | more than 5       |
| Browser errors                                  | more than 10      |
| Memory that stayed high for 10 minutes          | more than 200 MiB |
| Most open connections (Fly's soft limit is 800) | more than 700     |
| Restarts, including deploys                     | more than 15      |
| Reports from the server in the last 15 minutes  | none              |

A day with no players is not a problem, because the server still reports zeros. A check with no
data is a problem, because the server or Fly has stopped reporting.

The job's log is public, so it shows a value only for a check with a problem.

To set it up, give GitHub a token:

    fly tokens create readonly --org personal --name "GitHub daily alerts" --expiry 8760h | gh secret set FLY_METRICS_TOKEN

Then run the job once:

    gh workflow run daily-alerts.yml

- **Token:** it can read the whole Fly organisation, and lasts a year. When it expires, the job
  fails and sends an email. That is the reminder to make a new one.
- **Email:** GitHub emails the person who last changed the schedule, if their notification
  settings email them about failed Actions runs (Settings → Notifications → Actions).
- **Pauses:** GitHub turns scheduled jobs off in a public repository after 60 days with no
  activity. Turn the job on again on its page in the Actions tab.
- **Outages:** a daily check is not an outage alert. UptimeRobot watches `/healthz`.

## Daily totals

The server keeps totals for each day and game on its volume. There is no public page or login
for them. With flyctl signed in, run in the repo folder:

- `pnpm stats` to print them.
- `pnpm stats --save <file>` to print them and keep a copy. It never replaces an existing file.

Volume snapshots are off, so losing the volume loses the whole history. Save a copy now and
then.

## Browser errors

Errors in players' browsers appear in `fly logs` as `browser-error`. Each has positions in the
built scripts, such as `/assets/index-abc123.js:1:2345`. With `gh` signed in, turn them into
source lines with the line's `pageRelease`:

    pnpm error-position <pageRelease> <position>...

This downloads the source maps that CI kept for that commit. The repository is public, so anyone
signed in to GitHub can download them too. They show nothing that the repository does not.

## Cost

Fly's Free plan includes $5 of usage a month. Going over moves the account to a
paid plan and bills the whole month. **Fly has no spending cap**, and alerts only
send email. Machine cost is fixed while there is one machine, so outbound data is
the part that can grow. The volume for saved rooms
costs $0.15 a month. Prices were last checked in December 2026.

To stop all machine and traffic costs, run `fly scale count 0`. Run
`fly scale count 1` to start again.
