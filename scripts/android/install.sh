#!/usr/bin/env bash
# One-time setup of Shadow Nexus Gift Studio on an Android tablet, inside Termux.
#   pkg install -y git && git clone https://github.com/legend200711/shadow-nexus-gift-studio ~/shadow-nexus-gift-studio
#   bash ~/shadow-nexus-gift-studio/scripts/android/install.sh
# Safe to run again: it updates the code and keeps your data.
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

say() { printf '\n\033[1;36m== %s\033[0m\n' "$*"; }
if ! command -v pkg >/dev/null 2>&1; then echo "This script is for Termux on Android (the 'pkg' command was not found)."; exit 1; fi

say "Updating Termux packages (this can take a few minutes)"
# A full upgrade first: installing one new package on top of old ones breaks it
# (e.g. 'CANNOT LINK EXECUTABLE ... libcrypto.so not found'). Keep existing config files, never prompt.
pkg update -y
apt-get -y -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold full-upgrade

say "Installing Node.js and git"
pkg install -y nodejs git

say "Checking Node.js"
node -e '
const [maj, min] = process.versions.node.split(".").map(Number);
if (maj < 22 || (maj === 22 && min < 13)) { console.error("Node.js " + process.versions.node + " is too old; need 22.13 or newer. Try: pkg upgrade nodejs"); process.exit(1); }
try { require("node:sqlite"); } catch { console.error("This Node.js build has no built-in SQLite (node:sqlite), which the studio needs."); process.exit(1); }
console.log("Node.js " + process.versions.node + " with built-in SQLite: OK");'

if [ -f "$DIR/data/studio.db" ]; then
  say "Backing up your data before updating"
  bash "$DIR/scripts/android/backup.sh" || echo "(backup failed; continuing)"
fi

WAS_RUNNING=0
if [ -f "$DIR/data/server.pid" ] && kill -0 "$(cat "$DIR/data/server.pid")" 2>/dev/null; then
  say "Stopping the running studio so the update can load"
  WAS_RUNNING=1
  bash "$DIR/scripts/android/stop.sh" || true
fi

say "Getting the latest studio code"
if [ -d "$DIR/.git" ]; then git -C "$DIR" pull --ff-only || echo "(could not update; continuing with the code you have)"; fi
cd "$DIR"
npm install --omit=dev --no-audit --no-fund
[ -f .env ] || cp .env.example .env
# Earlier versions defaulted to a 50% creator share; the studio now simulates 90% creator / 10% platform.
sed -i 's/^CREATOR_SHARE=0\.5$/CREATOR_SHARE=0.9/' .env

say "Adding home-screen shortcuts (for the Termux:Widget add-on)"
mkdir -p "$HOME/.shortcuts"
for s in start stop backup; do
  printf '#!/usr/bin/env bash\nbash "%s/scripts/android/%s.sh"\n' "$DIR" "$s" > "$HOME/.shortcuts/Gift Studio - ${s^}"
  chmod +x "$HOME/.shortcuts/Gift Studio - ${s^}"
done

if [ "$WAS_RUNNING" = 1 ]; then
  say "Starting the updated studio"
  bash "$DIR/scripts/android/start.sh" || true
fi

say "Done"
cat <<MSG
Start the studio:   bash $DIR/scripts/android/start.sh
Stop it:            bash $DIR/scripts/android/stop.sh
Back up your work:  bash $DIR/scripts/android/backup.sh

Your data is stored on this tablet in: $DIR/data
Tip: run 'termux-setup-storage' once so backups can go to your Download folder.
MSG
