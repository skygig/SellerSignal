/** Per-listing details: BSR / FBA / Brand table + New Seller chip. */
(() => {
  "use strict";

  const WLS = globalThis.WLS;
  const { nf, state } = WLS;

  function chip(text, kind, title) {
    const span = document.createElement("span");
    span.className = "wls-tag";
    if (kind) span.dataset.kind = kind;
    if (title) span.title = title;
    span.textContent = text;
    return span;
  }

  function cell(key, value, kind, title) {
    const pair = document.createElement("div");
    pair.className = "wls-pair";
    const k = document.createElement("span");
    k.className = "wls-k";
    k.textContent = key;
    const v = document.createElement("span");
    v.className = "wls-v";
    if (kind) v.dataset.kind = kind;
    if (title) v.title = title;
    v.textContent = value;
    pair.append(k, v);
    return pair;
  }

  function row(table, key, value, kind, title) {
    const r = document.createElement("div");
    r.className = "wls-row";
    r.appendChild(cell(key, value, kind, title));
    table.appendChild(r);
  }

  /** One row holding two metrics side by side: "FBA 1 | FBM 0". */
  function dualRow(table, a, b) {
    const r = document.createElement("div");
    r.className = "wls-row wls-dual";
    const sep = document.createElement("div");
    sep.className = "wls-sep";
    r.append(cell(...a), sep, cell(...b));
    table.appendChild(r);
  }

  /** "March 12, 2024" -> "Mar 2024 · 16mo" (age helps spot fresh listings). */
  function formatListed(dateStr) {
    const d = new Date(dateStr);
    if (isNaN(d)) return dateStr;
    const months = Math.max(
      0,
      Math.round((Date.now() - d.getTime()) / (30.44 * 24 * 3600 * 1000)),
    );
    const label = d.toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
    });
    return `${label} · ${months}mo`;
  }

  /** Render (or re-render) the details block inside one listing. */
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

    const d = state.details.get(p.asin);

    if (d) {
      const table = document.createElement("div");
      table.className = "wls-table";

      const bsrKind =
        d.bsr === null
          ? null
          : d.bsr < 20_000
            ? "bsr-good"
            : d.bsr <= 60_000
              ? "bsr-mid"
              : "bsr-bad";
      row(
        table,
        "BSR",
        d.bsr !== null ? nf.format(d.bsr) : "—",
        bsrKind,
        d.bsrCategory ? `in ${d.bsrCategory}` : undefined,
      );
      const fbm = d.fbmCount ?? null;
      dualRow(
        table,
        [
          "FBA",
          d.fbaCount !== null ? String(d.fbaCount) : "—",
          d.fbaCount === null ? null : d.fbaCount === 1 ? "fba-good" : "fba-bad",
          "FBA offers in this listing's offers panel (first 10 offers)",
        ],
        [
          "FBM",
          fbm !== null ? String(fbm) : "—",
          fbm === null ? null : fbm === 0 ? "fba-good" : "fba-bad",
          "Merchant-fulfilled offers (incl. dropshippers) — course red flag when present",
        ],
      );
      row(
        table,
        "Brand",
        d.brand || "—",
        d.brand && d.brand.toLowerCase() === "generic" ? "generic" : "brand",
      );
      const vars = d.variations ?? 0;
      row(
        table,
        "Variations",
        String(vars),
        vars > 8 ? "bsr-bad" : vars >= 5 ? "bsr-mid" : null,
        "Child variations on the listing — too many is a beginner trap per the course",
      );
      // Amazon omits Date First Available on many listings — row only when found
      if (d.dateFirstAvailable) {
        row(
          table,
          "Listed",
          formatListed(d.dateFirstAvailable),
          null,
          "Date First Available on the product page",
        );
      }
      strip.appendChild(table);
    } else if (state.progress && state.progress.done < state.progress.total) {
      strip.appendChild(chip("scanning…", "pending"));
    }

    if (WLS.score.isNewSeller(p)) {
      strip.appendChild(
        chip(
          "NEW SELLER",
          "new",
          "Under 200 reviews — the competition you'd enter against",
        ),
      );
    }

    // Don't show an empty card (e.g. established listing, no detail yet)
    strip.hidden = !strip.childElementCount;
  }

  WLS.ui = Object.assign(WLS.ui || {}, { renderBadges });
})();
