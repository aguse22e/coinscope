# CoinScope — Crypto Market Dashboard & Screener

**One-line pitch:** A fast, no-nonsense crypto dashboard and screener that turns live CoinMarketCap market data into answers — what is up, what is down, and what matches your filters — in one screen.

**Hackathon:** Build with CMC API Hackathon Round 2 (CoinMarketCap, on DoraHacks)
**Track:** Data and Visualisation
**Author:** Agus Kurniawan — DoraHacks: `hacker4217b4e`
**Deadline:** 10 December 2026, 07:00 WIB (9 December 2026, 23:59 UTC)
**Stack:** HTML, CSS, vanilla JavaScript + PHP only — no React, no Laravel, no front-end framework. This is the author's real skill set, and the build shows it plainly.

## What it does

- **Top listings by market cap** — the top 100 coins from CoinMarketCap, ranked, with price, 24h / 7d change, market cap and 24h volume.
- **Search** by name or symbol (e.g. `bitcoin`, `SOL`).
- **Screener filters** — min/max price, min market cap, min 24h volume, min/max % change (24h).
- **Sorting** — by rank, price, market cap, volume (24h), % change (24h), % change (7d).
- **Gainers / Losers** — top 5 of each for the last 24h.
- **Watchlist** — star a coin to keep it; saved in the browser's `localStorage`, survives a reload.
- **Coin detail** — click any row for a detail card (price, market cap, volume, 1h/24h/7d change, circulating and max supply).
- **Market overview** — combined market cap of the coins shown, Bitcoin dominance, and gainers/losers counts.

## CoinMarketCap API — endpoints used

All calls go through `api.php`, a server-side proxy. The browser never sees the API key.

| Call | Endpoint | Used for |
|---|---|---|
| Listings | `GET /v3/cryptocurrency/listings/latest?limit=100&convert=USD` | Main table, stats, gainers/losers, filters, sorting |
| Quotes | `GET /v3/cryptocurrency/quotes/latest?symbol=BTC,ETH&convert=USD` | Coin detail card for the selected symbol |

Both endpoints work on the **free Basic tier**. No other CMC endpoint is called.

**Response shape (v3 — this caught a real bug):** in v3, each coin's `quote` is an **array** of currency objects (`quote: [{symbol: "USD", price, market_cap, ...}]`), not a dictionary keyed by currency — and `quotes/latest` returns `data` as an **array**, not a dictionary keyed by symbol. CoinScope reads the quote with an array search for the requested currency, and the demo data uses the same array shape, so the demo exercises the exact parsing path live data will take. Verified against CMC's published v3 examples and a mock-server run — see `SANDBOX-TEST.md`.

**Gainers / Losers are derived, not fetched.** The CMC `/v3/cryptocurrency/trending/gainers-losers` endpoint requires the Startup tier, which the author does not have yet. Instead the app sorts the listings response by `percent_change_24h` and takes the top/bottom 5. That is stated in the UI as well as here, so the judges can see exactly what the API did and did not provide.

## What the API made possible — and where it limited the build

**Made possible:** real, standardised market data for the top 100 coins in a single call (price, market cap, volume, 1h/24h/7d changes, supply) — without it, this dashboard would be a static table. The quotes endpoint makes the per-coin detail card cheap and accurate.

**Limits hit honestly:**
- No gainers-losers endpoint on the Basic tier → derived from listings instead (see above).
- Listings are a snapshot, not a stream — prices refresh only when the user presses Refresh; there is no live price ticker.
- No historical price series on the Basic tier → no price charts in this version. That is a deliberate scope choice, not a hidden gap.
- 15,000 credits/month on Basic is plenty for a demo, but the proxy makes no caching yet — a production deploy should add a short server-side cache.

## How to run locally

Requires PHP 8+ with the `curl` extension (only for the live proxy; the demo mode needs PHP only to serve the page).

```bash
cd build-with-cmc
php -S localhost:8000
# open http://localhost:8000 in the browser
```

Any static server works for the HTML/CSS/JS, but `api.php` needs PHP — without it there is no proxy and no data.

## How to set the API key

**Option A — environment variable (recommended for hosting):**

```bash
CMC_API_KEY=your-real-key php -S localhost:8000
```

**Option B — local config file:**

```bash
cp config.php.example config.php
# edit config.php and paste your real key
```

`config.php` is gitignored. **Never commit it, never paste a real key into the repo, into a chat, or into a screenshot.** If no key is set, the app still works: `api.php` returns clearly-labelled **demo data** (a fixed 20-coin sample snapshot, bannered "DEMO DATA" in the UI) so the interface can be tested and recorded without a key. Demo prices are illustrative, not live — the README and the UI both say so.

**Getting a key (free):** create an account at https://coinmarketcap.com/api/ and copy the key from the dashboard. For the hackathon, register on DoraHacks with the **same email** you used for the CoinMarketCap account — your CMC account is then upgraded to the Startup tier for the event. Do **not** buy Startup ($79/month); the upgrade is part of the hackathon.

## Project structure

```
build-with-cmc/
├── index.html          # Dashboard UI: stats, gainers/losers, controls, table, detail
├── styles.css          # All styling (dark theme, responsive)
├── app.js              # Vanilla JS: fetch, search, filters, sort, watchlist, detail
├── api.php             # PHP proxy to CoinMarketCap + labelled demo-data fallback
├── config.php.example  # Template for the local API-key config (copy to config.php)
├── .gitignore          # Keeps config.php / .env out of git
└── README.md           # This file
```

## Submission checklist

- [ ] **Public GitHub repo** — push this folder to a public repository (no `config.php`, no API key in it — check with `git status` before pushing).
- [ ] **Live demo URL** — deploy somewhere with PHP (the proxy needs it): e.g. a PHP host, a VPS, or any host that runs `api.php`. A purely static host will not serve the data.
- [ ] **Demo video, under 3 minutes** — record the dashboard with live data: search, a filter, sorting, gainers/losers, watchlist, and one coin detail. Say out loud that gainers/losers are derived from listings, not from the gainers-losers endpoint.
- [ ] **X post** — post the video/demo link with `#BuildwithCMC`, tagging `@CoinMarketCap` and `@DoraHacks`. Put the post link into the DoraHacks submission form.
- [ ] **DoraHacks submission** — in the form, name the two endpoints used (`listings/latest`, `quotes/latest`), link the public repo and the live demo, attach the video and the X post link, and include the "what the API made possible / where it limited the build" notes above.

## Judging (track: Data and Visualisation)

Per the DoraHacks page for this track: Functionality 30%, User Value 30%, API Integration 25%, Visual/UX 15%. Judging 10–25 December 2026, winners announced 30 December 2026. Prizes are not cash: Top 3 get a 12-month CoinMarketCap API grant (Professional / Growth / Startup), Top 10 get a Plushie, Top 30 get a Keyboard; every participant gets the Startup tier free during the event.
