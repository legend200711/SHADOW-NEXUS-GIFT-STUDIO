#!/usr/bin/env bash
# Start the studio in the background (if it isn't running) and open it in the browser.
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$DIR"
mkdir -p data
PORT="$(node -e 'import("./server/src/config.js").then(m => console.log(m.loadConfig().port))')"
URL="http://localhost:$PORT"
healthy() { node -e "fetch('http://127.0.0.1:$PORT/api/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"; }

if healthy; then
  echo "Gift Studio is already running at $URL"
else
  command -v termux-wake-lock >/dev/null 2>&1 && termux-wake-lock || true   # keep Android from pausing it
  nohup node --disable-warning=ExperimentalWarning server/index.js >> data/server.log 2>&1 &
  echo $! > data/server.pid
  printf 'Starting Gift Studio'
  for _ in $(seq 1 40); do
    if healthy; then echo " — running at $URL"; break; fi
    if ! kill -0 "$(cat data/server.pid)" 2>/dev/null; then echo; echo "It stopped unexpectedly. Last lines of data/server.log:"; tail -n 15 data/server.log; exit 1; fi
    printf '.'; sleep 0.5
  done
  healthy || { echo; echo "Still not responding. Check data/server.log"; exit 1; }
fi
if command -v termux-open-url >/dev/null 2>&1; then termux-open-url "$URL"; else echo "Open $URL in your browser."; fi
