# Running the studio on an Android tablet

The whole studio can run **on your tablet**: the server, the database, your gifts, artwork and uploads. You open it in the tablet's browser at `http://localhost:4180`. Everything is stored on the tablet, so there's no hosting account and nothing to pay. It's reachable only from the tablet itself, so public mode and device lock aren't needed.

It runs inside **Termux**, a free app that gives Android a Linux command line.

## 1. Install Termux

Install Termux from **F-Droid** (f-droid.org, search "Termux") or from the Termux GitHub releases page (github.com/termux/termux-app/releases). The Google Play listing may lag behind. Whichever source you choose, install the add-ons below from the same source, because mixing sources doesn't work.

Optional add-on: **Termux:Widget** (same source). It gives you one-tap home-screen buttons to start, stop and back up the studio.

## 2. Set up the studio (once)

Open Termux and type these lines, pressing Enter after each:

```bash
pkg upgrade -y
pkg install -y git
git clone https://github.com/legend200711/shadow-nexus-gift-studio ~/shadow-nexus-gift-studio
bash ~/shadow-nexus-gift-studio/scripts/android/install.sh
termux-setup-storage
```

- `pkg upgrade` updates Termux first. Skipping it can break new packages with errors like `CANNOT LINK EXECUTABLE "git": library "libcrypto.so…" not found`.
- `install.sh` installs Node.js, checks that it's new enough (22.13+, with built-in SQLite), installs the studio and creates the home-screen shortcuts. It takes a few minutes. If it asks a question while updating packages, pressing Enter for the default is fine.
- `termux-setup-storage` asks Android for storage permission, so backups can go to your **Download** folder. Tap **Allow**.

## 3. Use it

```bash
bash ~/shadow-nexus-gift-studio/scripts/android/start.sh
```

This starts the studio in the background and opens it in your browser. Pick a demo account (password `nexus123`) or create your own. In Chrome, use **⋮ → Add to Home screen** (or **Install app**). The studio then opens full-screen like a native app, in landscape or portrait.

The studio is designed for the tablet's screen. Studio pages have a full sidebar in landscape and an icon rail in portrait. The **editor opens full-screen**, best in landscape: tools on the left, canvas in the middle, panels on the right, timeline at the bottom. Draw with a finger or a stylus and pinch with two fingers to zoom. Uploads use Android's file picker (Gallery, Files or Drive), and exports are saved to your **Download** folder.

| To… | Run (or tap the widget) |
|---|---|
| Start and open the studio | `bash ~/shadow-nexus-gift-studio/scripts/android/start.sh` (widget: **Gift Studio - Start**) |
| Stop it | `bash ~/shadow-nexus-gift-studio/scripts/android/stop.sh` (widget: **Gift Studio - Stop**) |
| Back up | `bash ~/shadow-nexus-gift-studio/scripts/android/backup.sh` (widget: **Gift Studio - Backup**) |
| Update to the latest version | `bash ~/shadow-nexus-gift-studio/scripts/android/install.sh` (keeps your data; your database is upgraded automatically on the next start) |

To add the widget: long-press the home screen → Widgets → **Termux:Widget**, and drop it on the screen. It lists the three Gift Studio shortcuts.

## Keeping it running

The studio runs as long as Termux keeps running in the background. `start.sh` turns on Termux's wake lock to help with this. Android can still close background apps to save battery. If that happens, nothing is lost; run **Start** again.

To make it reliable:
- **Settings → Apps → Termux → Battery → Unrestricted.** The wording varies by tablet; look for "battery optimization" or "background usage".
- Don't tap **Exit** on the Termux notification while you're using the studio, because that stops it.

## Your data and backups

- Everything is in `~/shadow-nexus-gift-studio/data` (the database plus `data/assets`, your artwork library with every original upload), inside Termux's private storage on the tablet. Backups include the artwork.
- **Uninstalling Termux, or clearing its storage in Android settings, deletes that folder.** Keep backups.
- **Backup** saves a complete copy to `Download/GiftStudioBackups/studio-backup-<date-time>/`. It's safe while the studio is running. Copy those folders to a computer or cloud drive now and then.
- **To restore**, stop the studio, then run:
  ```bash
  cd ~/shadow-nexus-gift-studio && npm run restore -- ~/storage/shared/Download/GiftStudioBackups/studio-backup-<date-time>
  ```
  Your current data isn't deleted. It's kept next to the original as `studio.db.before-restore-…`. Then start the studio again.
- **To start over** with fresh demo data: stop the studio, then run `cd ~/shadow-nexus-gift-studio && npm run reset`.

## If something goes wrong

- **The studio doesn't start:** `start.sh` prints the last lines of the log. The full log is in `~/shadow-nexus-gift-studio/data/server.log`.
- **`CANNOT LINK EXECUTABLE … library "….so" not found`:** Termux's packages are out of step. Run `pkg upgrade -y`, then repeat the step that failed.
- **"Node.js … is too old":** run `pkg upgrade`, then `install.sh` again.
- **The page doesn't load:** the studio may have been closed by Android. Tap **Start** again.
- **You want a different port:** edit `PORT` in `~/shadow-nexus-gift-studio/.env` (for example with `nano`).
