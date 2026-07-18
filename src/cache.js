/** 24h per-ASIN cache of deep-scan details (chrome.storage.local). */
(() => {
  "use strict";

  const WLS = globalThis.WLS;

  // Bump when the detail shape changes so stale entries are refetched
  const VERSION = "wls3";

  /** Return a Map of asin -> detail for every fresh cache hit. */
  async function getMany(asins) {
    const keys = asins.map((a) => `${VERSION}:${a}`);
    try {
      const store = await chrome.storage.local.get(keys);
      const out = new Map();
      const now = Date.now();
      for (const asin of asins) {
        const v = store[`${VERSION}:${asin}`];
        if (v && now - v.ts < WLS.CACHE_TTL_MS) out.set(asin, v.detail);
      }
      return out;
    } catch {
      return new Map();
    }
  }

  async function put(asin, detail) {
    try {
      await chrome.storage.local.set({
        [`${VERSION}:${asin}`]: { ts: Date.now(), detail },
      });
    } catch {
      /* storage full or unavailable — non-fatal */
    }
  }

  WLS.cache = { getMany, put };
})();
