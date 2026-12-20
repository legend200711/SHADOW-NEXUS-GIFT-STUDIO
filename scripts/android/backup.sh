#!/usr/bin/env bash
# Back up the studio (works while it's running). Goes to Download/GiftStudioBackups once 'termux-setup-storage' was run.
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$DIR" && node --disable-warning=ExperimentalWarning scripts/backup.js "$@"
