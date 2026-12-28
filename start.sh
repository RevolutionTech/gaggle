#!/bin/sh
# Container entry point. Fly mounts the volume owned by root, so hand it to the
# unprivileged user before switching to that user for good.
set -e
mkdir -p "$DATA_DIR"
chown node:node "$DATA_DIR"
exec setpriv --reuid=node --regid=node --init-groups --no-new-privs \
  node --enable-source-maps apps/server/dist/main.mjs
