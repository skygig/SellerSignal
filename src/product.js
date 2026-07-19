/**
 * Product-page mode: on /dp/{ASIN} pages, show the same detail card as the
 * search overlays, mounted directly below the price block. The page DOM
 * already holds brand / BSR / variations, so only the offers panel (FBA /
 * FBM counts) needs a fetch.
 */
(() => {
  "use strict";

  const WLS = globalThis.WLS;
  const { BASE } = WLS;

  const asinFromUrl = () => {
    const m = location.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i);
    return m ? m[1].toUpperCase() : null;
  };

  const isProductPage = () =>
    !!asinFromUrl() && !!document.querySelector("#dp, #ppd, #centerCol");

  /** "85 ratings" next to the stars — the new-seller proxy input. */
  function reviewCount() {
    const t =
      document.querySelector("#acrCustomerReviewText")?.textContent || "";
    const m = t.match(/\d[\d,]*/);
    return m ? parseInt(m[0].replace(/,/g, ""), 10) : null;
  }

  /** Mount below the price / list-price block, with fallbacks. */
  function mountAnchor() {
    for (const sel of [
      "#corePriceDisplay_desktop_feature_div",
      "#corePrice_feature_div",
      "#apex_desktop",
      "#title_feature_div",
    ]) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    return null;
  }

  function ensureCard() {
    let card = document.getElementById("wls-dp-card");
    if (card && card.isConnected) return card;
    const anchor = mountAnchor();
    if (!anchor) return null;
    card = document.createElement("div");
    card.id = "wls-dp-card";
    card.className = "wls-badges";
    anchor.insertAdjacentElement("afterend", card);
    return card;
  }

  async function fetchOffers(asin) {
    const res = await fetch(
      `${BASE}/gp/product/ajax/aodAjaxMain?asin=${asin}&pc=dp`,
      {
        credentials: "include",
        headers: {
          Accept: "text/html,*/*;q=0.8",
          Referer: `${BASE}/dp/${asin}`,
          "X-Requested-With": "XMLHttpRequest",
        },
      },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    return WLS.parse.isBlocked(html) ? null : WLS.parse.parseOffers(html);
  }

  /* ---------- FBA fees (Seller Central Revenue Calculator) ---------- */

  const FEE_LABELS = {
    ReferralFee: "Referral fee",
    FulfillmentFee: "FBA fulfillment",
    FBAInboundConvenienceFee: "Inbound convenience",
    FBARemovalFee: "Removal (per unit)",
    FBADisposalFee: "Disposal (per unit)",
    LabelingFee: "Labeling (prep)",
    PolybaggingFee: "Polybagging (prep)",
    BubblewrapFee: "Bubble wrap (prep)",
    TapingFee: "Taping (prep)",
    OpaqueBaggingFee: "Opaque bagging (prep)",
    VariableClosingFee: "Variable closing",
    FixedClosingFee: "Fixed closing",
    DigitalServicesFee: "Digital services",
    PanAmericasChargebackFee: "Pan-Americas chargeback",
  };

  const money = (n) => `$${n.toFixed(2)}`;
  const feeVal = (f) => f?.total?.amount ?? f?.feeAmount?.amount ?? 0;

  /** Listed price on the page — feeds afnPriceStr. */
  function pagePrice() {
    for (const sel of [
      "#corePriceDisplay_desktop_feature_div .a-price .a-offscreen",
      "#corePrice_feature_div .a-offscreen",
      "#centerCol .a-price .a-offscreen",
    ]) {
      const t = document.querySelector(sel)?.textContent || "";
      const m = t.match(/[\d,]+\.?\d*/);
      if (m) return m[0].replace(/,/g, "");
    }
    return "0";
  }

  function feeRow(label, amount, cls) {
    const row = document.createElement("div");
    row.className = `wls-fee-row${cls ? ` ${cls}` : ""}`;
    row.style.marginBottom = "3px";
    const k = document.createElement("span");
    k.className = "wls-fee-k";
    k.textContent = label;
    const v = document.createElement("span");
    v.className = "wls-fee-v";
    v.textContent = amount;
    row.append(k, v);
    return row;
  }

  /** Render the Core (FBA) fee breakdown into the container. */
  function renderFees(box, data, price) {
    box.textContent = "";
    const core = data.fees?.programFeeResultMap?.["Core#0"];
    if (!core) {
      box.appendChild(feeRow("No FBA fee data returned", "", "wls-fee-err"));
      return;
    }
    const other = core.otherFeeInfoMap || {};
    const referral = feeVal(other.ReferralFee);
    const fulfillment = feeVal(other.FulfillmentFee);

    box.appendChild(feeRow("Referral fee", money(referral), "wls-fee-main"));
    box.appendChild(
      feeRow("FBA fulfillment", money(fulfillment), "wls-fee-main"),
    );
    const storage = feeVal(core.perUnitNonPeakStorageFee);
    if (storage > 0)
      box.appendChild(feeRow("Storage / unit / mo", money(storage)));
    const peak = feeVal(core.perUnitPeakStorageFee);
    if (peak > 0)
      box.appendChild(feeRow("Storage / unit / mo (peak)", money(peak)));

    const total = referral + fulfillment;
    box.appendChild(
      feeRow("Total (referral + FBA)", money(total), "wls-fee-total"),
    );

    // Cost of goods sold — user input, drives the profit math below.
    const cogsRow = document.createElement("div");
    cogsRow.className = "wls-fee-row wls-cogs";
    cogsRow.style.marginBottom = "2px";
    const cogsLabel = document.createElement("span");
    cogsLabel.className = "wls-fee-k";
    cogsLabel.textContent = "Cost of goods sold";
    const cogsWrap = document.createElement("span");
    cogsWrap.className = "wls-cogs-in";
    const dollar = document.createElement("span");
    dollar.textContent = "$";
    const cogsInput = document.createElement("input");
    cogsInput.type = "number";
    cogsInput.min = "0";
    cogsInput.step = "0.01";
    cogsInput.placeholder = "0.00";
    cogsWrap.append(dollar, cogsInput);
    cogsRow.append(cogsLabel, cogsWrap);
    box.appendChild(cogsRow);

    const priceNum = parseFloat(price) || 0;
    const cpuRow = feeRow("Cost per unit", money(total), "wls-fee-calc");
    const profitRow = feeRow(
      priceNum > 0 ? `Net profit (at ${money(priceNum)})` : "Net profit",
      "—",
      "wls-fee-calc",
    );
    const marginRow = feeRow("Net margin", "—", "wls-fee-calc");
    box.append(cpuRow, profitRow, marginRow);

    const recalc = () => {
      const cogs = parseFloat(cogsInput.value) || 0;
      const cpu = total + cogs;
      cpuRow.querySelector(".wls-fee-v").textContent = money(cpu);
      const profit = priceNum - cpu;
      const tone = profit > 0 ? "pos" : "neg";
      profitRow.querySelector(".wls-fee-v").textContent = money(profit);
      profitRow.dataset.tone = tone;
      if (priceNum > 0) {
        marginRow.querySelector(".wls-fee-v").textContent =
          `${((profit / priceNum) * 100).toFixed(1)}%`;
        marginRow.dataset.tone = tone;
      }
    };
    cogsInput.addEventListener("input", recalc);
    recalc();

    // Everything else the calculator priced above zero (prep, removal, …),
    // tucked into a collapsed dropdown.
    const rest = Object.entries(other)
      .filter(([id]) => id !== "ReferralFee" && id !== "FulfillmentFee")
      .map(([id, f]) => [id, feeVal(f)])
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1]);
    if (rest.length) {
      const det = document.createElement("details");
      det.className = "wls-fee-more";
      const sum = document.createElement("summary");
      sum.textContent = `Other costs (if used) · ${rest.length}`;
      det.appendChild(sum);
      const list = document.createElement("div");
      list.className = "wls-fee-list";
      for (const [id, v] of rest)
        list.appendChild(feeRow(FEE_LABELS[id] || id, money(v)));
      det.appendChild(list);
      box.appendChild(det);
    }
  }

  /** "Get FBA fees" button + result area at the bottom of the card. */
  function ensureFeesUI(card, asin) {
    card.querySelector(".wls-fees")?.remove();
    const wrap = document.createElement("div");
    wrap.className = "wls-fees";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "wls-btn wls-fees-btn";
    btn.textContent = "Get FBA fees";
    wrap.appendChild(btn);
    card.appendChild(wrap);

    btn.addEventListener("click", () => {
      btn.disabled = true;
      btn.textContent = "Fetching fees…";
      const price = pagePrice();
      chrome.runtime.sendMessage(
        { type: "wls-get-fees", asin, price },
        (res) => {
          const box = document.createElement("div");
          box.className = "wls-fee-list";
          if (chrome.runtime.lastError || !res || !res.ok) {
            btn.disabled = false;
            btn.textContent = "Get FBA fees";
            const err = document.createElement("p");
            err.className = "wls-fee-err";
            err.textContent = `Couldn't fetch fees${res?.error ? ` — ${res.error}` : ""}. Open the Revenue Calculator once (sellercentral.amazon.com/revcalpublic), then retry.`;
            wrap.appendChild(err);
            return;
          }
          btn.remove();
          renderFees(box, res.data, price);
          wrap.appendChild(box);
        },
      );
    });
  }

  /* ---------- certificates & tests (below FBA / FBM pills) ---------- */

  function renderCompliance(card, detail) {
    card.querySelector(".wls-comp")?.remove();
    const { groups } = WLS.compliance.assess(detail);

    // Collapsed by default (like the fee panel's "Other costs" drawer).
    const wrap = document.createElement("details");
    wrap.className = "wls-comp";
    const summary = document.createElement("summary");
    const count = new Set(groups.flatMap((g) => g.items.map((i) => i.code)))
      .size;
    summary.textContent = `Certificates & tests required (US)${count ? ` · ${count}` : ""}`;
    wrap.appendChild(summary);

    const box = document.createElement("div");
    box.className = "wls-comp-body";
    wrap.appendChild(box);

    if (!groups.length) {
      const none = document.createElement("p");
      none.className = "wls-comp-note";
      none.textContent =
        "No specific US certificate mapped for this category — check Amazon's Manage Your Compliance for listing-level requests.";
      box.appendChild(none);
    } else {
      // De-dupe items that appear in several matched groups (e.g. CPC)
      const seen = new Set();
      for (const g of groups) {
        for (const it of g.items) {
          if (seen.has(it.code)) continue;
          seen.add(it.code);
          const row = document.createElement("div");
          row.className = "wls-comp-row";
          const name = document.createElement("span");
          name.className = "wls-comp-code";
          name.textContent = it.code;
          const note = document.createElement("span");
          note.className = "wls-comp-note";
          note.textContent = it.note;
          row.append(name, note);
          box.appendChild(row);
        }
      }
      const why = document.createElement("p");
      why.className = "wls-comp-why";
      why.textContent = `Matched: ${groups.map((g) => g.title).join(" · ")}`;
      box.appendChild(why);
    }

    const disc = document.createElement("p");
    disc.className = "wls-comp-disc";
    disc.textContent =
      "Guide only — confirm with a CPSC-accepted / ISO 17025 lab before ordering inventory.";
    box.appendChild(disc);

    // "Below the FBA and FBM count": right after the pills row when present.
    const pills = card.querySelector(".wls-pills");
    if (pills) pills.after(wrap);
    else card.appendChild(wrap);
  }

  let currentAsin = null;

  async function run() {
    const asin = asinFromUrl();
    if (!asin || asin === currentAsin) return;
    currentAsin = asin;

    const card = ensureCard();
    if (!card) {
      currentAsin = null; // DOM not ready yet — retry on next tick
      return;
    }

    const newSeller = WLS.score.isNewSeller({ reviews: reviewCount() });

    let detail = (await WLS.cache.getMany([asin])).get(asin) || null;

    if (!detail || detail.fbaCount === null) {
      // The live DOM is the product page — parse it directly, no refetch.
      detail = WLS.parse.parseProductPage(
        document.documentElement.outerHTML,
        asin,
      );
      if (asin !== currentAsin) return;
      WLS.ui.fillDetailCard(card, { asin, detail, scanning: true, newSeller });

      try {
        const offers = await fetchOffers(asin);
        detail.fbaCount = offers ? offers.fba : null;
        detail.fbmCount = offers ? offers.fbm : null;
      } catch {
        detail.fbaCount = null;
        detail.fbmCount = null;
      }
      WLS.cache.put(asin, detail);
    }

    if (asin !== currentAsin) return;
    WLS.ui.fillDetailCard(card, { asin, detail, scanning: false, newSeller });
    renderCompliance(card, detail);
    ensureFeesUI(card, asin);
  }

  if (isProductPage()) run();

  // Variation clicks swap the URL to the child ASIN without a reload —
  // poll for URL changes and re-run for the new ASIN.
  setInterval(() => {
    if (isProductPage()) run();
    else currentAsin = null;
  }, 1200);
})();
