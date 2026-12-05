# CoinScope — sandbox / live-shape verification

Date: 5 December 2026
Tester: sandbox verification run (see notes on what could and could not be reached)

## 1. What was supposed to happen

Verify CoinScope's parsing against CoinMarketCap's **real sandbox API**
(`sandbox-api.coinmarketcap.com`), for:

- `GET /v3/cryptocurrency/listings/latest` (limit 10)
- `GET /v3/cryptocurrency/quotes/latest` (BTC, ETH)

using the **documented public sandbox API key** from CMC's own
documentation (the key itself is not recorded here — it is a public
test key published in the CMC docs; it is never committed to the repo
and never used as the app's key).

## 2. What actually happened — the sandbox host is unreachable from this VM

The sandbox key was verified from CMC's documentation (Quick Start
guide, quoted in the API reference: the test key is for
`sandbox-api.coinmarketcap.com` testing; the sandbox returns mock data
and must not be used in production). But every call to
`sandbox-api.coinmarketcap.com` from this VM failed the same way:

- `curl` → **empty reply from server (exit 52)**, on v1 and v3 paths,
  with the header and with the key as a query parameter, on repeated
  retries, including the bare host root.
- `browser.open` on the sandbox URL → fetch failed, no HTTP status.

Meanwhile, from the same machine at the same time:

- `https://pro-api.coinmarketcap.com` **is reachable** — it answered
  HTTP 401 with a proper CMC JSON error (`error_code 1001, "This API
  Key is invalid."`) when called with the sandbox key, as expected.
- `https://coinmarketcap.com` and `https://example.com` answer normally.

Conclusion: the sandbox host is blocked / drops connections on the
egress path of this VM. **A live sandbox response was never obtained
here.** That is an environment limitation, not an app bug — and it is
recorded honestly instead of faked.

## 3. How the real response shape was verified instead

CMC publishes the exact v3 response shapes in its own documentation,
and those were used as the ground truth:

- Quick Start guide (`/v3/cryptocurrency/listings/latest`, limit 10):
  `data` is an **array** of coin objects; each coin's `quote` is an
  **array** with one object per convert currency
  (`{id, symbol: "USD", price, volume_24h, percent_change_1h,
  percent_change_24h, percent_change_7d, market_cap,
  fully_diluted_market_cap, last_updated}`).
- "How to Get Bitcoin Price Data" guide (`/v3/cryptocurrency/quotes/latest`):
  "The /v3 endpoint returns data as an array and quote as an array of
  currency objects — unlike the older /v2 endpoint where both were
  dictionaries." And: "You cannot access the USD quote with
  `quote["USD"]`."
- "Standardized JSON Response Format" guide: list endpoints return an
  array; lookup endpoints return a dict keyed by asset ID (note: the
  v3 quotes guide shows `data` as an array — the code handles both).

A local mock server was then built serving fixtures copied from those
published examples (BTC / ETH / DOGE), and the full CoinScope flow
was run against it via a test-only `CMC_API_BASE` env override in
`api.php` (default is the real production API; the override is never
set in production).

## 4. Bug found — and fixed (it would have broken live data completely)

**The v3 `quote` is an array, but the code read it as a dictionary.**

- `app.js` had `quote(c) { return (c.quote && c.quote.USD) || {}; }`.
  On a real v3 response `c.quote` is an array, so `c.quote.USD` is
  `undefined` and every price, market cap, volume and % change would
  have rendered as **$0.00 / 0.00%** in live mode. The old demo data
  hid this because it used the dictionary shape.
- `app.js` `showDetail()` also assumed `quotes/latest` returns `data`
  as a dictionary keyed by symbol. In v3 it is an array, so clicking
  ETH would have shown the first coin in the array (BTC) instead.

Fixes applied:

1. **`app.js` — `quote()`** now finds the requested currency in the
   array (`find` by `symbol`, default USD), and still accepts the
   legacy dictionary shape.
2. **`app.js` — `showDetail()`** now handles `data` as an array
   (find by symbol) or as a dictionary.
3. **`api.php` — demo data** now uses the exact v3 shape (`quote` as
   an array, with only the fields v3 actually returns — no
   `volume_change_24h`, `percent_change_30d/60d/90d` or
   `market_cap_dominance` in listings). The demo now exercises the
   same parsing code live data will take.
4. **`api.php` — error handling:** CMC can return HTTP 200 with a
   non-zero `status.error_code`. That is now treated as a failed live
   call and falls back to labelled demo data with the error message,
   instead of being presented as live data.
5. **`api.php` — test hook:** `CMC_API_BASE` env var (default
   `https://pro-api.coinmarketcap.com`) so the live path can be
   verified against a mock server. No key is ever involved in the
   override.
6. **Corrections found while verifying:** README and `index.html`
   said DoraHacks `hacker6ed00dd` — the account actually used is
   `hacker4217b4e` (fixed). README said Basic is 10,000
   credits/month — the dashboard shows 15,000 (fixed).

## 5. Test evidence (all passed after the fix)

Run against the mock v3 server (`CMC_API_BASE` → local mock,
dummy key) and against the demo fallback:

**Node test of the shipped `quote()` function** (extracted from
`app.js` and run against the v3 fixtures) — 15/15 passed, including:
BTC price 87432.10, BTC market cap, 24h/7d %, ETH volume, DOGE price
0.1842, derived top gainer DOGE / top loser ETH, detail lookup
finding ETH (not BTC) in the quotes array, legacy dict shape still
working, missing/empty quote → `{}`, unknown convert falling back
to the first entry.

**End-to-end flow through `api.php`** — 25/25 passed, including:
listings `source: live`, `data` an array, `quote` an array, all
fields present; quotes `source: live`, `data` an array, ETH found by
symbol with the right price/market cap, `max_supply: null` handled;
demo fallback (no key): `source: demo`, 20 coins, `quote` now an
array, BTC/DOGE prices correct.

**Failure paths** — all passed:
- Bad action → HTTP 400; missing `symbol` on quotes → HTTP 400.
- HTTP 200 with `error_code: 1002` → demo fallback with a warning
  naming the error.
- Invalid key against the real production API → HTTP 401 → demo
  fallback with warning (re-verified after the fix).

**Syntax:** `php -l api.php` clean; `node --check app.js` clean.

## 6. What remains unverified

- **A real sandbox response** — never obtained; the sandbox host is
  unreachable from this VM (see §2). The parsing was verified
  against CMC's published v3 examples and a mock server built from
  them, which is the same schema, but it is not a live sandbox call.
- **A real production call with the author's real key** — not done
  here on purpose (no real key exists in the repo). The next step is
  to set the real key (`CMC_API_KEY` env var or `config.php`) on the
  author's machine and reload the dashboard: the badge must flip to
  "LIVE DATA" and the numbers must match coinmarketcap.com.
- **No real-browser render test** — the UI was verified via HTTP,
  `node --check`, and code review, not by executing it in a browser.
  Open the page with live data and eyeball it before recording the
  demo video.
- **PHP on this VM** — `php-cli` + `php-curl` had to be reinstalled
  via apt for this test (the earlier install did not survive); a
  fresh VM may need the same step. The project itself only needs
  PHP 8+ with curl wherever it is served.
