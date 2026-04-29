# Team Lead Dashboard

Personal browser homepage for team leaders — single-file HTML dashboard with Google Calendar/Tasks integration, draggable widgets, and a Berlin-inspired dark UI.

![Status](https://img.shields.io/badge/status-personal%20use-orange) ![Stack](https://img.shields.io/badge/stack-vanilla%20JS%20%2B%20Node-blueviolet) ![License](https://img.shields.io/badge/license-MIT-green)

## What it does

A self-hosted homepage that replaces the new-tab page in your browser. Built for a team leader's daily flow: tasks, time blocks, 1:1 cadence, stand-up notes, focus timer, calendar, and quick links — all in one screen.

### Widgets

| Widget | Purpose |
|---|---|
| Clock + greeting | Local time, day/date, customizable name |
| Favorites | 8 default bookmarks, add/remove your own |
| Weather | Live forecast via [Open-Meteo](https://open-meteo.com) (no API key) |
| Planner | Per-day task lists (any date, navigable) |
| Today / Tomorrow | Quick task input with optional time |
| Habits | Daily check-ins with streak counter (🔥) |
| Pomodoro | 25/5/15 timer with daily count |
| 1:1 / Team | Member tracker with cadence (auto-flag overdue 1:1s) |
| Stand-up & Blockers | Daily notes + blocker list with resolved state |
| Quick Links | Per-project link groups (Jira / Confluence / repo / etc.) |
| Google Calendar | Real week view with all your calendars (events click → open in Google) |
| Google Tasks | Multiple task lists, checkboxes, deadlines, sync to mobile/Gmail |

### Layout features

- **Drag & drop** every widget to any position (saved to localStorage)
- **Resize** widgets between 1×, 2×, 3× column spans
- **Hide / show** widgets (with chip strip to restore)
- **Export / import** all data as JSON for backup or migration

### Design

Berlin-inspired dark palette: warm near-black background, terracotta + sage + mustard + brick + Spree teal accents per widget. Industrial typography (Inter + JetBrains Mono), flat surfaces with subtle paper grain, no neon glow.

## Why a Node backend?

Browser-only OAuth (Google Identity Services) requires a popup or iframe re-auth roughly every hour. The Node backend in this repo:

1. Holds the **refresh token** in `.gc-token.json` (700 perms)
2. Mints fresh access tokens silently on demand via `/api/gc-token`
3. Survives browser restarts, OS reboots, and runs hidden via Windows Scheduled Task

Result: **one-time login, perma-stay logged in for ~6 months** until refresh token expires from inactivity, password change, or revoke.

The dashboard.html itself is otherwise a plain static HTML/CSS/JS file with zero build step.

## Quick start (Windows)

### Prereqs
- Node.js (any LTS, 18+ tested)
- A Google Cloud project with OAuth Client ID (Web application)

### Setup

```powershell
git clone https://github.com/primitifcsgo/team-lead-dashboard.git
cd team-lead-dashboard
```

### Run once
```powershell
.\dashboard-start.bat
```
Opens a console window running the server on `http://localhost:5173`. Close window = stop server.

### Auto-start on Windows login (recommended)
```powershell
.\dashboard-install.bat
```
Registers a Windows Scheduled Task `DashboardServer` that runs `dashboard-server-hidden.vbs` at logon. No console window, restarts on failure, survives reboots.

To remove: `.\dashboard-uninstall.ps1`

### Set as Chrome homepage
Chrome → Settings → On startup → Open a specific page → `http://localhost:5173/dashboard.html`

## Google OAuth setup (one-time)

The dashboard needs a Google OAuth Client ID + Secret to read your Calendar and Tasks.

1. Go to [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials)
2. Create an OAuth Client ID:
   - Application type: **Web application**
   - **Authorized JavaScript origins**: `http://localhost:5173`
   - **Authorized redirect URIs**: `http://localhost:5173/oauth/callback`
3. Enable APIs (Library → search and enable):
   - Google Calendar API
   - Google Tasks API
4. OAuth consent screen → **Audience** → add yourself as a Test user
5. Open the dashboard → `Google Calendar` widget → **Zadat credentials** → paste Client ID + Secret
6. Click **Přihlásit přes Google** → grant calendar + tasks scopes → done forever

Tokens are stored in `dashboard/.gc-token.json` (gitignored). Never commit this file.

## File layout

```
dashboard/
├── dashboard.html              # The single-file UI
├── dashboard-server.js         # ~250 LOC Node backend, no deps
├── dashboard-server-hidden.vbs # Hidden launcher for Scheduled Task
├── dashboard-start.bat         # Visible launcher (with console)
├── dashboard-install.bat       # Sets up auto-start at Windows login
├── dashboard-install.ps1       # PowerShell logic (called by .bat)
├── dashboard-uninstall.ps1     # Removes Scheduled Task + stops server
├── .gc-config.json             # OAuth Client ID + Secret (gitignored)
└── .gc-token.json              # Refresh + access token (gitignored)
```

## Backend API

The `dashboard-server.js` exposes:

| Endpoint | Method | Purpose |
|---|---|---|
| `/dashboard.html` | GET | Static UI |
| `/oauth/start` | GET | Redirect to Google consent |
| `/oauth/callback` | GET | Receive code, exchange for tokens, save |
| `/api/gc-status` | GET | `{ signedIn, hasConfig, clientId }` |
| `/api/gc-token` | GET | `{ access_token, signedIn }` — fresh, auto-refreshed |
| `/api/gc-config` | POST | Save Client ID + Secret to `.gc-config.json` |
| `/api/gc-logout` | POST | Delete `.gc-token.json` |

Static files served from the same root. `.gc-*.json` files are explicitly blocked from HTTP serving even though they live next to `dashboard.html`.

## Data storage

Everything (except OAuth credentials/tokens) lives in browser **localStorage**. Keys are prefixed with `dashboard-` and `gc-`. Use the **Export / Import** buttons in the top-right toolbar to backup/restore as JSON when migrating browsers or after upgrading.

## Customizing widgets

The dashboard is one HTML file (~2500 LOC including CSS + JS). Each widget is roughly:
- A `<div class="card" data-id="...">` block in the HTML grid
- A render function in the JS section (e.g. `renderHabits`, `renderTeam`)
- Styles in the `<style>` block

To add a widget:
1. Add the card markup with a unique `data-id`
2. Add an entry to `CARD_META` for layout-mode controls
3. Add a `--card-accent` rule in the Berlin palette section
4. Write a render function and call it in the boot sequence

To remove one: delete the markup. The render fn becomes dead code (harmless).

## Stack

- **Frontend**: Vanilla JS, no framework, no build. Inter + JetBrains Mono via Google Fonts.
- **Backend**: Node built-ins only (`http`, `https`, `fs`, `url`, `querystring`). Zero npm dependencies.
- **Auth**: OAuth 2.0 Authorization Code flow with offline access, refresh-token-based.
- **Weather**: [Open-Meteo](https://open-meteo.com) public API, free, no key, CORS-enabled.

## Caveats

- **Windows-focused** install scripts (Scheduled Task + VBS). On macOS/Linux you can run `node dashboard-server.js` from anywhere; auto-start setup needs adjusting (launchd / systemd).
- **Locale**: UI is in Czech. Variable names are English. Translation = find/replace in HTML/JS strings.
- **Single-user**: backend assumes one user, one Google account. No multi-tenancy.
- **No server-side encryption** of `.gc-token.json`. The file lives in your home dir; if your machine is compromised, the refresh token is too. For a personal homepage on a personal machine, the trade-off is fine; for shared machines, encrypt the volume.

## License

MIT — do whatever, no warranty.
