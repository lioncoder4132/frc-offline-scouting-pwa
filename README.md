# Offline-First FRC Scouting PWA

Zero-network React + TypeScript PWA for FRC match scouting (Phones/iPads) and pit telemetry collection (Master Laptop) synced optically via compact pipe-delimited QR codes.

## Quick Start

```bash
npm install
npm run dev       # Local dev server
npm test          # Run Vitest unit & UI integration suite
npm run typecheck # Strict TypeScript check
npm run build     # Production build + Workbox Service Worker (dist/)
npm run preview   # Serve production PWA locally for Airplane Mode testing
```

## Updating Branding & Season Schema (`src/config/gameConfig.ts`)

1. Set `branding.title` and optional `branding.teamLabel` (e.g. `"TEAM 122"`).
2. At January Kickoff, bump `schemaVersion` (e.g. `"v1"` → `"v2"`) and update `fields` (`auto`, `teleop`, `endgame` counters, booleans, selects, and default point weights).

Active Match tabs, Undo stack, QR wire encoding/decoding, conflict diffing, CSV headers, and Live Pit Analytics all update automatically from `GAME_CONFIG`.

## Master Pit Analytics (Phase 2)

- **Overview**: Ranked Team Bar Chart (phase-split points or per-metric averages/percentages) + Sortable Team Averages Leaderboard.
- **Team Deep-Dive**: Match-by-match inline SVG trend line with 2–3 team side-by-side comparison and scouter notes feed.
- **Alliance Picker**: 3-robot selector projecting combined Auto / Teleop / Endgame score.
- **Editable Point Weights**: Tweak scoring weights live inside Master Analytics (persisted to `localStorage`).

## Airplane Mode Verification Checklist

1. Build and serve the production bundle: `npm run build && npm run preview` (or deploy over HTTPS).
2. Open the URL on a phone/laptop and install the PWA ("Add to Home Screen" / browser install icon).
3. Turn on **Airplane Mode** / disconnect Wi-Fi.
4. Reopen the installed PWA — confirm it loads offline (`LOCAL` indicator in header).
5. Scout a match in **Scouter** mode, refresh the page mid-match to confirm immediate `localStorage` persistence, then finish to display the QR code.
6. Scan the QR code on the **Master** webcam (or paste via *Manual QR Paste*), review **Analytics**, and click **EXPORT TO CSV** offline.
