# 4. Anonymous metrics, collected by Fly

January 2027. Accepted.

**Decision:** the server publishes metrics on a private port, and Fly collects them. We
collect load, failures, refused requests and closed connections, and counts of rooms and
matches for each game.

We never collect names, text, drawings, seat tokens, push addresses, network addresses or
device identifiers, and never count unique or returning players. Room codes and match IDs
never appear in metrics. We use no third-party SDKs or trackers.

Browsers report errors that nothing caught, for the logs, by type and script position, with the
room code and commit. They never send the message or the page's address.

Alerts come from a daily GitHub Actions job, not Grafana Cloud. It needs no new account, and once a
day is enough.

**Why:** we need to find faults and see which games get played, without storing anything about
people, and stay on free tiers. This narrows decision 2, which ruled out all stats.

**Alternatives:** a hosted error and analytics SDK such as Sentry sends data about visitors to
another company. Grafana Cloud can alert sooner, but is another account to look after. The
`prom-client` library is a dependency for a small text format. A database is more than counts
need.

**Consequences:** the metrics' history lasts about two weeks, though the daily totals file of
decision 2 lasts longer. A restart loses up to 15 seconds of counts. We
can count matches, but not people.
