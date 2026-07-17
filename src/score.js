/**
 * Scoring: market metrics + White Label course-criteria scorecard.
 * Ported from white-label-scout-web/lib/score.ts.
 * (Manual rows — page dominance, IP/Keepa — intentionally omitted.)
 */
(() => {
  "use strict";

  const WLS = globalThis.WLS;
  const { nf } = WLS;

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

  /** New seller proxy: under 200 product reviews (none shown counts as new). */
  const isNewSeller = (p) => p.reviews === null || p.reviews < WLS.NEW_SELLER_REVIEWS;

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
      status:
        ar === null ? "unknown" : ar > 50 ? "pass" : ar > 25 ? "warn" : "fail",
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
      status:
        ab === null ? "unknown" : ab >= 50 ? "pass" : ab >= 25 ? "warn" : "fail",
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

    checks.push({
      id: "newSellers",
      name: "10+ New Sellers on Page 1 (Under 200 Reviews)",
      value: `${s.newSellerCount}/${s.totalListings} listings`,
      status:
        s.newSellerCount >= 10 ? "pass" : s.newSellerCount >= 5 ? "warn" : "fail",
      note: "Proxy: listings with under 200 product reviews. The course's exact rule uses seller storefront ratings (under 500).",
    });

    return checks;
  }

  /** Fold deep-scan details (brand/BSR/FBA) into the checks + summary. */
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

  WLS.score = { isNewSeller, summarize, buildScorecard, applyDeepScan };
})();
