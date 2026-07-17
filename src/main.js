/** Boot: analyze the search page and keep up with in-place navigation. */
(() => {
  "use strict";

  const WLS = globalThis.WLS;
  const { state } = WLS;

  function isSearchPage() {
    return (
      /^\/s(\/|$)/.test(location.pathname) &&
      !!document.querySelector('div[data-component-type="s-search-result"]')
    );
  }

  /** Re-parse the page and (re)start the automatic deep scan. */
  function analyze() {
    state.generation++;
    const gen = state.generation;
    state.products = WLS.parse.collectProducts();
    state.progress = null;
    state.paused = false;
    state.blocked = false;
    state.error = null;
    state.celebrated = false;
    WLS.ui.render();
    if (state.products.length) WLS.scan.deepScan(gen); // fully automatic
  }

  let analyzeTimer = null;

  function scheduleAnalyze() {
    clearTimeout(analyzeTimer);
    analyzeTimer = setTimeout(() => {
      if (isSearchPage()) {
        analyze();
      } else {
        state.generation++; // cancel any running scan
        state.products = [];
        WLS.ui.render(); // hides the panel
      }
    }, 800);
  }

  // Re-analyze when the URL changes (filters, pagination, SPA-style nav)
  let lastUrl = location.href;
  setInterval(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      scheduleAnalyze();
    }
  }, 1000);

  // Re-analyze when Amazon swaps the result list in place
  const observer = new MutationObserver((muts) => {
    // ignore mutations we caused ourselves (badge strips, panel)
    if (
      muts.every(
        (m) =>
          m.target.closest && m.target.closest(".wls-badges, #wls-panel"),
      )
    )
      return;
    scheduleAnalyze();
  });

  function attachObserver() {
    const el = document.querySelector(".s-main-slot, .s-result-list");
    if (el) observer.observe(el, { childList: true, subtree: false });
  }

  if (isSearchPage()) {
    attachObserver();
    analyze();
  } else {
    // matched on all of amazon.com; wake up if the user navigates to a search
    setInterval(() => {
      if (isSearchPage() && !state.products.length) {
        attachObserver();
        analyze();
      }
    }, 1500);
  }
})();
