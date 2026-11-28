#!/bin/bash
# VaaniForm launcher for macOS: double-click this file.
# It serves the app at http://localhost:8765 so the browser can remember the
# microphone permission (it cannot when index.html is opened as a file).
cd "$(dirname "$0")" || exit 1
PORT=8765
URL="http://localhost:$PORT/"
if lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then
  echo "VaaniForm is already running at $URL"
  open "$URL"
  exit 0
fi
echo "Starting VaaniForm at $URL (close this window to stop it)"
( sleep 1; open "$URL" ) &
exec python3 -m http.server "$PORT" --bind 127.0.0.1
