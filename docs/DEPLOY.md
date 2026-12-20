# Hosting the full studio online

The studio is a single Node.js process with a SQLite database file and an uploads folder. Any host that runs Node 22 **and gives you a persistent disk** will work. The disk is what keeps your gifts, edits, accounts and uploads; without one, every restart or redeploy wipes them.

When hosted, always run in **public mode** (`STUDIO_PUBLIC=true`, already set in `render.yaml` and the `Dockerfile`):

| In public mode | Why |
|---|---|
| One-click demo sign-in is off, and the demo account list isn't served | Otherwise anyone could sign in as the admin |
| The shared demo password (`nexus123`) is disabled on every account | It is published in this repo |
| You get an owner admin account from `OWNER_USERNAME` / `OWNER_PASSWORD` (min 12 characters) | The server refuses to start without them |
| Open registration is closed (turn it on with `ALLOW_REGISTRATION=true`) | Only people you invite can sign in |
| New passwords must be at least 10 characters | |
| Failed sign-ins are rate-limited (10 per 15 min per IP and per username) | Slows down password guessing |
| HTTPS-only headers (HSTS), no framing, no referrer | |

The demo content (13 demo members, posts and gift history) is still seeded, so the studio isn't empty. Those accounts just can't be signed into until you give one a password.

## Device lock: only your tablet

With `DEVICE_LOCK=true` (on by default in `render.yaml`), the studio opens **only on approved devices**, and by default only one device can be approved (`DEVICE_LIMIT=1`).

- **Every other browser** gets a bare "Private studio" page, even with the right password. It can't load the sign-in screen, the app, gift artwork, uploads or any part of the API. Only `/api/health` answers, with `{"ok":true}` for the host's health check.
- **To approve your tablet:** open the studio address on the tablet. You'll see **Approve this device**. Enter the owner username and password, and optionally a name such as "My iPad". The server stores a random key in that browser as a secure, HttpOnly cookie, which is renewed automatically while you use it. Then sign in as usual.
- **Once the limit is reached,** the approval form disappears for everyone else. Nobody can approve another device, even with your owner password, until you remove one.
- **To manage devices:** Administration → **Devices** lists approved devices (name, browser, when approved, last active) and lets you remove one. A removed device loses access immediately.

Things to know:
- **Approval belongs to one browser on the device.** Use the same browser every time. On an iPad, a **Home Screen** web app keeps its own cookies, separate from Safari, so approve from whichever one you'll actually use.
- **Clearing the browser's website data** (or "Clear History and Website Data" in Safari) removes the approval. If that happens:
  1. on Render, set `DEVICE_RESET=true` and redeploy
  2. approve the tablet again
  3. set `DEVICE_RESET` back to `false`
- **Lost or stolen tablet:** use the same `DEVICE_RESET` steps, and change your owner password (Settings → Account) once you're back in.
- To approve a second device later, for example a backup laptop, raise `DEVICE_LIMIT` on the host.
- The approval is a browser cookie, not a hardware check. It keeps everyone else out as long as nobody copies that cookie off your unlocked tablet, so keep a passcode on the tablet.

## Option A: Render (recommended, uses `render.yaml`)

1. Sign in at **render.com** with your GitHub account.
2. Choose **New → Blueprint** and select the `shadow-nexus-gift-studio` repository. Render reads `render.yaml` and sets up:
   - a web service on the **Starter** instance type (paid, because persistent disks aren't available on free instances; check Render's pricing page for the current price)
   - a 1 GB disk mounted at `/var/data` for the database and uploads
   - public mode, the health check (`/api/health`) and auto-deploy on every push to `main`
3. Render then asks you for:
   - **OWNER_USERNAME**: your admin username (3–24 letters, numbers or `_`)
   - **OWNER_PASSWORD**: a long, unique password (12+ characters). It's stored as a secret on Render and never in the repo.
4. Click **Apply**. The first deploy takes a few minutes. Your studio will be at `https://<service-name>.onrender.com`.
5. **Open that address on your tablet first** and approve it with your owner username and password (see Device lock). From then on, no other device can open the studio.
6. Sign in with your owner account. Then go to **Settings** to set your profile, and to **Administration → Users** to create accounts and set passwords.

Pushing to `main` redeploys automatically, and your data stays on the disk. Because the service has a disk, Render stops the old instance before starting the new one, so expect a short outage on each deploy.

## Option B: any Docker host (Fly.io, Railway, a VPS…)

The `Dockerfile` builds the full studio with public mode on. It listens on port `8080` and stores data in `/data`:

```bash
docker build -t gift-studio .
docker run -d -p 8080:8080 -v gift-studio-data:/data \
  -e OWNER_USERNAME=your_name -e OWNER_PASSWORD='a-long-unique-password' gift-studio
```

On a managed host, attach a **volume at `/data`**, set `OWNER_USERNAME` and `OWNER_PASSWORD` as secrets, and put the service behind HTTPS (most hosts do this automatically). Run a **single instance**: the database is a local file, and live gift delivery runs in memory.

## Running it day to day

| Task | How |
|---|---|
| Invite someone | Administration → Users → **Create account** (choose a role), then share the password with them privately |
| Use a demo member for testing | Administration → Users → **Set password** on that account |
| Change your own password | Settings → Account |
| Forgot the owner password | Set a new `OWNER_PASSWORD` and `OWNER_RESET_PASSWORD=true` on the host and redeploy, sign in, then set `OWNER_RESET_PASSWORD` back to `false` |
| Let anyone sign up | `ALLOW_REGISTRATION=true` |
| Back up | Render disks keep automatic snapshots (see Render's disk docs). Elsewhere, copy `studio.db` and `uploads/` from the volume while the app is stopped |
| Publish the gift system elsewhere | Run `npm run export` locally (see [INTEGRATION.md](INTEGRATION.md)) |

`OWNER_PASSWORD` is only applied when the owner account is first created, or when `OWNER_RESET_PASSWORD=true`. After that, a password you change in Settings stays in place across restarts.

## Before inviting real people

The studio was built as a development prototype, so keep these limits in mind:
- Coins are simulated, and nothing in it handles real money.
- Uploaded images are stored on the server's disk and are visible to anyone with the link.
- Sign-in tokens last `SESSION_TTL_HOURS` (default 7 days) and are stored in the browser.
- Live gift delivery uses one connection per open tab, which is fine for a studio team but not built for large audiences.
