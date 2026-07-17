/** Floating panel: New Seller Metrics cards + Criteria Scorecard. */
(() => {
  "use strict";

  const WLS = globalThis.WLS;
  const { nf, esc, state } = WLS;

  let panel = null;

  function ensurePanel() {
    if (panel && panel.isConnected) return panel;
    panel = document.createElement("aside");
    panel.id = "wls-panel";
    document.documentElement.appendChild(panel);
    return panel;
  }

  function metricCard(value, label) {
    return `<div class="wls-metric"><p class="wls-value">${esc(value)}</p><p class="wls-label">${esc(label)}</p></div>`;
  }

  /**
   * Niche verdict once the deep scan is done: PASS when at least 5 of the 7
   * scorecard criteria pass and none fail (warns are acceptable).
   */
  function verdict(checks) {
    const passes = checks.filter((c) => c.status === "pass").length;
    const fails = checks.filter((c) => c.status === "fail").length;
    return passes >= 5 && fails === 0 ? "pass" : null;
  }

  function statusLine(prog, scanning, checks) {
    if (state.blocked)
      return `<p class="wls-status" data-tone="error">Amazon served a bot-check. Wait a few minutes, then resume.</p>`;
    if (state.error)
      return `<p class="wls-status" data-tone="error">${esc(state.error)}</p>`;
    if (scanning)
      return `<p class="wls-status">Deep scanning all listings ${prog.done}/${prog.total} (product + offers pages, 4 in parallel)…</p>`;
    if (prog) {
      const passes = checks.filter((c) => c.status === "pass").length;
      return verdict(checks)
        ? `<p class="wls-status wls-verdict" data-tone="ok" style="margin-bottom: 1rem;">🎉 PASS — ${passes}/${checks.length} criteria passed (${state.details.size} listings scanned).</p>`
        : `<p class="wls-status" data-tone="ok" style="margin-bottom: 1rem;">Deep scan complete — ${state.details.size} listings scanned.</p>`;
    }
    return "";
  }

  function checksHtml(checks) {
    return checks
      .map(
        (c) => `
      <li class="wls-check">
        <span class="wls-badge" data-status="${c.status}">${c.status.toUpperCase()}</span>
        <div>
          <p class="wls-name">${esc(c.name)}${c.value ? `<span class="wls-cv"> · ${esc(c.value)}</span>` : ""}</p>
        </div>
      </li>`,
      )
      .join("");
  }

  function metricsHtml(s) {
    const ns = s.newSellers;
    return [
      metricCard(`${s.newSellerCount}/${s.totalListings}`, "New sellers"),
      metricCard(ns.avgPrice !== null ? `$${ns.avgPrice}` : "—", "Avg price"),
      metricCard(
        ns.avgRating !== null ? `${ns.avgRating} ★` : "—",
        "Avg rating",
      ),
      metricCard(
        ns.avgReviews !== null ? nf.format(Math.round(ns.avgReviews)) : "—",
        "Avg reviews",
      ),
      metricCard(
        ns.avgBoughtPerMonth !== null
          ? `${nf.format(ns.avgBoughtPerMonth)}+`
          : "—",
        "Avg sold / month",
      ),
      metricCard(
        `${s.over100BoughtCount}/${s.totalListings}`,
        "100+ sold/mo (all)",
      ),
      s.deepScanned !== undefined
        ? metricCard(
            `${s.genericCount ?? 0}/${s.deepScanned}`,
            "Generic brand",
          ) +
          metricCard(s.avgBsr != null ? nf.format(s.avgBsr) : "—", "Avg BSR") +
          metricCard(
            s.fbaScanned ? `${s.fbaSingleCount ?? 0}/${s.fbaScanned}` : "—",
            "1 FBA seller",
          )
        : "",
    ].join("");
  }

  /** Full re-render of badges + panel from current state. */
  function render() {
    const el = ensurePanel();

    for (const p of state.products) WLS.ui.renderBadges(p);

    if (!state.products.length) {
      el.hidden = true;
      return;
    }
    el.hidden = false;

    const details = [...state.details.values()].filter((d) =>
      state.products.some((p) => p.asin === d.asin),
    );
    let summary = WLS.score.summarize(state.products);
    let checks = WLS.score.buildScorecard(summary);
    if (details.length) {
      const applied = WLS.score.applyDeepScan(checks, summary, details);
      summary = applied.summary;
      checks = applied.checks;
    }

    const keyword =
      new URLSearchParams(location.search).get("k") || document.title;
    const prog = state.progress;
    const scanning = prog && prog.done < prog.total;

    // Celebrate once per scan when the deep scan lands a passing verdict
    if (
      prog &&
      !scanning &&
      !state.error &&
      !state.celebrated &&
      verdict(checks)
    ) {
      state.celebrated = true;
      WLS.ui.confetti();
    }

    if (state.collapsed) {
      el.innerHTML = `<header class="wls-head wls-collapsed-head"><button class="wls-toggle" type="button"><img src="${chrome.runtime.getURL("sellerSignal.png")}" class="wls-logo-collapsed" alt="Logo"> ▲ SellerSignal${scanning ? ` · ${prog.done}/${prog.total}` : ""}</button></header>`;
      el.querySelector(".wls-toggle").addEventListener(
        "click",
        toggleCollapsed,
      );
      return;
    }

    el.innerHTML = `
      <header class="wls-head">
        <div class="wls-brand-container">
          <img src="${chrome.runtime.getURL("sellerSignal.png")}" class="wls-logo" alt="SellerSignal Logo">
          <div>
            <p class="wls-eyebrow">SellerSignal · ${esc(keyword)}</p>
            <p class="wls-sub">${summary.totalListings} listings · ${summary.organicListings} organic · ${summary.sponsoredListings} sponsored</p>
          </div>
        </div>
        <div class="wls-head-actions">
          ${scanning || state.paused ? `<button class="wls-btn" id="wls-pause" type="button">${state.paused ? "Resume" : "Pause"}</button>` : ""}
          <button class="wls-toggle" type="button">▼</button>
        </div>
      </header>
      ${statusLine(prog, scanning, checks)}
      ${scanning ? `<div class="wls-progress"><div class="wls-progress-bar" style="width:${Math.round((100 * prog.done) / prog.total)}%"></div></div>` : ""}
      <section>
        <h3 class="wls-h">New Seller Metrics</h3>
        <div class="wls-metrics">${metricsHtml(summary)}</div>
      </section>
      <section>
        <h3 class="wls-h" style="margin-top: 1rem;">Criteria Scorecard</h3>
        <ul class="wls-scorecard">${checksHtml(checks)}</ul>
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
    try {
      localStorage.setItem("wls-collapsed", state.collapsed ? "1" : "0");
    } catch {
      /* non-fatal */
    }
    render();
  }

  WLS.ui = Object.assign(WLS.ui || {}, { render });
})();
