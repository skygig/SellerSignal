/** Per-listing details: Seller Assistant–style card — ASIN / Brand /
 *  Variations / BSR lines with links + copy buttons, FBA / FBM count
 *  pills, and the New Seller chip. */
(() => {
  "use strict";

  const WLS = globalThis.WLS;
  const { nf, state, BASE } = WLS;

  function chip(text, kind, title) {
    const span = document.createElement("span");
    span.className = "wls-tag";
    if (kind) span.dataset.kind = kind;
    if (title) span.title = title;
    span.textContent = text;
    return span;
  }

  /** Tiny copy button that flashes a check mark after copying. */
  function copyBtn(value) {
    const btn = document.createElement("span");
    btn.className = "wls-copy";
    btn.title = "Copy";
    btn.textContent = "⧉";
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      navigator.clipboard?.writeText(value).then(() => {
        btn.textContent = "✓";
        setTimeout(() => {
          btn.textContent = "⧉";
        }, 900);
      });
    });
    return btn;
  }

  /** "Brand: Asgzed" — bold label + value; value becomes a link when
   *  `href` is given, and gets a copy button when `copy` is given. */
  function line(label, value, { kind, title, href, copy } = {}) {
    const p = document.createElement("p");
    p.className = "wls-line";
    const k = document.createElement("span");
    k.className = "wls-lk";
    k.textContent = label;
    const v = document.createElement(href ? "a" : "span");
    v.className = "wls-lv";
    if (href) {
      v.classList.add("wls-link");
      v.href = href;
      v.target = "_blank";
      v.rel = "noopener";
    }
    if (kind) v.dataset.kind = kind;
    if (title) v.title = title;
    v.textContent = value;
    p.append(k, v);
    if (copy) p.appendChild(copyBtn(copy));
    return p;
  }

  /** "#1,613 in Toys & Games" — rank bold black, category a teal link. */
  function bsrLine(d) {
    const p = document.createElement("p");
    p.className = "wls-line";
    const rank = document.createElement("span");
    rank.className = "wls-rank";
    rank.title = "Best Sellers Rank";
    rank.textContent = `#${nf.format(d.bsr)}`;
    p.appendChild(rank);
    if (d.bsrCategory) {
      const inWord = document.createElement("span");
      inWord.className = "wls-in";
      inWord.textContent = "in";
      const cat = document.createElement("a");
      cat.className = "wls-cat";
      cat.href =
        d.bsrCategoryUrl ||
        `${BASE}/s?k=${encodeURIComponent(d.bsrCategory)}`;
      cat.target = "_blank";
      cat.rel = "noopener";
      cat.textContent = d.bsrCategory;
      p.append(inWord, cat);
    }
    return p;
  }

  /** Solid count pills: FBA (orange) and FBM (blue), white text. */
  function pillRow(d) {
    if (d.fbaCount === null && d.fbmCount == null) return null;
    const row = document.createElement("div");
    row.className = "wls-pills";
    if (d.fbaCount !== null) {
      const fba = document.createElement("span");
      fba.className = "wls-pill";
      fba.dataset.kind = "fba";
      fba.title = "FBA offers in this listing's offers panel (first 10 offers)";
      fba.textContent = `FBA: ${d.fbaCount}`;
      row.appendChild(fba);
    }
    if (d.fbmCount != null) {
      const fbm = document.createElement("span");
      fbm.className = "wls-pill";
      fbm.dataset.kind = "fbm";
      fbm.title =
        "Merchant-fulfilled offers (incl. dropshippers) — course red flag when present";
      fbm.textContent = `FBM: ${d.fbmCount}`;
      row.appendChild(fbm);
    }
    return row;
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

  /**
   * Fill a .wls-badges container with the detail card. Shared by the
   * search-page overlays and the product-page card.
   */
  function fillDetailCard(strip, { asin, detail: d, scanning, newSeller }) {
    strip.textContent = "";

    // ASIN always leads the card — links to the product page, copyable.
    strip.appendChild(
      line("ASIN:", asin, {
        kind: "teal",
        href: `${BASE}/dp/${asin}?psc=1`,
        copy: asin,
      }),
    );

    if (d) {
      strip.appendChild(
        line("Brand:", d.brand || "—", {
          kind:
            d.brand && d.brand.toLowerCase() === "generic"
              ? "generic"
              : "teal",
          href: d.brand
            ? `${BASE}/s?k=${encodeURIComponent(d.brand)}`
            : undefined,
          copy: d.brand || undefined,
        }),
      );
      const vars = d.variations ?? 0;
      strip.appendChild(
        line("Variations:", String(vars), {
          kind: vars > 8 ? "bad" : vars >= 5 ? "warn" : undefined,
          title:
            "Child variations on the listing — too many is a beginner trap per the course",
        }),
      );
      if (d.bsr !== null) strip.appendChild(bsrLine(d));
      var pills = pillRow(d);
      if (pills) strip.appendChild(pills);
      else if (scanning) strip.appendChild(chip("checking offers…", "pending"));
      // Amazon omits Date First Available on many listings — line only when found
      if (d.dateFirstAvailable) {
        strip.appendChild(
          line("Listed:", formatListed(d.dateFirstAvailable), {
            title: "Date First Available on the product page",
          }),
        );
      }
    } else if (scanning) {
      strip.appendChild(chip("scanning…", "pending"));
    }

    if (newSeller) {
      const tag = chip(
        "NEW SELLER",
        "new",
        "Under 200 reviews — the competition you'd enter against",
      );
      // Sits on the same row as the FBA / FBM pills when they exist.
      if (pills) pills.appendChild(tag);
      else strip.appendChild(tag);
    }

    strip.hidden = !strip.childElementCount;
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

    fillDetailCard(strip, {
      asin: p.asin,
      detail: state.details.get(p.asin),
      scanning: !!(state.progress && state.progress.done < state.progress.total),
      newSeller: WLS.score.isNewSeller(p),
    });
  }

  WLS.ui = Object.assign(WLS.ui || {}, { renderBadges, fillDetailCard });
})();
