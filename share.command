#!/bin/bash
# VaaniForm: a link that phones can open (double-click this file on the Mac).
# Starts VaaniForm and a free Cloudflare quick tunnel, then prints an https:// link.
# Your Sarvam key stays on this Mac. Anyone with the link uses your Sarvam credits
# until you close this window, so share it only with the people testing the app.
cd "$(dirname "$0")" || exit 1

pause() { read -r -p "Press Enter to close." _; }

if ! command -v node >/dev/null 2>&1; then
  echo "Node is needed. Install it from https://nodejs.org and try again."; pause; exit 1
fi
if [ ! -f .env ]; then
  echo "No .env file. Add a line SARVAM_API_KEY=your-key to a file named .env in this folder."; pause; exit 1
fi
if ! command -v cloudflared >/dev/null 2>&1; then
  echo "The phone link needs Cloudflare's free 'cloudflared' tool."
  if command -v brew >/dev/null 2>&1; then
    read -r -p "Install it now with Homebrew? (y/n) " answer
    [ "$answer" = "y" ] && brew install cloudflared
  fi
  if ! command -v cloudflared >/dev/null 2>&1; then
    echo "Install it with:  brew install cloudflared   then double-click share.command again."; pause; exit 1
  fi
fi

# A free port, away from start.command's 8765.
PORT=8790
while lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; do PORT=$((PORT + 1)); done

VAANIFORM_TUNNEL=1 PORT=$PORT node --env-file=.env server.mjs &
SERVER=$!
trap 'kill $SERVER 2>/dev/null' EXIT
sleep 1

echo ""
echo "Starting the phone link (this takes a few seconds)…"
shown=""
cloudflared tunnel --no-autoupdate --url "http://localhost:$PORT" 2>&1 | while IFS= read -r line; do
  url=$(printf '%s' "$line" | grep -oE 'https://[-a-z0-9]+\.trycloudflare\.com' | head -1)
  if [ -n "$url" ] && [ -z "$shown" ]; then
    shown=1
    echo ""
    echo "=================================================================="
    echo "  Open this on a phone:   $url"
    echo "=================================================================="
    echo "  Warning: anyone with this link uses your Sarvam credits."
    echo "  Close this window to stop the link."
    echo ""
  fi
done
