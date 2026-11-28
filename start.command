#!/bin/bash
# VaaniForm launcher for macOS: double-click this file.
# Serves the app at http://localhost:8765 (the browser remembers the microphone there).
# With Node and a .env file holding SARVAM_API_KEY, it also runs the Sarvam proxy, so
# the natural voice and Sarvam speech recognition work without pasting the key.
cd "$(dirname "$0")" || exit 1
PORT=8765
URL="http://localhost:$PORT/"
if lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Something is already running at $URL (close it first if it is an old copy)."
  open "$URL"
  exit 0
fi
( sleep 1; open "$URL" ) &
if command -v node >/dev/null 2>&1; then
  echo "Starting VaaniForm at $URL (close this window to stop it)"
  if [ -f .env ]; then
    exec node --env-file=.env server.mjs
  else
    echo "No .env file: Sarvam features stay off until you add SARVAM_API_KEY to .env"
    exec node server.mjs
  fi
fi
echo "Node is not installed: starting a plain server (no Sarvam proxy)."
exec python3 -m http.server "$PORT" --bind 127.0.0.1
