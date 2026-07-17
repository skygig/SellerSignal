/**
 * Core: shared namespace, constants, state, and tiny utilities.
 *
 * MV3 content scripts can't use ES modules, so each src/ file is an IIFE that
 * attaches to the shared `WLS` namespace. Load order (manifest.json):
 *   core → parse → score → cache → badges → panel → scan → main
 */
(() => {
  "use strict";

  const WLS = (globalThis.WLS = globalThis.WLS || {});

  WLS.BASE = "https://www.amazon.com";
  WLS.NEW_SELLER_REVIEWS = 200; // "new seller" proxy: under 200 reviews
  WLS.CACHE_TTL_MS = 24 * 60 * 60 * 1000;

  WLS.nf = new Intl.NumberFormat("en-US");

  WLS.sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /** Escape text for safe interpolation into innerHTML templates. */
  WLS.esc = (s) =>
    String(s).replace(/[&<>"]/g, (c) =>
      c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;",
    );

  let collapsed = false;
  try {
    collapsed = localStorage.getItem("wls-collapsed") === "1";
  } catch {
    /* storage unavailable — default to expanded */
  }

  /** Single mutable app state shared by scan engine and UI. */
  WLS.state = {
    generation: 0, // bumped on every re-analyze; cancels stale scans
    products: [], // parsed listings currently on the page
    details: new Map(), // asin -> { brand, bsr, bsrCategory, fbaCount }
    progress: null, // { done, total } | null
    paused: false,
    blocked: false, // Amazon served a bot-check
    error: null,
    celebrated: false, // confetti fired for this scan
    collapsed,
  };
})();
