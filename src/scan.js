/**
 * Deep scan engine: for every listing, fetch its product page (brand, BSR)
 * and offers panel (FBA count) with polite pacing, 24h cache, pause/resume,
 * and bot-check auto-pause. Same-origin — uses the user's own session.
 */
(() => {
  "use strict";

  const WLS = globalThis.WLS;
  const { BASE, sleep, state } = WLS;

  async function fetchText(url, extraHeaders) {
    const res = await fetch(url, {
      credentials: "include",
      headers: { Accept: "text/html,*/*;q=0.8", ...(extraHeaders || {}) },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  }

  async function scanOne(asin) {
    await sleep(1200 + Math.random() * 1300); // polite pacing
    const html = await fetchText(`${BASE}/dp/${asin}`);
    if (WLS.parse.isBlocked(html)) return "blocked";

    const detail = WLS.parse.parseProductPage(html, asin);

    // Second request: the offers panel, for the FBA seller count. A failure
    // here must not lose the product-page data already fetched.
    try {
      await sleep(500 + Math.random() * 600);
      const offersHtml = await fetchText(
        `${BASE}/gp/product/ajax/aodAjaxMain?asin=${asin}&pc=dp`,
        {
          Referer: `${BASE}/dp/${asin}`,
          "X-Requested-With": "XMLHttpRequest",
        },
      );
      detail.fbaCount = WLS.parse.isBlocked(offersHtml)
        ? null
        : WLS.parse.parseOffers(offersHtml);
    } catch {
      detail.fbaCount = null;
    }
    return detail;
  }

  /** Scan all listings in state.products; abandons itself if gen goes stale. */
  async function deepScan(gen) {
    const asins = state.products.map((p) => p.asin);
    if (!asins.length) return;

    const cached = await WLS.cache.getMany(asins);
    for (const [asin, detail] of cached) state.details.set(asin, detail);

    const todo = asins.filter((a) => !state.details.has(a));
    state.progress = { done: asins.length - todo.length, total: asins.length };
    WLS.ui.render();

    let consecutiveErrors = 0;

    for (const asin of todo) {
      if (gen !== state.generation) return; // page changed — abandon
      while (state.paused) {
        await sleep(500);
        if (gen !== state.generation) return;
      }

      try {
        const result = await scanOne(asin);
        if (result === "blocked") {
          state.blocked = true;
          state.paused = true;
          WLS.ui.render();
          continue; // asin stays unscanned this pass; user can resume
        }
        state.details.set(asin, result);
        WLS.cache.put(asin, result);
        consecutiveErrors = 0;
      } catch (err) {
        if (++consecutiveErrors >= 3) {
          state.error = `Deep scan stopped after repeated errors (${err && err.message ? err.message : err}).`;
          break;
        }
      }

      if (gen !== state.generation) return;
      state.progress = {
        done: Math.min(state.progress.done + 1, asins.length),
        total: asins.length,
      };
      WLS.ui.render();
    }

    if (gen === state.generation) {
      state.progress = { done: asins.length, total: asins.length };
      WLS.ui.render();
    }
  }

  WLS.scan = { deepScan };
})();
