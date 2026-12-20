#!/usr/bin/env bash
# Stop the studio started by start.sh. Your data is kept.
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PIDFILE="$DIR/data/server.pid"
if [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
  kill -TERM "$(cat "$PIDFILE")"
  for _ in $(seq 1 20); do kill -0 "$(cat "$PIDFILE")" 2>/dev/null || break; sleep 0.25; done
  rm -f "$PIDFILE"
  echo "Gift Studio stopped. Your data is saved."
else
  rm -f "$PIDFILE"
  echo "Gift Studio is not running."
fi
command -v termux-wake-unlock >/dev/null 2>&1 && termux-wake-unlock || true
