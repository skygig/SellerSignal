/**
 * Parsing: live search-page DOM, product pages, and offers panels.
 * Ported from white-label-scout-web/lib/amazon.ts (selectors unchanged).
 */
(() => {
  "use strict";

  const WLS = globalThis.WLS;

  /** Parse every search-result block on the current page. */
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

  /** "1K+" → 1000, "2.5M" → 2500000, "," → null. */
  function parseCompactNumber(text) {
    const m = text.match(/(\d[\d,]*(?:\.\d+)?)\s*(K|M)?\+?/i);
    if (!m) return null;
    let n = parseFloat(m[1].replace(/,/g, ""));
    const unit = (m[2] || "").toUpperCase();
    if (unit === "K") n *= 1_000;
    else if (unit === "M") n *= 1_000_000;
    return Math.round(n);
  }

  /** Extract brand + BSR from a fetched /dp/ product page. */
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
    let bsrCategoryUrl = null;
    const text = doc.body?.textContent || "";
    const m = text.match(
      /Best Sellers Rank[:\s#]*(\d[\d,]*)\s+in\s+([A-Za-z&'’,\- ]+)/,
    );
    if (m) {
      bsr = parseInt(m[1].replace(/,/g, ""), 10);
      bsrCategory = m[2].trim();
      // The rank section links its category to the Best Sellers node
      // ("See Top 100 in Toys & Games") — capture it for the overlay.
      for (const a of doc.querySelectorAll('a[href*="/gp/bestsellers/"]')) {
        const label = a.textContent?.trim() || "";
        if (label.includes(bsrCategory) || /^See Top/i.test(label)) {
          try {
            bsrCategoryUrl = new URL(a.getAttribute("href"), WLS.BASE).href;
          } catch {
            /* malformed href — overlay falls back to a search link */
          }
          break;
        }
      }
    }

    // "Date First Available : March 12, 2024" (tolerates the RTL/LTR marks
    // Amazon inserts between label and value)
    let dateFirstAvailable = null;
    const dm = text.match(
      /Date First Available[^A-Za-z]*([A-Z][a-z]+ \d{1,2}, \d{4})/,
    );
    if (dm) dateFirstAvailable = dm[1];

    // Variation count: prefer the twister init JSON (one key per child ASIN),
    // fall back to twister <li data-defaultasin> nodes. No twister data at
    // all means a standalone listing — reported as 0 variations.
    let variations = null;
    const vm = html.match(/"dimensionValuesDisplayData"\s*:\s*(\{.*?\})/);
    if (vm) {
      try {
        variations = Object.keys(JSON.parse(vm[1])).length;
      } catch {
        /* malformed inline JSON — fall through to the DOM */
      }
    }
    if (variations === null) {
      variations = doc.querySelectorAll("li[data-defaultasin]").length;
    }

    return {
      asin,
      brand,
      bsr,
      bsrCategory,
      bsrCategoryUrl,
      dateFirstAvailable,
      variations,
      fbaCount: null,
      fbmCount: null,
    };
  }

  /**
   * Count offers in an All Offers Display (AOD) ajax response by fulfilment:
   * FBA = "Ships from" Amazon; FBM = any other ships-from (merchant-fulfilled,
   * incl. dropshippers — a course red flag). Returns null when no offer
   * carries ships-from data, so absence of data is never reported as zeros.
   */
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
    return withShipsFrom ? { fba, fbm: withShipsFrom - fba } : null;
  }

  /** Detect Amazon's captcha / bot-check interstitials. */
  function isBlocked(html) {
    return (
      html.includes("api-services-support@amazon.com") ||
      html.includes("Type the characters you see in this image") ||
      html.includes("Enter the characters you see below") ||
      html.includes("/errors/validateCaptcha") ||
      (html.includes(">Continue shopping<") && !html.includes("dp-container"))
    );
  }

  WLS.parse = {
    collectProducts,
    parseResultBlock,
    parseCompactNumber,
    parseProductPage,
    parseOffers,
    isBlocked,
  };
})();
