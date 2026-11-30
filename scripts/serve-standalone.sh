#!/bin/sh
# Start the standalone build with NO env (port 3000) and a TEST MODE copy (port 3101) for e2e.
set -e
cd "$(dirname "$0")/.."
for p in $(pgrep -f "^node server.js") $(pgrep -f "^next-server"); do kill $p 2>/dev/null; done; sleep 1
rm -rf .next/standalone/public .next/standalone/.next/static && cp -r public .next/standalone/public && cp -r .next/static .next/standalone/.next/static
cd .next/standalone
(env -i PATH="$PATH" HOME="$HOME" PORT=${PLAIN_PORT:-3000} HOSTNAME=127.0.0.1 setsid nohup node server.js > /tmp/plain.log 2>&1 &)
(env -i PATH="$PATH" HOME="$HOME" PORT=${MOCK_PORT:-3101} HOSTNAME=127.0.0.1 MOCK_PROVIDERS=1 setsid nohup node server.js > /tmp/mock.log 2>&1 &)
sleep 3
