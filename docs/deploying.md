# Deploying

Gaggle runs on Fly.io as one always-on 256 MB machine. CI deploys each push to
`main` once the setup below is done.

## First-time setup

Install [flyctl](https://fly.io/docs/flyctl/install/), then:

1. Sign in with `fly auth login`. Turn on two-factor authentication.
2. Create the app with `fly apps create gaggle`. If the name is taken, choose
   another and change `app` in `fly.toml`.
3. Check that `primary_region` in `fly.toml` is near your players.
4. Run `fly deploy --ha=false`. Without that flag, Fly may create two machines.
5. Run `fly machine list` and confirm there is exactly one.
6. Open the app's `.fly.dev` address on a phone. Start a room and join it from another phone.

**Domain:** run `fly certs add gaggle.cc` and create the DNS records it shows. Use
the shared IPv4 address; a dedicated one costs extra.

**Spend alert:** in the Fly dashboard's billing settings, set an alert at $5.

**Automatic deploys:** run `fly tokens create deploy`, which makes a token limited
to this app. In the GitHub repository's Actions settings, save it as the secret
`FLY_API_TOKEN` and add the variable `DEPLOY_ENABLED` with the value `true`.

## Cost

Fly's Free plan includes $5 of usage a month. Going over moves the account to a
paid plan and bills the whole month. **Fly has no spending cap**, and alerts only
send email. Machine cost is fixed while there is one machine, so outbound data is
the part that can grow. Prices were last checked in December 2026.

To stop all machine and traffic costs, run `fly scale count 0`. Run
`fly scale count 1` to start again.
