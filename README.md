# SellerSignal — Chrome Extension

*(formerly "White Label Scout")*

Chrome-extension port of `../white-label-scout-web`. Instead of typing a keyword into a local app, you just **search on Amazon.com** — the extension reads the results page you're already looking at and overlays the same analysis:

- **Floating panel** (bottom-right): New Seller Metrics cards + the PASS/WARN/FAIL Criteria Scorecard from the web-app.
- **Details card on every listing** (after the deep scan): **BSR** (color-coded vs the <20k / 20–60k rule), **FBA offer count** (green when exactly 1 — the course's single-FBA-seller rule), **FBM count** (merchant-fulfilled/dropshipper offers — red when present), **Brand** (Generic highlighted), **Variations count** (amber ≥5, red >8 — the course's "too many variations" trap), and **Listed** (Date First Available + age in months). Plus a NEW SELLER chip for listings under 200 reviews.
- **Fully automatic**: the panel and badges appear on page load, and the deep scan (product page + offers panel per listing) starts by itself, covering **all listings** on the page with polite delays.

Because the content script runs *on* amazon.com, it's same-origin — no proxy server needed (the web-app's `/api/amazon` route exists only for CORS). Requests use your own browser session, so location/currency are whatever your Amazon session sees.

## Install

1. Open Chrome → `chrome://extensions`
2. Enable **Developer mode** (top-right toggle)
3. Click **Load unpacked** → select this folder (`white-label-scout-extension`)
4. Go to amazon.com and search for a keyword (e.g. `kojic acid cleansing pads`)

## How it works

| Web-app | Extension |
|---|---|
| `app/api/amazon/route.ts` proxy + cookie jar | Not needed — same-origin `fetch` with your session cookies |
| `lib/amazon.ts` `parseSearch` on fetched HTML | Same selectors, read directly from the live DOM (`src/parse.js`) |
| `lib/amazon.ts` `parseProductPage` / `parseOffers` | Ported as-is (`src/parse.js`) |
| `lib/score.ts` summary + scorecard | Ported as-is (`src/score.js`, manual rows removed) |
| Deep Scan button (new sellers only) | Automatic, all listings, resumable (`src/scan.js`) |

## Code layout

MV3 content scripts can't use ES modules, so each file is an IIFE attaching to a shared `WLS` namespace; `manifest.json` loads them in dependency order:

| File | Responsibility |
|---|---|
| `src/core.js` | Namespace, constants, shared state, tiny utilities |
| `src/parse.js` | Search-page DOM, product-page, and offers-panel parsing; bot-check detection |
| `src/score.js` | Metrics (`summarize`), Criteria Scorecard, deep-scan merge |
| `src/cache.js` | 24h per-ASIN cache (`chrome.storage.local`) |
| `src/badges.js` | Per-listing badge strip (New seller, Brand, BSR, FBA) |
| `src/panel.js` | Floating metrics + scorecard panel |
| `src/scan.js` | Deep-scan engine (pacing, pause/resume, captcha auto-pause) |
| `src/main.js` | Boot, URL-change and results-mutation observers |

## Safety valves (scraping is against Amazon ToS — keep it personal & low-volume)

- **Speed**: 4 parallel workers with only light jitter (150–500 ms) — a full page of ~60 listings finishes in well under a minute. If you start seeing bot-checks often, lower `CONCURRENCY` in `src/scan.js` or re-add longer delays in `jitter()`.
- **24 h cache** (`chrome.storage.local`): revisiting a search or paging back re-uses cached BSR/brand/FBA — no repeat fetches.
- **Bot-check detection**: if Amazon serves a captcha/interstitial, the scan auto-pauses and the panel shows a Resume button. Wait a few minutes before resuming.
- **Pause button** in the panel at any time.

## Notes & limits

- Runs on `www.amazon.com` search pages (`/s?k=…`). For other marketplaces add their domain to `manifest.json` → `matches` (BSR/price thresholds are US-calibrated, though).
- "Avg sold / month" still comes from the *bought in past month* badge — a floor estimate; cross-check with Helium 10 Xray.
- Deep scan here covers **all** page-1 listings (the web-app scanned only new sellers), so the Generic-brand and BSR scorecard rows are computed over every listing that returned data.
- The web-app's manual scorecard rows (page dominance, IP/Keepa) are not shown here — still verify those yourself before sourcing.
