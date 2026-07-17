/**
 * Deep scan engine: for every listing, fetch its product page (brand, BSR)
 * and offers panel (FBA count). Runs a small pool of parallel workers with
 * light jitter, a 24h cache, pause/resume, and bot-check auto-pause.
 * Same-origin — uses the user's own session.
 */
(() => {
  "use strict";

  const WLS = globalThis.WLS;
  const { BASE, sleep, state } = WLS;

  const CONCURRENCY = 4; // parallel workers
  const jitter = () => sleep(150 + Math.random() * 350); // light desync only

  async function fetchText(url, extraHeaders) {
    const res = await fetch(url, {
      credentials: "include",
      headers: { Accept: "text/html,*/*;q=0.8", ...(extraHeaders || {}) },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  }

  async function scanOne(asin) {
    await jitter();
    const html = await fetchText(`${BASE}/dp/${asin}`);
    if (WLS.parse.isBlocked(html)) return "blocked";

    const detail = WLS.parse.parseProductPage(html, asin);

    // Second request: the offers panel, for the FBA seller count. A failure
    // here must not lose the product-page data already fetched.
    try {
      await jitter();
      const offersHtml = await fetchText(
        `${BASE}/gp/product/ajax/aodAjaxMain?asin=${asin}&pc=dp`,
        {
          Referer: `${BASE}/dp/${asin}`,
          "X-Requested-With": "XMLHttpRequest",
        },
      );
      const offers = WLS.parse.isBlocked(offersHtml)
        ? null
        : WLS.parse.parseOffers(offersHtml);
      detail.fbaCount = offers ? offers.fba : null;
      detail.fbmCount = offers ? offers.fbm : null;
    } catch {
      detail.fbaCount = null;
      detail.fbmCount = null;
    }
    return detail;
  }

  /** Scan all listings in state.products; abandons itself if gen goes stale. */
  async function deepScan(gen) {
    const asins = state.products.map((p) => p.asin);
    if (!asins.length) return;

    const cached = await WLS.cache.getMany(asins);
    for (const [asin, detail] of cached) state.details.set(asin, detail);

    const queue = asins.filter((a) => !state.details.has(a));
    let done = asins.length - queue.length;
    state.progress = { done, total: asins.length };
    WLS.ui.render();

    let consecutiveErrors = 0;

    const worker = async () => {
      while (queue.length) {
        if (gen !== state.generation) return; // page changed — abandon
        while (state.paused) {
          await sleep(500);
          if (gen !== state.generation) return;
        }

        const asin = queue.shift();
        if (!asin) return;

        try {
          const result = await scanOne(asin);
          if (result === "blocked") {
            state.blocked = true;
            state.paused = true; // all workers hold at the pause loop
            queue.push(asin); // retried after resume
            WLS.ui.render();
            continue;
          }
          state.details.set(asin, result);
          WLS.cache.put(asin, result);
          consecutiveErrors = 0;
          done++;
        } catch (err) {
          done++;
          if (++consecutiveErrors >= 5) {
            state.error = `Deep scan stopped after repeated errors (${err && err.message ? err.message : err}).`;
            queue.length = 0; // stop all workers
          }
        }

        if (gen !== state.generation) return;
        state.progress = { done: Math.min(done, asins.length), total: asins.length };
        WLS.ui.render();
      }
    };

    const workers = Array.from(
      { length: Math.min(CONCURRENCY, queue.length) },
      () => worker(),
    );
    await Promise.all(workers);

    if (gen === state.generation && !state.error) {
      state.progress = { done: asins.length, total: asins.length };
      WLS.ui.render();
    }
  }

  WLS.scan = { deepScan };
})();
