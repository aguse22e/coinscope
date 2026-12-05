// CoinScope — front-end logic (vanilla JavaScript, no frameworks).
// Data comes only from api.php (same origin). The API key never
// reaches this file: api.php adds it server-side.
(function () {
  'use strict';

  var state = {
    coins: [],
    source: 'demo',
    sortKey: 'cmc_rank',
    watchlist: loadWatchlist()
  };

  var els = {};
  ['sourceBadge', 'updatedAt', 'refreshBtn', 'demoBanner', 'demoNote', 'demoBtn',
   'errorBanner', 'statCount', 'statMcap', 'statBtcDom', 'statGainers', 'statLosers',
   'gainersList', 'losersList', 'searchInput', 'sortSelect', 'watchlistOnly',
   'minPrice', 'maxPrice', 'minMcap', 'minVol', 'minChg', 'maxChg',
   'clearFilters', 'resultCount', 'coinTableBody', 'detail', 'detailTitle',
   'detailBody', 'detailClose'].forEach(function (id) { els[id] = document.getElementById(id); });

  function loadWatchlist() {
    try {
      var raw = localStorage.getItem('coinscope_watchlist');
      var arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (e) { return new Set(); }
  }
  function saveWatchlist() {
    try { localStorage.setItem('coinscope_watchlist', JSON.stringify(Array.from(state.watchlist))); } catch (e) {}
  }
  // In the v3 API, quote is an ARRAY of currency objects, e.g.
  // quote: [{ symbol: "USD", price: ..., market_cap: ... }] — NOT a
  // dictionary keyed by currency. Accessing quote.USD on the real
  // response returns undefined (CMC's own docs warn about exactly
  // this). Accept both shapes: the real v3 array, and the legacy
  // dictionary shape (kept for backward compatibility).
  function quote(c, convert) {
    convert = convert || 'USD';
    var q = c && c.quote;
    if (Array.isArray(q)) {
      for (var i = 0; i < q.length; i++) {
        if (q[i] && q[i].symbol === convert) return q[i];
      }
      return q[0] || {};
    }
    return (q && q[convert]) || {};
  }
  function num(v) { var n = parseFloat(v); return isNaN(n) ? 0 : n; }

  function fmtUSD(v) {
    v = num(v);
    if (v >= 1000) return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 2 });
    if (v >= 1) return '$' + v.toFixed(2);
    if (v >= 0.01) return '$' + v.toFixed(4);
    return '$' + v.toFixed(6);
  }
  function fmtCompact(v) {
    v = num(v);
    if (v >= 1e12) return '$' + (v / 1e12).toFixed(2) + 'T';
    if (v >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
    if (v >= 1e6) return '$' + (v / 1e6).toFixed(2) + 'M';
    if (v >= 1e3) return '$' + (v / 1e3).toFixed(2) + 'K';
    return fmtUSD(v);
  }
  function fmtPct(v) {
    var n = num(v);
    var cls = n > 0 ? 'up' : (n < 0 ? 'down' : '');
    return '<span class="' + cls + '">' + (n > 0 ? '+' : '') + n.toFixed(2) + '%</span>';
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function showError(msg) {
    els.errorBanner.textContent = msg;
    els.errorBanner.hidden = false;
  }

  function loadListings(demo) {
    var url = 'api.php?action=listings&limit=100&convert=USD' + (demo ? '&demo=1' : '');
    els.coinTableBody.innerHTML = '<tr><td colspan="8">Loading listings…</td></tr>';
    return fetch(url)
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (!data || !Array.isArray(data.data)) throw new Error('Unexpected API response.');
        state.coins = data.data;
        state.source = data.source === 'live' ? 'live' : 'demo';
        els.sourceBadge.textContent = state.source === 'live' ? 'LIVE DATA · CoinMarketCap' : 'DEMO DATA';
        els.sourceBadge.className = 'badge ' + (state.source === 'live' ? 'badge-live' : 'badge-demo');
        els.demoBanner.hidden = state.source === 'live';
        if (data.demo_note) els.demoNote.textContent = data.demo_note;
        if (data.demo_warning) showError(data.demo_warning);
        var ts = (data.status && data.status.timestamp) || '';
        els.updatedAt.textContent = ts ? 'Updated: ' + new Date(ts).toLocaleString() : '';
        renderAll();
      })
      .catch(function (err) {
        showError('Could not load listings: ' + err.message + ' — try the demo data.');
        els.coinTableBody.innerHTML = '<tr><td colspan="8">Failed to load. <button type="button" onclick="window.__coinscopeDemo()">Load demo data</button></td></tr>';
      });
  }
  window.__coinscopeDemo = function () { loadListings(true); };

  // Gainers / losers are DERIVED by sorting listings by percent_change_24h.
  // The CMC gainers-losers endpoint is not used (it needs the Startup tier).
  function movers() {
    var sorted = state.coins.slice().sort(function (a, b) {
      return num(quote(b).percent_change_24h) - num(quote(a).percent_change_24h);
    });
    return { gainers: sorted.slice(0, 5), losers: sorted.slice(-5).reverse() };
  }

  function applyFilters() {
    var q = els.searchInput.value.trim().toLowerCase();
    var minP = num(els.minPrice.value), maxP = num(els.maxPrice.value);
    var minM = num(els.minMcap.value), minV = num(els.minVol.value);
    var minC = els.minChg.value === '' ? -Infinity : num(els.minChg.value);
    var maxC = els.maxChg.value === '' ? Infinity : num(els.maxChg.value);
    var list = state.coins.filter(function (c) {
      var qq = quote(c);
      if (q && c.name.toLowerCase().indexOf(q) === -1 && c.symbol.toLowerCase().indexOf(q) === -1) return false;
      if (els.watchlistOnly.checked && !state.watchlist.has(c.symbol)) return false;
      if (els.minPrice.value !== '' && num(qq.price) < minP) return false;
      if (els.maxPrice.value !== '' && num(qq.price) > maxP) return false;
      if (els.minMcap.value !== '' && num(qq.market_cap) < minM) return false;
      if (els.minVol.value !== '' && num(qq.volume_24h) < minV) return false;
      if (num(qq.percent_change_24h) < minC || num(qq.percent_change_24h) > maxC) return false;
      return true;
    });
    var key = state.sortKey;
    var get = function (c) {
      if (key === 'cmc_rank') return num(c.cmc_rank);
      return num(quote(c)[key]);
    };
    // Rank ascending (1st first); everything else descending (biggest first).
    list.sort(function (a, b) {
      return key === 'cmc_rank' ? get(a) - get(b) : get(b) - get(a);
    });
    return list;
  }

  function renderStats() {
    var mcap = 0, btc = 0, gainers = 0, losers = 0;
    state.coins.forEach(function (c) {
      var qq = quote(c);
      mcap += num(qq.market_cap);
      if (c.symbol === 'BTC') btc = num(qq.market_cap);
      if (num(qq.percent_change_24h) > 0) gainers++;
      if (num(qq.percent_change_24h) < 0) losers++;
    });
    els.statCount.textContent = state.coins.length;
    els.statMcap.textContent = fmtCompact(mcap);
    els.statBtcDom.textContent = mcap > 0 ? (btc / mcap * 100).toFixed(1) + '%' : '—';
    els.statGainers.textContent = gainers;
    els.statLosers.textContent = losers;
  }

  function renderMovers() {
    var m = movers();
    function item(c) {
      return '<li><button type="button" data-symbol="' + esc(c.symbol) + '">' + esc(c.name) +
        ' (' + esc(c.symbol) + ')</button><span>' + fmtPct(quote(c).percent_change_24h) + '</span></li>';
    }
    els.gainersList.innerHTML = m.gainers.map(item).join('') || '<li>No data</li>';
    els.losersList.innerHTML = m.losers.map(item).join('') || '<li>No data</li>';
  }

  function renderTable() {
    var list = applyFilters();
    els.resultCount.textContent = list.length + ' of ' + state.coins.length + ' coins match the current search and filters.';
    if (!list.length) {
      els.coinTableBody.innerHTML = '<tr><td colspan="8">No coins match. Clear the filters or search.</td></tr>';
      return;
    }
    els.coinTableBody.innerHTML = list.map(function (c) {
      var qq = quote(c);
      var starred = state.watchlist.has(c.symbol);
      return '<tr data-symbol="' + esc(c.symbol) + '">' +
        '<td>' + esc(c.cmc_rank) + '</td>' +
        '<td><span class="coin-name">' + esc(c.name) + '</span> <span class="coin-symbol">' + esc(c.symbol) + '</span></td>' +
        '<td>' + fmtUSD(qq.price) + '</td>' +
        '<td>' + fmtPct(qq.percent_change_24h) + '</td>' +
        '<td>' + fmtPct(qq.percent_change_7d) + '</td>' +
        '<td>' + fmtCompact(qq.market_cap) + '</td>' +
        '<td>' + fmtCompact(qq.volume_24h) + '</td>' +
        '<td><button type="button" class="star' + (starred ? ' on' : '') + '" data-star="' + esc(c.symbol) +
        '" aria-label="Toggle watchlist for ' + esc(c.symbol) + '">' + (starred ? '★' : '☆') + '</button></td></tr>';
    }).join('');
  }

  function renderAll() { renderStats(); renderMovers(); renderTable(); }

  function showDetail(symbol) {
    var coin = state.coins.find(function (c) { return c.symbol === symbol; });
    if (!coin) return;
    els.detailTitle.textContent = coin.name + ' (' + coin.symbol + ')';
    els.detail.hidden = false;
    els.detailBody.innerHTML = '<dt>Loading…</dt><dd>Fetching quotes…</dd>';
    fetch('api.php?action=quotes&symbol=' + encodeURIComponent(symbol) + '&convert=USD')
      .then(function (res) { return res.json(); })
      .then(function (data) {
        // v3 quotes/latest returns data as an ARRAY of coin objects;
        // older versions returned a dictionary keyed by symbol.
        // Handle both, and match the requested symbol when possible.
        var d = null;
        if (data.data) {
          if (Array.isArray(data.data)) {
            d = data.data.filter(function (x) { return x.symbol === symbol; })[0] || data.data[0];
          } else {
            d = data.data[symbol] || data.data[Object.keys(data.data)[0]];
          }
        }
        if (!d) throw new Error('No quote returned.');
        var qq = quote(d);
        var rows = [
          ['Price', fmtUSD(qq.price)], ['Market cap', fmtCompact(qq.market_cap)],
          ['Volume (24h)', fmtCompact(qq.volume_24h)],
          ['Change 1h', num(qq.percent_change_1h).toFixed(2) + '%'],
          ['Change 24h', num(qq.percent_change_24h).toFixed(2) + '%'],
          ['Change 7d', num(qq.percent_change_7d).toFixed(2) + '%'],
          ['Circulating supply', num(d.circulating_supply).toLocaleString('en-US') + ' ' + d.symbol],
          ['Max supply', d.max_supply ? num(d.max_supply).toLocaleString('en-US') : '—'],
          ['Rank', '#' + d.cmc_rank],
          ['Data source', data.source === 'live' ? 'Live — CoinMarketCap' : 'Demo data']
        ];
        els.detailBody.innerHTML = rows.map(function (r) {
          return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>';
        }).join('');
      })
      .catch(function (err) { els.detailBody.innerHTML = '<dt>Error</dt><dd>' + esc(err.message) + '</dd>'; });
    els.detail.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  // Events
  els.refreshBtn.addEventListener('click', function () { loadListings(false); });
  els.demoBtn.addEventListener('click', function () { loadListings(true); });
  els.searchInput.addEventListener('input', renderTable);
  els.sortSelect.addEventListener('change', function () { state.sortKey = els.sortSelect.value; renderTable(); });
  els.watchlistOnly.addEventListener('change', renderTable);
  ['minPrice', 'maxPrice', 'minMcap', 'minVol', 'minChg', 'maxChg'].forEach(function (id) {
    els[id].addEventListener('input', renderTable);
  });
  els.clearFilters.addEventListener('click', function () {
    ['searchInput', 'minPrice', 'maxPrice', 'minMcap', 'minVol', 'minChg', 'maxChg'].forEach(function (id) { els[id].value = ''; });
    els.watchlistOnly.checked = false;
    els.sortSelect.value = 'cmc_rank'; state.sortKey = 'cmc_rank';
    renderTable();
  });
  els.detailClose.addEventListener('click', function () { els.detail.hidden = true; });

  document.addEventListener('click', function (e) {
    var star = e.target.closest('[data-star]');
    if (star) {
      e.stopPropagation();
      var sym = star.getAttribute('data-star');
      if (state.watchlist.has(sym)) state.watchlist.delete(sym); else state.watchlist.add(sym);
      saveWatchlist(); renderTable(); return;
    }
    var mover = e.target.closest('[data-symbol]');
    if (mover) { showDetail(mover.getAttribute('data-symbol')); return; }
    var row = e.target.closest('tr[data-symbol]');
    if (row) showDetail(row.getAttribute('data-symbol'));
  });

  loadListings(false);
})();
