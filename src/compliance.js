/**
 * US compliance mapper: category / keyword / age signals from the product
 * page → certificates and tests the listing likely requires.
 *
 * Verified against CPSC, FDA, and Amazon seller guidance (July 2026) — see
 * COMPLIANCE.md in the repo for the sourced research table. This is an
 * educational guide for product research, not legal advice.
 */
(() => {
  "use strict";

  const WLS = globalThis.WLS;

  /** item(code, note) — code is the cert/test name, note the one-liner. */
  const item = (code, note) => ({ code, note });

  /* ---------- shared cert bundles ---------- */

  const CPSIA_CORE = [
    item(
      "CPC (Children's Product Certificate)",
      "Importer-issued, based on CPSC-accepted lab tests; Amazon requests it for children's categories",
    ),
    item(
      "CPSIA lead limits",
      "≤100 ppm in substrate, ≤90 ppm in paint/surface coatings (16 CFR 1303)",
    ),
    item(
      "CPSIA phthalates",
      "8 phthalates ≤0.1% in plasticized parts, e.g. TPR / PVC (16 CFR 1307)",
    ),
    item(
      "Tracking label",
      "CPSIA §103 permanent batch / date / importer marking on product + packaging",
    ),
  ];

  const TOY_ITEMS = [
    item(
      "ASTM F963-23 toy safety",
      "Full mechanical / flammability / heavy-metals test at a CPSC-accepted lab; Amazon verifies via approved TIC labs, renewed annually",
    ),
    ...CPSIA_CORE,
    item(
      "Small-parts / choking warnings",
      "16 CFR 1500.19 warning for ages 3–6; under-3 toys must pass the small-parts ban (16 CFR 1501)",
    ),
  ];

  /* ---------- rules ---------- */
  /** Each rule: id, title, when(sig) → bool, items[]. Order = display order. */
  const RULES = [
    {
      id: "toy",
      title: "Children's toy",
      when: (s) => s.isToy,
      items: TOY_ITEMS,
    },
    {
      id: "pacifier",
      title: "Pacifier / teether",
      when: (s) => s.has(/pacifier|teether|teething/),
      items: [item("16 CFR 1511", "Pacifier safety standard (guard, nipple pull tests)")],
    },
    {
      id: "rattle",
      title: "Rattle",
      when: (s) => s.has(/\brattle\b/),
      items: [item("16 CFR 1510", "Rattle safety standard (size / end shapes)")],
    },
    {
      id: "sleepwear",
      title: "Children's sleepwear",
      when: (s) =>
        s.isChildrens && s.has(/sleepwear|pajama|pyjama|nightgown|sleep sack|robe/),
      items: [
        item(
          "16 CFR 1615 / 1616",
          "Children's sleepwear flammability (sizes 0–6X / 7–14) — must self-extinguish or be tight-fitting",
        ),
        ...CPSIA_CORE,
      ],
    },
    {
      id: "kids-apparel",
      title: "Children's apparel",
      when: (s) =>
        s.isChildrens &&
        s.inCategory(/clothing|apparel/) &&
        !s.has(/sleepwear|pajama|pyjama/),
      items: [
        item("16 CFR 1610", "General wearing-apparel flammability"),
        ...CPSIA_CORE,
      ],
    },
    {
      id: "adult-apparel",
      title: "Apparel",
      when: (s) => !s.isChildrens && s.inCategory(/clothing|apparel/),
      items: [
        item("16 CFR 1610", "General wearing-apparel flammability"),
        item("GCC", "General Certificate of Conformity (self-issued, based on test report)"),
      ],
    },
    {
      id: "cosmetics",
      title: "Cosmetics (MoCRA)",
      when: (s) =>
        s.inCategory(/beauty|personal care|cosmetic/) ||
        s.has(/lipstick|mascara|serum|moisturizer|lotion|shampoo|conditioner|body wash|skincare|makeup|eyeliner|nail polish|perfume|essential oil/),
      items: [
        item(
          "FDA facility registration (MoCRA)",
          "Manufacturer's facility registered via FDA Cosmetics Direct (FEI number), renewed every 2 years",
        ),
        item(
          "FDA product listing (MoCRA)",
          "Each product + ingredients listed with FDA; mandatory since Jan 2025 — Amazon delists non-compliant brands",
        ),
        item(
          "Ingredient labeling",
          "21 CFR 701 / FPLA-compliant INCI ingredient declaration on label",
        ),
        item(
          "Safety substantiation",
          "MoCRA requires records proving each product is safe as used",
        ),
      ],
    },
    {
      id: "otc",
      title: "OTC drug claims",
      when: (s) =>
        s.has(/\bspf\b|sunscreen|acne treatment|dandruff|antiperspirant|pain relief cream|antiseptic/),
      items: [
        item(
          "FDA OTC drug monograph",
          "SPF / acne / dandruff / antiperspirant products are OTC drugs: FDA drug facility registration + NDC drug listing, Drug Facts label",
        ),
      ],
    },
    {
      id: "supplement",
      title: "Dietary supplement",
      when: (s) =>
        s.inCategory(/vitamins & dietary|supplement/) ||
        (s.has(/\bsupplements?\b|multivitamin|probiotic|omega-3|creatine|melatonin|collagen peptides|softgels|\bcapsules?\b/) &&
          !s.inCategory(/beauty|personal care/)),
      items: [
        item(
          "cGMP 21 CFR 111",
          "Made in a cGMP facility; Amazon requires an accredited third-party GMP cert (NSF/ANSI 455-2, USP, UL, SQF…)",
        ),
        item(
          "Product testing / COA",
          "Amazon requires ISO 17025 lab COA verifying identity, potency, and contaminants",
        ),
        item(
          "FDA food facility registration",
          "Bioterrorism Act registration for the manufacturing facility",
        ),
        item(
          "Supplement Facts label",
          "21 CFR 101.36 label format + structure/function claim disclaimers",
        ),
      ],
    },
    {
      id: "electronics",
      title: "Electronics",
      when: (s) =>
        s.inCategory(/electronics|computers|cell phones/) ||
        s.has(/bluetooth|wi-?fi|wireless charg|\busb\b|rechargeable|\bled\b.*(light|lamp)|smart (watch|plug|bulb)/),
      items: [
        item(
          "FCC Part 15",
          "SDoC for unintentional radiators; FCC ID certification for Bluetooth / Wi-Fi radios",
        ),
      ],
    },
    {
      id: "lithium",
      title: "Lithium battery",
      when: (s) => s.has(/lithium[ -]?(ion|polymer|metal)|li-?po\b|18650|rechargeable batter/),
      items: [
        item("UN 38.3 test summary", "Transport safety test — Amazon requires it for all lithium products"),
        item(
          "UL 1642 / UL 2054 or IEC 62133",
          "Cell / battery-pack safety; Amazon verifies via approved TIC labs since 2026",
        ),
      ],
    },
    {
      id: "buttoncell",
      title: "Button / coin cell",
      when: (s) => s.has(/button cell|coin (cell|battery)|cr20\d{2}|cr16\d{2}|lr44|ag13/),
      items: [
        item(
          "16 CFR 1263 (UL 4200A-23)",
          "Reese's Law: child-resistant battery compartment + ingestion warning labels",
        ),
      ],
    },
    {
      id: "magnets",
      title: "Magnet product",
      when: (s) => s.has(/\bmagnet(ic)?s?\b/) && s.has(/toy|puzzle|stress|fidget|desk|jewelry|building/),
      items: [
        item(
          "16 CFR 1262",
          "Loose/separable magnets that fit the small-parts cylinder must have flux index <50 kG²mm²",
        ),
      ],
    },
    {
      id: "food-contact",
      title: "Food contact",
      when: (s) =>
        s.has(/water bottle|sippy|straw|utensil|cutlery|\bplate\b|lunch box|food storage|baby bottle|feeding|\bmug\b|tumbler/),
      items: [
        item(
          "FDA food-contact materials",
          "21 CFR 174–178 compliant materials (FDA food-grade test report)",
        ),
      ],
    },
  ];

  /* ---------- signal extraction (product page DOM) ---------- */

  function pageSignals(detail) {
    const title = document.getElementById("productTitle")?.textContent || "";
    const crumbs = [
      ...document.querySelectorAll("#wayfinding-breadcrumbs_feature_div a"),
    ]
      .map((a) => a.textContent.trim())
      .join(" › ");
    const category = [crumbs, detail?.bsrCategory || ""].join(" ");
    const detailText = [
      document.getElementById("feature-bullets")?.textContent || "",
      document.getElementById("detailBullets_feature_div")?.textContent || "",
      document.getElementById("prodDetails")?.textContent || "",
      document.getElementById("productDetails_db_sections")?.textContent || "",
      document.getElementById("important-information")?.textContent || "",
    ].join(" ");

    // "Ages: 3 years and up" / "Manufacturer recommended age: 18 months+"
    let minAgeYears = null;
    const am = (detailText + " " + document.body.textContent.slice(0, 40000)).match(
      /(?:Ages?|recommended age)[:\s]+(\d+)\s*(month|year)/i,
    );
    if (am) {
      const n = parseInt(am[1], 10);
      minAgeYears = /month/i.test(am[2]) ? n / 12 : n;
    }

    const hay = `${title} ${category} ${detailText}`.toLowerCase();
    const cat = category.toLowerCase();

    const kidsWords = /\b(kids?|children|child|toddler|baby|infant)\b/.test(hay);
    const isChildrens = (minAgeYears !== null && minAgeYears <= 12) || kidsWords;
    // "for adults" with no kids marketing and no ≤12 age grading is not a
    // children's product (CPSC test is intended-user, not shelf category).
    const adultOnly =
      /for adults?\b/.test(hay) &&
      !kidsWords &&
      (minAgeYears === null || minAgeYears >= 13);
    const isToy =
      !adultOnly &&
      (/toys & games/.test(cat) ||
        (isChildrens &&
          /\b(toy|fidget|squishy|squeeze|plush|stress relief|sensory)\b/.test(hay)));

    return {
      minAgeYears,
      isChildrens,
      isToy,
      has: (re) => re.test(hay),
      inCategory: (re) => re.test(cat),
    };
  }

  /** Assess the current product page → matched cert groups. */
  function assess(detail) {
    const sig = pageSignals(detail);
    const groups = RULES.filter((r) => r.when(sig)).map((r) => ({
      id: r.id,
      title: r.title,
      items: r.items,
    }));
    return { groups, isChildrens: sig.isChildrens, minAgeYears: sig.minAgeYears };
  }

  WLS.compliance = { assess };
})();
