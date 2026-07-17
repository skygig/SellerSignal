/**
 * White Label Scout — content script.
 *
 * Runs on amazon.com search pages. Ports lib/amazon.ts + lib/score.ts from
 * ../white-label-scout-web, but reads the live DOM instead of proxied HTML
 * (same-origin, so no proxy route is needed). Fully automatic: analyzes the
 * page on load, then deep-scans ALL listings (product page + offers panel per
 * ASIN, polite delays, 24h cache) to add Brand / BSR / FBA badges.
 */
(() => {
  "use strict";

  const BASE = "https://www.amazon.com";
  const NEW_SELLER_REVIEWS = 200; // "new seller" proxy: under 200 reviews
  const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
  const nf = new Intl.NumberFormat("en-US");

  /* ================= parsing (port of lib/amazon.ts) ================= */

  function collectProducts() {
    const products = [];
    for (const block of document.querySelectorAll(
      'div[data-component-type="s-search-result"]',
    )) {
      const asin = (block.getAttribute("data-asin") || "").trim();
      if (!asin) continue;
      try {
        const p = parseResultBlock(block, asin);
        if (p) products.push(p);
      } catch {
        /* one malformed listing must not kill the scan */
      }
    }
    return products;
  }

  function parseResultBlock(block, asin) {
    const title = block.querySelector("h2")?.textContent?.trim();
    if (!title) return null;

    const sponsored =
      !!block.querySelector('[data-component-type="sp-sponsored-result"]') ||
      [...block.querySelectorAll("span")].some(
        (s) => s.textContent?.trim() === "Sponsored",
      );

    let price = null;
    const priceText = block.querySelector(
      "span.a-price > span.a-offscreen",
    )?.textContent;
    if (priceText) {
      const m = priceText.match(/\d[\d,]*(?:\.\d+)?/);
      if (m) price = parseFloat(m[0].replace(/,/g, ""));
    }

    let rating = null;
    const ratingText = block.querySelector("span.a-icon-alt")?.textContent;
    if (ratingText) {
      const m = ratingText.match(/([\d.]+)\s+out of/);
      if (m) rating = parseFloat(m[1]);
    }

    const reviews = parseReviewCount(block);

    let boughtPastMonth = null;
    for (const span of block.querySelectorAll("span")) {
      const t = span.textContent || "";
      if (/bought in past month/i.test(t) && span.children.length === 0) {
        boughtPastMonth = parseCompactNumber(t);
        break;
      }
    }

    const prime = !!block.querySelector("i.a-icon-prime");

    return {
      asin,
      title,
      block,
      price,
      rating,
      reviews,
      boughtPastMonth,
      prime,
      sponsored,
      brand: null,
      bsr: null,
      bsrCategory: null,
      fbaCount: null,
    };
  }

  function parseReviewCount(block) {
    const el = block.querySelector("span.a-size-base.s-underline-text");
    if (el?.textContent) {
      const m = el.textContent.match(/\d[\d,]*/);
      if (m) return parseInt(m[0].replace(/,/g, ""), 10);
    }
    for (const a of block.querySelectorAll("a[aria-label]")) {
      const m = a.getAttribute("aria-label").match(/(\d[\d,]*)\s+ratings?/);
      if (m) return parseInt(m[1].replace(/,/g, ""), 10);
    }
    return null;
  }

  function parseCompactNumber(text) {
    const m = text.match(/(\d[\d,]*(?:\.\d+)?)\s*(K|M)?\+?/i);
    if (!m) return null;
    let n = parseFloat(m[1].replace(/,/g, ""));
    const unit = (m[2] || "").toUpperCase();
    if (unit === "K") n *= 1_000;
    else if (unit === "M") n *= 1_000_000;
    return Math.round(n);
  }

  function parseProductPage(html, asin) {
    const doc = new DOMParser().parseFromString(html, "text/html");

    let brand = null;
    const byline = doc.querySelector("#bylineInfo")?.textContent?.trim();
    if (byline) {
      const m = byline.match(/(?:Brand:\s*|Visit the\s+)(.+?)(?:\s+Store)?$/);
      brand = (m ? m[1] : byline).trim();
    }
    if (!brand) {
      const row = doc.querySelector('tr[class*="po-brand"]');
      const cells = row?.querySelectorAll("td");
      if (cells && cells.length >= 2)
        brand = cells[cells.length - 1].textContent?.trim() || null;
    }

    let bsr = null;
    let bsrCategory = null;
    const text = doc.body?.textContent || "";
    const m = text.match(
      /Best Sellers Rank[:\s#]*(\d[\d,]*)\s+in\s+([A-Za-z&'’,\- ]+)/,
    );
    if (m) {
      bsr = parseInt(m[1].replace(/,/g, ""), 10);
      bsrCategory = m[2].trim();
    }

    return { asin, brand, bsr, bsrCategory, fbaCount: null };
  }

  /** Count FBA offers ("Ships from" = Amazon) in an AOD ajax response. */
  function parseOffers(html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const offers = doc.querySelectorAll('#aod-pinned-offer, [id="aod-offer"]');
    let withShipsFrom = 0;
    let fba = 0;
    for (const offer of offers) {
      const shipsFrom = offer
        .querySelector('[id="aod-offer-shipsFrom"] .a-col-right')
        ?.textContent?.trim();
      if (!shipsFrom) continue;
      withShipsFrom++;
      if (/^Amazon(\.com)?$/i.test(shipsFrom)) fba++;
    }
    return withShipsFrom ? fba : null;
  }

  function isBlocked(html) {
    return (
      html.includes("api-services-support@amazon.com") ||
      html.includes("Type the characters you see in this image") ||
      html.includes("Enter the characters you see below") ||
      html.includes("/errors/validateCaptcha") ||
      (html.includes(">Continue shopping<") && !html.includes("dp-container"))
    );
  }

  /* ================= scoring (port of lib/score.ts) ================= */

  const defined = (xs) => xs.filter((x) => x !== null && x !== undefined);
  const round = (n, dp = 2) => Math.round(n * 10 ** dp) / 10 ** dp;
  const nfInt = (n) => Math.round(n).toLocaleString("en-US");

  const avg = (xs) => {
    const v = defined(xs);
    return v.length ? round(v.reduce((a, b) => a + b, 0) / v.length) : null;
  };

  const median = (xs) => {
    const v = defined(xs).sort((a, b) => a - b);
    if (!v.length) return null;
    const mid = v.length >> 1;
    return round(v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2);
  };

  const isNewSeller = (p) =>
    p.reviews === null || p.reviews < NEW_SELLER_REVIEWS;

  function computeStats(pool) {
    const prices = pool.map((p) => p.price);
    const boughts = pool.map((p) => p.boughtPastMonth);
    const priced = pool.filter((p) => p.price !== null);
    const definedPrices = defined(prices);
    return {
      avgPrice: avg(prices),
      medianPrice: median(prices),
      avgRating: avg(pool.map((p) => p.rating)),
      avgReviews: avg(pool.map((p) => p.reviews)),
      medianReviews: median(pool.map((p) => p.reviews)),
      medianBoughtPerMonth: median(boughts),
      avgBoughtPerMonth: avg(boughts) !== null ? Math.round(avg(boughts)) : null,
      boughtBadgeCoverage: pool.length
        ? round((100 * defined(boughts).length) / pool.length, 1)
        : null,
      primePct: priced.length
        ? round((100 * priced.filter((p) => p.prime).length) / priced.length, 1)
        : null,
      pctOver10: definedPrices.length
        ? round(
            (100 * definedPrices.filter((x) => x > 10).length) /
              definedPrices.length,
            1,
          )
        : null,
    };
  }

  function summarize(products) {
    const organic = products.filter((p) => !p.sponsored);
    const pool = organic.length ? organic : products;
    const newSellers = pool.filter(isNewSeller);
    return {
      totalListings: products.length,
      organicListings: organic.length,
      sponsoredListings: products.length - organic.length,
      ...computeStats(pool),
      newSellerCount: newSellers.length,
      over100BoughtCount: products.filter(
        (p) => p.boughtPastMonth !== null && p.boughtPastMonth >= 100,
      ).length,
      newSellers: { count: newSellers.length, ...computeStats(newSellers) },
    };
  }

  function buildScorecard(s) {
    const checks = [];

    const ap = s.avgPrice;
    checks.push({
      id: "price",
      name: "Selling Price Over $10 (Ideal $10–25)",
      value: ap !== null ? `avg $${ap}` : null,
      status:
        ap === null
          ? "unknown"
          : ap > 10 && ap <= 25
            ? "pass"
            : ap > 25
              ? "warn"
              : "fail",
      note:
        s.pctOver10 !== null
          ? `${s.pctOver10}% of listings are priced over $10.`
          : "",
    });

    const ar = s.avgReviews;
    checks.push({
      id: "reviews",
      name: "Average Reviews Over 50",
      value:
        ar !== null ? `avg ${Math.round(ar)} · median ${s.medianReviews}` : null,
      status: ar === null ? "unknown" : ar > 50 ? "pass" : ar > 25 ? "warn" : "fail",
      note: "The course measures this on brand-new sellers (under 500 store ratings) — verify seller age manually.",
    });

    const ab = s.avgBoughtPerMonth;
    checks.push({
      id: "sales",
      name: "Sales Over 50 Units per Month",
      value:
        ab !== null
          ? `avg ${nfInt(ab)}+ per month · median ${nfInt(s.medianBoughtPerMonth)}+`
          : null,
      status: ab === null ? "unknown" : ab >= 50 ? "pass" : ab >= 25 ? "warn" : "fail",
      note:
        s.boughtBadgeCoverage !== null
          ? `Based on Amazon's “bought in past month” badge, shown on ${s.boughtBadgeCoverage}% of listings.`
          : "",
    });

    const pp = s.primePct;
    checks.push({
      id: "fba",
      name: "FBA Coverage on Page 1",
      value: pp !== null ? `${pp}% FBA` : "0% FBA",
      status: pp === null || pp < 50 ? "fail" : pp >= 70 ? "pass" : "warn",
      note: "Proxy until the deep scan finishes — then this becomes the real single-FBA-seller rule (90%+).",
    });

    checks.push(
      {
        id: "dominance",
        name: "Page Dominance: Same Core Product Everywhere",
        value: null,
        status: "manual",
        note: "Eyeball the grid — identical product across page 1 means white label; unique branded packaging everywhere means private label, avoid.",
      },
      {
        id: "newSellers",
        name: "10+ New Sellers on Page 1 (Under 200 Reviews)",
        value: `${s.newSellerCount}/${s.totalListings} listings`,
        status:
          s.newSellerCount >= 10 ? "pass" : s.newSellerCount >= 5 ? "warn" : "fail",
        note: "Proxy: listings with under 200 product reviews. The course's exact rule uses seller storefront ratings (under 500).",
      },
      {
        id: "safety",
        name: "No IP Alerts, Amazon Absent, Stable Keepa History",
        value: null,
        status: "manual",
        note: "Check with Seller Assistant and Keepa before sourcing.",
      },
    );

    return checks;
  }

  function applyDeepScan(checks, summary, details) {
    const branded = details.filter((d) => d.brand);
    const generic = branded.filter(
      (d) => d.brand.trim().toLowerCase() === "generic",
    );
    const bsrs = defined(details.map((d) => d.bsr));
    const fbaCounts = defined(details.map((d) => d.fbaCount));
    const fbaSingle = fbaCounts.filter((n) => n === 1).length;

    const extra = [];

    if (branded.length) {
      const pct = round((100 * generic.length) / branded.length, 1);
      extra.push({
        id: "generic",
        name: "“Generic” Brand Listings",
        value: `${generic.length}/${branded.length} (${pct}%)`,
        status: pct >= 40 ? "pass" : pct >= 20 ? "warn" : "fail",
        note: "Many “Generic” brands signal a white-label-friendly niche. Named brands may still be unregistered white labels — spot-check.",
      });
    }

    if (bsrs.length) {
      const med = Math.round(median(bsrs));
      extra.push({
        id: "bsr",
        name: "BSR Under 20,000 (20k–60k OK for Testing)",
        value: `median ${nf.format(med)} (n=${bsrs.length})`,
        status: med < 20_000 ? "pass" : med <= 60_000 ? "warn" : "fail",
        note: "Main-category Best Sellers Rank from the scanned product pages.",
      });
    }

    const fbaCheck = checks.find((c) => c.id === "fba");
    if (fbaCheck && fbaCounts.length) {
      const pct = round((100 * fbaSingle) / fbaCounts.length, 1);
      fbaCheck.value = `${pct}% single-FBA (n=${fbaCounts.length})`;
      fbaCheck.status = pct >= 90 ? "pass" : pct >= 70 ? "warn" : "fail";
      fbaCheck.note =
        "Counted from each listing's offers panel (first 10 offers). The course wants ~90% of listings to have a single FBA seller.";
    }

    return {
      checks: [...checks, ...extra],
      summary: {
        ...summary,
        deepScanned: details.length,
        genericCount: generic.length,
        fbaScanned: fbaCounts.length,
        fbaSingleCount: fbaSingle,
        medianBsr: bsrs.length ? Math.round(median(bsrs)) : null,
        avgBsr: bsrs.length
          ? Math.round(bsrs.reduce((a, b) => a + b, 0) / bsrs.length)
          : null,
      },
    };
  }

  /* ================= cache (chrome.storage.local, 24h TTL) ================= */

  async function cacheGet(asins) {
    const keys = asins.map((a) => `wls:${a}`);
    try {
      const store = await chrome.storage.local.get(keys);
      const out = new Map();
      const now = Date.now();
      for (const asin of asins) {
        const v = store[`wls:${asin}`];
        if (v && now - v.ts < CACHE_TTL_MS) out.set(asin, v.detail);
      }
      return out;
    } catch {
      return new Map();
    }
  }

  async function cachePut(asin, detail) {
    try {
      await chrome.storage.local.set({
        [`wls:${asin}`]: { ts: Date.now(), detail },
      });
    } catch {
      /* storage full or unavailable — non-fatal */
    }
  }

  /* ================= deep scan engine ================= */

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const state = {
    generation: 0, // bumped on every re-analyze; cancels stale scans
    products: [],
    details: new Map(), // asin -> ProductDetails
    progress: null, // {done,total} | null
    paused: false,
    blocked: false,
    error: null,
    collapsed: localStorage.getItem("wls-collapsed") === "1",
  };

  async function fetchText(url, extraHeaders) {
    const res = await fetch(url, {
      credentials: "include",
      headers: { Accept: "text/html,*/*;q=0.8", ...(extraHeaders || {}) },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  }

  async function deepScan(gen) {
    const asins = state.products.map((p) => p.asin);
    if (!asins.length) return;

    const cached = await cacheGet(asins);
    for (const [asin, detail] of cached) state.details.set(asin, detail);

    const todo = asins.filter((a) => !state.details.has(a));
    state.progress = { done: asins.length - todo.length, total: asins.length };
    render();

    let consecutiveErrors = 0;

    for (const asin of todo) {
      if (gen !== state.generation) return; // page changed — abandon
      while (state.paused) {
        await sleep(500);
        if (gen !== state.generation) return;
      }

      try {
        await sleep(1200 + Math.random() * 1300); // polite pacing
        const html = await fetchText(`${BASE}/dp/${asin}`);
        if (isBlocked(html)) {
          state.blocked = true;
          state.paused = true;
          render();
          continue; // retried after resume (asin stays unscanned this pass)
        }
        const detail = parseProductPage(html, asin);

        try {
          await sleep(500 + Math.random() * 600);
          const offersHtml = await fetchText(
            `${BASE}/gp/product/ajax/aodAjaxMain?asin=${asin}&pc=dp`,
            {
              Referer: `${BASE}/dp/${asin}`,
              "X-Requested-With": "XMLHttpRequest",
            },
          );
          detail.fbaCount = isBlocked(offersHtml) ? null : parseOffers(offersHtml);
        } catch {
          detail.fbaCount = null;
        }

        state.details.set(asin, detail);
        cachePut(asin, detail);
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
      render();
    }

    if (gen === state.generation) {
      state.progress = { done: asins.length, total: asins.length };
      render();
    }
  }

  /* ================= UI: per-listing badges ================= */

  function tag(text, kind, title) {
    const span = document.createElement("span");
    span.className = "wls-tag";
    if (kind) span.dataset.kind = kind;
    if (title) span.title = title;
    span.textContent = text;
    return span;
  }

  function renderBadges(p) {
    if (!p.block || !p.block.isConnected) return;
    let strip = p.block.querySelector(":scope .wls-badges");
    if (!strip) {
      strip = document.createElement("div");
      strip.className = "wls-badges";
      const host =
        p.block.querySelector('[data-cy="title-recipe"]')?.parentElement ||
        p.block;
      host.appendChild(strip);
    }
    strip.textContent = "";

    strip.appendChild(
      isNewSeller(p)
        ? tag("NEW SELLER", "new", "Under 200 reviews — the competition you'd enter against")
        : tag("Established", "old", "200+ reviews"),
    );
    if (p.boughtPastMonth !== null)
      strip.appendChild(tag(`${nf.format(p.boughtPastMonth)}+/mo`, "bought"));

    const d = state.details.get(p.asin);
    if (!d) {
      if (state.progress && state.progress.done < state.progress.total)
        strip.appendChild(tag("scanning…", "pending"));
      return;
    }

    if (d.brand) {
      strip.appendChild(
        d.brand.toLowerCase() === "generic"
          ? tag("Generic", "generic", "Generic brand — white-label friendly")
          : tag(d.brand, "brand"),
      );
    }
    if (d.bsr !== null) {
      const kind = d.bsr < 20_000 ? "bsr-good" : d.bsr <= 60_000 ? "bsr-mid" : "bsr-bad";
      strip.appendChild(
        tag(`BSR ${nf.format(d.bsr)}`, kind, d.bsrCategory ? `in ${d.bsrCategory}` : undefined),
      );
    }
    if (d.fbaCount !== null) {
      strip.appendChild(
        tag(
          d.fbaCount === 1 ? "FBA = 1" : `FBA × ${d.fbaCount}`,
          d.fbaCount === 1 ? "fba-good" : "fba-bad",
          "FBA offers in this listing's offers panel (first 10 offers)",
        ),
      );
    }
  }

  /* ================= UI: floating panel ================= */

  let panel = null;

  function ensurePanel() {
    if (panel && panel.isConnected) return panel;
    panel = document.createElement("aside");
    panel.id = "wls-panel";
    document.documentElement.appendChild(panel);
    return panel;
  }

  const esc = (s) =>
    String(s).replace(/[&<>"]/g, (c) =>
      c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;",
    );

  function metricCard(value, label) {
    return `<div class="wls-metric"><p class="wls-value">${esc(value)}</p><p class="wls-label">${esc(label)}</p></div>`;
  }

  function render() {
    const el = ensurePanel();

    // merge deep-scan details into products for badge rendering
    for (const p of state.products) renderBadges(p);

    if (!state.products.length) {
      el.hidden = true;
      return;
    }
    el.hidden = false;

    const details = [...state.details.values()].filter((d) =>
      state.products.some((p) => p.asin === d.asin),
    );
    let summary = summarize(state.products);
    let checks = buildScorecard(summary);
    if (details.length) {
      const applied = applyDeepScan(checks, summary, details);
      summary = applied.summary;
      checks = applied.checks;
    }
    const s = summary;
    const ns = s.newSellers;
    const keyword =
      new URLSearchParams(location.search).get("k") || document.title;
    const prog = state.progress;
    const scanning = prog && prog.done < prog.total;

    if (state.collapsed) {
      el.innerHTML = `<header class="wls-head wls-collapsed-head"><button class="wls-toggle" type="button">▲ White Label Scout${scanning ? ` · ${prog.done}/${prog.total}` : ""}</button></header>`;
      el.querySelector(".wls-toggle").addEventListener("click", toggleCollapsed);
      return;
    }

    const statusLine = state.blocked
      ? `<p class="wls-status" data-tone="error">Amazon served a bot-check. Wait a few minutes, then resume.</p>`
      : state.error
        ? `<p class="wls-status" data-tone="error">${esc(state.error)}</p>`
        : scanning
          ? `<p class="wls-status">Deep scanning all listings ${prog.done}/${prog.total} (product + offers pages, polite delays)…</p>`
          : prog
            ? `<p class="wls-status" data-tone="ok">Deep scan complete — ${state.details.size ? state.details.size : 0} listings scanned.</p>`
            : "";

    const checksHtml = checks
      .map(
        (c) => `
      <li class="wls-check">
        <span class="wls-badge" data-status="${c.status}">${c.status.toUpperCase()}</span>
        <div>
          <p class="wls-name">${esc(c.name)}${c.value ? `<span class="wls-cv"> · ${esc(c.value)}</span>` : ""}</p>
          ${c.note ? `<p class="wls-note">${esc(c.note)}</p>` : ""}
        </div>
      </li>`,
      )
      .join("");

    el.innerHTML = `
      <header class="wls-head">
        <div>
          <p class="wls-eyebrow">White Label Scout · ${esc(keyword)}</p>
          <p class="wls-sub">${s.totalListings} listings · ${s.organicListings} organic · ${s.sponsoredListings} sponsored</p>
        </div>
        <div class="wls-head-actions">
          ${scanning || state.paused ? `<button class="wls-btn" id="wls-pause" type="button">${state.paused ? "Resume" : "Pause"}</button>` : ""}
          <button class="wls-toggle" type="button">▼</button>
        </div>
      </header>
      ${statusLine}
      ${scanning ? `<div class="wls-progress"><div class="wls-progress-bar" style="width:${Math.round((100 * prog.done) / prog.total)}%"></div></div>` : ""}
      <section>
        <h3 class="wls-h">New Seller Metrics</h3>
        <div class="wls-metrics">
          ${metricCard(`${s.newSellerCount}/${s.totalListings}`, "New sellers (<200 reviews)")}
          ${metricCard(ns.avgPrice !== null ? `$${ns.avgPrice}` : "—", "Avg price")}
          ${metricCard(ns.avgRating !== null ? `${ns.avgRating} ★` : "—", "Avg rating")}
          ${metricCard(ns.avgReviews !== null ? nf.format(Math.round(ns.avgReviews)) : "—", "Avg reviews")}
          ${metricCard(ns.avgBoughtPerMonth !== null ? `${nf.format(ns.avgBoughtPerMonth)}+` : "—", "Avg sold / month")}
          ${metricCard(ns.pctOver10 !== null ? `${ns.pctOver10}%` : "—", "Listings over $10")}
          ${metricCard(`${s.over100BoughtCount}/${s.totalListings}`, "100+ sold/mo (all)")}
          ${
            s.deepScanned !== undefined
              ? metricCard(`${s.genericCount ?? 0}/${s.deepScanned}`, "Generic brand") +
                metricCard(s.avgBsr != null ? nf.format(s.avgBsr) : "—", "Avg BSR") +
                metricCard(s.fbaScanned ? `${s.fbaSingleCount ?? 0}/${s.fbaScanned}` : "—", "Exactly 1 FBA seller")
              : ""
          }
        </div>
      </section>
      <section>
        <h3 class="wls-h">Criteria Scorecard</h3>
        <ul class="wls-scorecard">${checksHtml}</ul>
      </section>`;

    el.querySelector(".wls-toggle").addEventListener("click", toggleCollapsed);
    el.querySelector("#wls-pause")?.addEventListener("click", () => {
      state.paused = !state.paused;
      if (!state.paused) state.blocked = false;
      render();
    });
  }

  function toggleCollapsed() {
    state.collapsed = !state.collapsed;
    localStorage.setItem("wls-collapsed", state.collapsed ? "1" : "0");
    render();
  }

  /* ================= boot & page-change handling ================= */

  function isSearchPage() {
    return (
      /^\/s(\/|$)/.test(location.pathname) &&
      !!document.querySelector('div[data-component-type="s-search-result"]')
    );
  }

  let analyzeTimer = null;

  function analyze() {
    state.generation++;
    const gen = state.generation;
    state.products = collectProducts();
    state.progress = null;
    state.paused = false;
    state.blocked = false;
    state.error = null;
    render();
    if (state.products.length) deepScan(gen); // fully automatic
  }

  function scheduleAnalyze() {
    clearTimeout(analyzeTimer);
    analyzeTimer = setTimeout(() => {
      if (isSearchPage()) analyze();
      else {
        state.generation++; // cancel any running scan
        state.products = [];
        if (panel) panel.hidden = true;
      }
    }, 800);
  }

  // Re-analyze when Amazon swaps results in-place (filters, pagination, SPA nav)
  let lastUrl = location.href;
  setInterval(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      scheduleAnalyze();
    }
  }, 1000);

  const slot = () => document.querySelector(".s-main-slot, .s-result-list");
  const observer = new MutationObserver((muts) => {
    // ignore mutations we caused ourselves (badge strips)
    if (muts.every((m) => m.target.closest && m.target.closest(".wls-badges, #wls-panel")))
      return;
    scheduleAnalyze();
  });

  function attachObserver() {
    const el = slot();
    if (el) observer.observe(el, { childList: true, subtree: false });
  }

  if (isSearchPage()) {
    attachObserver();
    analyze();
  } else {
    // content script matches all of amazon.com; wake up if user navigates to search
    setInterval(() => {
      if (isSearchPage() && !state.products.length) {
        attachObserver();
        analyze();
      }
    }, 1500);
  }
})();
