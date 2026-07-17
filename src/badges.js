/** Per-listing badge strip: new-seller flag, bought/mo, brand, BSR, FBA. */
(() => {
  "use strict";

  const WLS = globalThis.WLS;
  const { nf, state } = WLS;

  function tag(text, kind, title) {
    const span = document.createElement("span");
    span.className = "wls-tag";
    if (kind) span.dataset.kind = kind;
    if (title) span.title = title;
    span.textContent = text;
    return span;
  }

  /** Render (or re-render) the badge strip inside one listing block. */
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
      WLS.score.isNewSeller(p)
        ? tag(
            "NEW SELLER",
            "new",
            "Under 200 reviews — the competition you'd enter against",
          )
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
      const kind =
        d.bsr < 20_000 ? "bsr-good" : d.bsr <= 60_000 ? "bsr-mid" : "bsr-bad";
      strip.appendChild(
        tag(
          `BSR ${nf.format(d.bsr)}`,
          kind,
          d.bsrCategory ? `in ${d.bsrCategory}` : undefined,
        ),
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

  WLS.ui = Object.assign(WLS.ui || {}, { renderBadges });
})();
