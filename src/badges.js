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

  function row(table, key, value, kind, title) {
    const k = document.createElement("span");
    k.className = "wls-k";
    k.textContent = key;
    const v = document.createElement("span");
    v.className = "wls-v";
    if (kind) v.dataset.kind = kind;
    if (title) v.title = title;
    v.textContent = value;
    table.append(k, v);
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
      row(
        table,
        "FBA",
        d.fbaCount !== null ? String(d.fbaCount) : "—",
        d.fbaCount === null ? null : d.fbaCount === 1 ? "fba-good" : "fba-bad",
        "FBA offers in this listing's offers panel (first 10 offers)",
      );
      row(
        table,
        "Brand",
        d.brand || "—",
        d.brand && d.brand.toLowerCase() === "generic" ? "generic" : "brand",
      );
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
  }

  WLS.ui = Object.assign(WLS.ui || {}, { renderBadges });
})();
