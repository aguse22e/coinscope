<?php
/**
 * CoinScope — CoinMarketCap API proxy
 *
 * Why a proxy: the CoinMarketCap API key must never be shipped to the
 * browser. The browser only ever talks to this file (same origin);
 * this file adds the key server-side and forwards the request.
 *
 * Endpoints used (both work on the free Basic tier):
 *   GET /v3/cryptocurrency/listings/latest
 *   GET /v3/cryptocurrency/quotes/latest
 *
 * The gainers-losers endpoint is DELIBERATELY NOT used: it requires
 * the Startup tier, which the author does not have yet. Gainers /
 * Losers in the UI are derived by sorting listings by
 * percent_change_24h instead.
 *
 * API key sources, in order:
 *   1. Environment variable CMC_API_KEY
 *   2. config.php in this directory (see config.php.example) —
 *      config.php is gitignored and must NEVER be committed.
 *
 * If no key is set (or ?demo=1, or the live call fails), the proxy
 * returns clearly-labelled DEMO data so the UI can still be tested.
 * Demo data is a fixed sample snapshot — it is NOT live prices.
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$action  = $_GET['action'] ?? 'listings';
$convert = strtoupper($_GET['convert'] ?? 'USD');
$limit   = (int)($_GET['limit'] ?? 100);
$limit   = max(1, min(100, $limit));
if (!in_array($convert, ['USD', 'IDR'], true)) {
    $convert = 'USD';
}

// --- Load the API key (never echo it, never send it to the browser) ---
$apiKey = getenv('CMC_API_KEY') ?: '';
if ($apiKey === '' && file_exists(__DIR__ . '/config.php')) {
    require __DIR__ . '/config.php'; // defines CMC_API_KEY
    if (defined('CMC_API_KEY')) {
        $apiKey = CMC_API_KEY;
    }
}
if ($apiKey === 'YOUR_COINMARKETCAP_API_KEY_HERE') {
    $apiKey = ''; // placeholder from the example file — treat as unset
}

// --- Demo data: fixed sample snapshot, clearly labelled ---
// The demo uses the EXACT v3 response shape: quote is an ARRAY of
// currency objects (one per convert currency), not a dictionary.
// This matters — the demo must exercise the same parsing code as
// live data, or passing the demo would prove nothing about live.
function demoCoin($id, $name, $symbol, $rank, $price, $mcap, $vol, $c1h, $c24h, $c7d, $supply, $maxSupply = null) {
    $convert = $GLOBALS['demoConvert'] ?? 'USD';
    return [
        'id' => $id, 'name' => $name, 'symbol' => $symbol, 'slug' => strtolower($name),
        'num_market_pairs' => 100, 'date_added' => '2020-01-01T00:00:00.000Z',
        'tags' => [], 'max_supply' => $maxSupply,
        'circulating_supply' => $supply, 'total_supply' => $supply,
        'cmc_rank' => $rank, 'last_updated' => '2026-12-05T07:00:00.000Z',
        'quote' => [[
            'id' => ($convert === 'IDR' ? 2782 : 2781), 'symbol' => $convert,
            'price' => $price, 'volume_24h' => $vol,
            'percent_change_1h' => $c1h,
            'percent_change_24h' => $c24h, 'percent_change_7d' => $c7d,
            'market_cap' => $mcap,
            'fully_diluted_market_cap' => $mcap,
            'last_updated' => '2026-12-05T07:00:00.000Z',
        ]],
    ];
}

function demoListings($convert) {
    $GLOBALS['demoConvert'] = $convert;
    // Sample snapshot only — prices are illustrative, NOT live.
    $coins = [
        demoCoin(1, 'Bitcoin', 'BTC', 1, 87432.10, 1745000000000, 48200000000, 0.4, 2.31, 5.12, 19960000, 21000000),
        demoCoin(1027, 'Ethereum', 'ETH', 2, 3120.55, 376000000000, 21400000000, 0.2, 1.84, 3.40, 120500000),
        demoCoin(825, 'Tether', 'USDT', 3, 1.00, 182000000000, 61000000000, 0.0, 0.01, -0.02, 182000000000),
        demoCoin(1839, 'BNB', 'BNB', 4, 612.40, 89000000000, 1900000000, -0.1, -0.62, 1.10, 145000000, 200000000),
        demoCoin(52, 'XRP', 'XRP', 5, 2.14, 128000000000, 3200000000, 0.6, 3.45, 8.20, 60000000000, 100000000000),
        demoCoin(5426, 'Solana', 'SOL', 6, 168.90, 92000000000, 4100000000, 0.8, 4.10, 6.75, 545000000),
        demoCoin(3408, 'USDC', 'USDC', 7, 1.00, 71000000000, 9800000000, 0.0, 0.00, 0.01, 71000000000),
        demoCoin(74, 'Dogecoin', 'DOGE', 8, 0.1842, 27200000000, 2100000000, 1.2, 6.80, 12.40, 147800000000),
        demoCoin(2010, 'Cardano', 'ADA', 9, 0.5210, 18400000000, 980000000, -0.3, -1.25, 2.30, 35300000000, 45000000000),
        demoCoin(1958, 'TRON', 'TRX', 10, 0.2710, 23400000000, 1200000000, 0.1, 0.90, 1.80, 86600000000),
        demoCoin(5805, 'Avalanche', 'AVAX', 11, 24.60, 10100000000, 620000000, 0.5, 2.90, 4.60, 411000000, 720000000),
        demoCoin(2, 'Litecoin', 'LTC', 12, 84.30, 6400000000, 780000000, -0.2, -2.10, -0.80, 76000000, 84000000),
        demoCoin(1975, 'Chainlink', 'LINK', 13, 16.85, 10800000000, 540000000, 0.9, 5.40, 9.10, 641000000, 1000000000),
        demoCoin(6636, 'Polkadot', 'DOT', 14, 4.62, 7000000000, 310000000, -0.4, -3.20, -1.50, 1515000000),
        demoCoin(1831, 'Bitcoin Cash', 'BCH', 15, 512.00, 10200000000, 410000000, 0.3, 1.10, 2.00, 19900000, 21000000),
        demoCoin(3794, 'NEAR Protocol', 'NEAR', 16, 3.18, 3900000000, 280000000, 0.7, 4.75, 7.30, 1227000000),
        demoCoin(7083, 'Uniswap', 'UNI', 17, 9.45, 5700000000, 260000000, -0.6, -4.10, -2.20, 603000000, 1000000000),
        demoCoin(20947, 'Sui', 'SUI', 18, 2.85, 9800000000, 640000000, 0.2, 1.60, 3.10, 3440000000),
        demoCoin(512, 'Stellar', 'XLM', 19, 0.2810, 8600000000, 420000000, 0.4, 2.05, 4.40, 30600000000, 50000000000),
        demoCoin(3890, 'Polygon', 'MATIC', 20, 0.4120, 3800000000, 150000000, -0.8, -5.60, -3.90, 9300000000, 10000000000),
    ];
    return [
        'status' => [
            'timestamp' => '2026-12-05T07:00:00.000Z', 'error_code' => 0,
            'error_message' => null, 'elapsed' => 0, 'credit_count' => 0,
        ],
        'source' => 'demo',
        'demo' => true,
        'demo_note' => 'DEMO DATA — fixed sample snapshot for testing. Set CMC_API_KEY (see README.md) for live CoinMarketCap data.',
        'data' => $coins,
    ];
}

function demoQuotes($convert, $symbols) {
    $listings = demoListings($convert);
    $wanted = array_map('strtoupper', array_filter(array_map('trim', explode(',', $symbols))));
    $out = [];
    foreach ($listings['data'] as $coin) {
        if (empty($wanted) || in_array($coin['symbol'], $wanted, true)) {
            $out[$coin['symbol']] = $coin;
        }
    }
    $listings['data'] = $out;
    return $listings;
}

// --- Validate the action first (even in demo mode) ---
if ($action !== 'listings' && $action !== 'quotes') {
    http_response_code(400);
    echo json_encode(['error' => 'Unknown action. Use action=listings or action=quotes.']);
    exit;
}
if ($action === 'quotes' && trim($_GET['symbol'] ?? '') === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Missing required parameter: symbol (e.g. BTC,ETH)']);
    exit;
}

// --- Demo mode ---
if (($_GET['demo'] ?? '') === '1' || $apiKey === '') {
    if ($action === 'quotes') {
        echo json_encode(demoQuotes($convert, $_GET['symbol'] ?? ''));
    } else {
        echo json_encode(demoListings($convert));
    }
    exit;
}

// --- Live mode: proxy to CoinMarketCap ---
// CMC_API_BASE is a TEST HOOK ONLY (default: the real production
// API). It lets the live path be verified against a local mock
// server returning a real-shaped v3 response — see SANDBOX-TEST.md.
// It is never set in production and never carries a key.
$apiBase = rtrim(getenv('CMC_API_BASE') ?: 'https://pro-api.coinmarketcap.com', '/');
if ($action === 'quotes') {
    $symbol = preg_replace('/[^A-Za-z0-9,]/', '', $_GET['symbol'] ?? '');
    if ($symbol === '') {
        http_response_code(400);
        echo json_encode(['error' => 'Missing required parameter: symbol (e.g. BTC,ETH)']);
        exit;
    }
    $url = $apiBase . '/v3/cryptocurrency/quotes/latest'
        . '?symbol=' . urlencode($symbol) . '&convert=' . urlencode($convert);
} elseif ($action === 'listings') {
    $url = $apiBase . '/v3/cryptocurrency/listings/latest'
        . '?limit=' . $limit . '&convert=' . urlencode($convert);
} else {
    http_response_code(400);
    echo json_encode(['error' => 'Unknown action. Use action=listings or action=quotes.']);
    exit;
}

$ch = curl_init($url);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 15,
    CURLOPT_HTTPHEADER => [
        'X-CMC_PRO_API_KEY: ' . $apiKey,
        'Accept: application/json',
    ],
]);
$body = curl_exec($ch);
$httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlError = curl_error($ch);
curl_close($ch);

if ($body === false || $httpCode !== 200) {
    // Live call failed — fall back to labelled demo data rather than a blank page.
    $fallback = ($action === 'quotes')
        ? demoQuotes($convert, $_GET['symbol'] ?? '')
        : demoListings($convert);
    $fallback['demo_warning'] = 'Live CoinMarketCap request failed'
        . ($curlError !== '' ? ' (' . $curlError . ')' : ' (HTTP ' . $httpCode . ')')
        . ' — showing demo data instead.';
    echo json_encode($fallback);
    exit;
}

$decoded = json_decode($body, true);
if (!is_array($decoded)) {
    echo $body; // upstream body was not JSON; pass it through unchanged
    exit;
}
// CMC can return HTTP 200 with a non-zero error_code (a partial or
// failed response). Never present that as live data — fall back to
// labelled demo data and say why.
$errorCode = (int)($decoded['status']['error_code'] ?? 0);
if ($errorCode !== 0) {
    $fallback = ($action === 'quotes')
        ? demoQuotes($convert, $_GET['symbol'] ?? '')
        : demoListings($convert);
    $fallback['demo_warning'] = 'CoinMarketCap returned error '
        . $errorCode . ': ' . ($decoded['status']['error_message'] ?? 'unknown error')
        . ' — showing demo data instead.';
    echo json_encode($fallback);
    exit;
}
$decoded['source'] = 'live';
echo json_encode($decoded);
