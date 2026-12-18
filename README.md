# StratSync

**Zero-network FRC match scouting and pit analytics PWA synced optically via QR codes.**

**Live Web App:** `https://lioncoder4132.github.io/stratsync/`

StratSync is built for real FRC competition venues where stadium Wi-Fi and cell service are unreliable or restricted. Scouters collect match data on phones or tablets completely offline, then sync matches to a Pit / Strategy Master laptop using single or animated burst QR codes—no servers, accounts, or internet connection required.

---

## Key Features

- **100% Offline-First PWA**: Cached via Workbox service worker (`LOCAL` status indicator in the header) with synchronous `localStorage` persistence on every tap—refreshing or closing a tab mid-match never loses data.
- **Ergonomic Scouter Interface**: Clean **Auto / Teleop / Endgame** phase tabs, large touch-friendly counters/booleans/selectors, multi-step **Undo**, and a **150-character Match Notes** field with a live character counter to keep QR codes crisp and easy to scan.
- **Animated QR Burst Sync**: Queue unsynced, all, or custom-selected matches and play them back automatically as a cycling QR burst (`Slow 1.5s`, `Normal 0.8s`, `Fast 0.45s`) with pass/frame progress and one-tap **Mark Synced**.
- **Master Pit Dashboard**: Live webcam QR scanner with audio feedback (plus **Manual QR Paste** and **JSON Backup** import), automatic duplicate detection, and a side-by-side **Conflict Resolution** modal when two scouters submit different data for the same match.
- **Live Pit Analytics**:
  - **Overview**: Phase-split or per-metric ranked team bar chart and sortable Team Averages Leaderboard.
  - **Team Deep-Dive**: Interactive SVG trend line comparing 1–3 teams match-by-match alongside their scouter notes feed.
  - **Alliance Picker**: 3-robot selector projecting combined Auto / Teleop / Endgame scores.
  - **Editable Point Weights**: Adjust scoring weights live in Master mode (persisted locally) to test different pick-list strategies.
- **One-Click Exports**: Export a formatted 3-sheet **Excel (`.xlsx`)** workbook with native charts (`Team Summary`, `Match Data`, `Point Weights`), **CSV (`.csv`)**, or full **JSON** backups—all generated 100% offline in the browser.
- **Multi-Season & Custom Schema Editor**: Switch between built-in FRC presets (`2026 REBUILT`, `2025 REEFSCAPE`, `2024 CRESCENDO`, `Generic / Custom Starter`) or build your own season schema in-app and share it to scouter phones offline via a **Config QR (`CFG1|...`)** or JSON file.

---

## Installing StratSync (PWA Setup)

Install StratSync **before** arriving at the venue (while connected to Wi-Fi or cellular) so the browser caches the entire app for offline use.

### iPhone / iPad (iOS / iPadOS)
1. Open `https://lioncoder4132.github.io/stratsync/` in **Safari** (must be Safari on iOS).
2. Tap the **Share** button (square with upward arrow).
3. Scroll down and tap **Add to Home Screen**.
4. Confirm the name **StratSync** and tap **Add**.
5. Launch **StratSync** from your Home Screen.

### Android (Chrome)
1. Open `https://lioncoder4132.github.io/stratsync/` in **Google Chrome**.
2. Tap the **⋮** menu (or the install banner if prompted) and choose **Install app** / **Add to Home screen**.
3. Confirm installation and launch **StratSync** from your app drawer or home screen.

### Master Laptop / Desktop (Chrome or Edge)
1. Open `https://lioncoder4132.github.io/stratsync/` in **Chrome** or **Microsoft Edge**.
2. Click the **Install** icon on the right side of the address bar (or **Menu → Save and share → Install StratSync**).
3. Launch the standalone **StratSync** desktop app.

### Pre-Competition Offline Check
1. Open the installed **StratSync** app once while online.
2. Turn on **Airplane Mode** (or disable Wi-Fi).
3. Close and reopen the app—confirm it loads immediately and displays the green **`LOCAL`** indicator in the top bar.

---

## Match-Day Usage Guide

### 1. Scouter Workflow (Stands)
1. **Confirm Schema**: On the Pre-Match screen, verify the active **Game Schema / Year** matches your pit/strategy lead's schema.
2. **Pre-Match Setup**:
   - Enter your **Scouter Name (First + Last Initial)** (e.g. `Alex M.`).
   - Enter **Match #**, **Team #**, and tap **RED ALLIANCE** or **BLUE ALLIANCE**.
   - *(Optional)* Expand **Event Settings** to adjust the Event Code (e.g. `2027va`) or Match Type (`Quals`, `Practice`, `Playoffs`).
3. **Scout the Match**: Tap **START MATCH →**. Record events across **Auto**, **Teleop**, and **Endgame** tabs. Use **UNDO LAST TAP** anytime to revert mistakes, and add concise **Match Notes** (up to 150 characters; `|` characters are stripped automatically).
4. **Generate QR & Sync**: Tap **FINISH & QR →** when the match ends.
   - **Single Match**: Hold the QR code up to the Master laptop's webcam.
   - **Multiple Matches (Burst Sync)**: Keep scouting consecutive matches—Match # auto-increments each time. When returning to the pit or syncing between matches, open **View Match History & QR Codes**, select **Unsynced**, and tap **Play Burst** so the Master webcam ingests every queued match automatically. Afterward, tap **Mark Synced**.

### 2. Master / Strategy Lead Workflow (Pit / Stands)
1. **Switch to Master Mode**: Tap **Master** in the top-right header toggle.
2. **Scan Scouter QRs**: Click **Start Camera** in the Webcam Scanner and hold scouter phones (single QR or Burst mode) in front of the lens. Each scan emits a confirmation tone (`Saved!`, `Duplicate`, or `Conflict`).
   - *Fallback*: Expand **Manual QR Paste / JSON Backup Import** to paste wire strings or restore a `.json` backup.
3. **Resolve Conflicts**: If a scouter edits and re-scans a match or two scouters report conflicting numbers for the same `matchKey`, StratSync pauses scanning and shows a side-by-side diff modal so you can **Keep Existing** or **Overwrite Existing**.
4. **Analyze & Pick**: Open the **Analytics** tab to inspect ranked team charts, sort the Team Averages Leaderboard, compare 2–3 teams in **Team Deep-Dive**, project alliances in **Alliance Picker**, or tune **Point Weights** live.
5. **Export Data**: From **Collected Matches** (or Analytics), click **EXPORT EXCEL (.XLSX)** for a formatted multi-sheet workbook with native charts, **Export CSV** for raw spreadsheets, or **Backup JSON** for lossless archiving.

---

## Managing Seasons & Custom Schemas

StratSync ships with four built-in schemas selectable from the header or Pre-Match dropdown:
- **2026 REBUILT** *(default)*
- **2025 REEFSCAPE**
- **2024 CRESCENDO**
- **Generic / Custom Starter**

To customize fields for a new season or offseason event:
1. Click **Manage / Edit** (or the schema pill in the header) to open the **Schema Manager**.
2. Duplicate a preset or create a **New Custom Schema**, then add/reorder **Auto**, **Teleop**, and **Endgame** counters, booleans, selects, and default point weights.
3. Open the **Share / Import** tab to display a **Config QR** (`CFG1|...`). Any scouter device running Master mode (or scanning into the Schema Manager) can scan or paste that Config QR to load the exact same schema completely offline.

---

## Development & Self-Hosting

### Prerequisites
- **Node.js 20+** and `npm`

### Local Commands
```bash
npm install       # Install dependencies
npm run dev       # Start local Vite dev server
npm test          # Run Vitest unit & UI integration suite
npm run typecheck # Run strict TypeScript check
npm run build     # Build production bundle + Workbox Service Worker (dist/)
npm run preview   # Serve production build locally for Airplane Mode testing
```

### Deploying to GitHub Pages
This repository includes `.github/workflows/deploy.yml`, which automatically runs `npm test`, builds `dist/`, and deploys to GitHub Pages on every push to `main`.
1. Fork or push this repo to GitHub.
2. Under **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Push to `main` (or trigger **Deploy StratSync PWA to GitHub Pages** manually from the **Actions** tab).
