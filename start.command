#!/bin/bash
# VaaniForm launcher for macOS: double-click this file.
# Serves the app at http://localhost:8765 (the browser remembers the microphone there).
# With Node and a .env file holding SARVAM_API_KEY, it also runs the Sarvam proxy, so
# the natural voice and Sarvam speech recognition work without pasting the key.
cd "$(dirname "$0")" || exit 1
PORT=8765
busy() { lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1; }
ours() { curl -s -m 2 "http://localhost:$1/sarvam/status" 2>/dev/null | grep -q '"ready":true'; }
# Already running with Sarvam: just open it.
if busy $PORT && ours $PORT; then
  echo "VaaniForm is already running at http://localhost:$PORT/"
  open "http://localhost:$PORT/"
  exit 0
fi
# Something else holds the port (for example an old plain server): use the next free one.
while busy $PORT; do
  echo "Port $PORT is busy with something else; trying $((PORT + 1))."
  PORT=$((PORT + 1))
done
URL="http://localhost:$PORT/"
( sleep 1; open "$URL" ) &
if command -v node >/dev/null 2>&1; then
  echo "Starting VaaniForm at $URL (close this window to stop it)"
  if [ -f .env ]; then
    PORT=$PORT exec node --env-file=.env server.mjs
  else
    echo "No .env file: Sarvam features stay off until you add SARVAM_API_KEY to .env"
    PORT=$PORT exec node server.mjs
  fi
fi
echo "Node is not installed: starting a plain server (no Sarvam proxy)."
exec python3 -m http.server "$PORT" --bind 127.0.0.1
