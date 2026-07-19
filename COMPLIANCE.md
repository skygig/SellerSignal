# US certificates & tests by Amazon category

Research backing `src/compliance.js` (verified July 2026 against CPSC, FDA, and Amazon seller guidance). Educational guide for product research — not legal advice. Requirements below are for the **US market**; Amazon requests documents through **Manage Your Compliance** and, for toys/batteries, verifies via its approved TIC labs (SGS, Intertek, QIMA, etc.).

## Children's products (any product intended primarily for ages ≤12)

Applies on top of any category rules below.

| Requirement | Detail |
|---|---|
| CPC — Children's Product Certificate | Issued by the US importer, based on tests from a CPSC-accepted lab; must accompany shipments and be available to Amazon/customs |
| CPSIA lead | ≤100 ppm in accessible substrate; ≤90 ppm in paint/surface coatings (16 CFR 1303) |
| CPSIA phthalates | DEHP, DBP, BBP, DINP, DIDP, DnOP + 2 more ≤0.1% in plasticized parts (TPR, PVC) — 16 CFR 1307 |
| Tracking label | CPSIA §103: permanent manufacturer/importer, batch, date, location marking on product and packaging |

## Toys (Toys & Games)

| Requirement | Detail |
|---|---|
| ASTM F963-23 | Mandatory toy safety standard (replaced F963-17 in April 2024). Full test at a CPSC-accepted lab. Amazon requires annual re-test/verification through an approved TIC lab that submits results directly to Amazon (2025+ policy) |
| Small parts | Under-3 toys: small-parts ban (16 CFR 1501); ages 3–6: choking warning per 16 CFR 1500.19 |
| Everything in the children's table above | CPC, lead, phthalates, tracking label |

Example — axolotl TPR squishy, "Ages 3+", Toys & Games: CPC + ASTM F963-23 + lead + phthalates (TPR is plasticized) + tracking label + small-parts warning.

## Baby-specific

| Product | Requirement |
|---|---|
| Pacifiers/teethers | 16 CFR 1511 |
| Rattles | 16 CFR 1510 |
| Feeding items (bottles, sippy cups) | FDA food-contact materials (21 CFR 174–178) + children's table |

## Beauty & Personal Care (cosmetics)

| Requirement | Detail |
|---|---|
| FDA facility registration (MoCRA) | Manufacturer's facility registered via FDA Cosmetics Direct with an FEI number; renewed every 2 years |
| FDA product listing (MoCRA) | Every product + ingredient list filed with FDA. Mandatory since Jan 1 2025; Amazon and Walmart actively delist non-compliant brands |
| Ingredient labeling | 21 CFR 701 / FPLA INCI declaration |
| Safety substantiation | MoCRA requires records demonstrating safety |
| OTC crossover | SPF/sunscreen, acne, dandruff, antiperspirant products are OTC **drugs**: FDA drug facility registration, NDC drug listing, Drug Facts label |

## Dietary supplements

| Requirement | Detail |
|---|---|
| cGMP 21 CFR 111 | Amazon requires third-party GMP certification from an accredited body (NSF/ANSI 455-2, NSF/ANSI 173 §8, USP, UL, SQF, SGS, Intertek…) — applies to all supplement categories since Dec 2025 |
| Product testing (COA) | ISO 17025 lab certificate of analysis: identity, potency, contaminants |
| FDA food facility registration | Bioterrorism Act registration |
| Supplement Facts label | 21 CFR 101.36 + structure/function disclaimer |

## Electronics

| Requirement | Detail |
|---|---|
| FCC Part 15 | SDoC for unintentional radiators; FCC ID certification for intentional radiators (Bluetooth, Wi-Fi) |
| Lithium batteries | UN 38.3 test summary (always); UL 1642 (cells) / UL 2054 (packs) or IEC 62133 — Amazon verifies via TIC audit since 2026 |
| Button/coin cells (Reese's Law) | 16 CFR 1263 → ANSI/UL 4200A-23: child-resistant compartment + warning labels. Products since Mar 2024; battery packaging labels since Sep 2024 |

## Magnets

16 CFR 1262 (effective Oct 2022): loose/separable magnets in entertainment, jewelry, stress-relief, or puzzle products that fit the small-parts cylinder must have flux index <50 kG²mm². GCC (adult) or CPC (children's).

## Apparel

| Product | Requirement |
|---|---|
| All apparel | 16 CFR 1610 general flammability + GCC (adult) |
| Children's apparel | + full children's table (CPC etc.) |
| Children's sleepwear (9mo–14) | 16 CFR 1615/1616 flammability — self-extinguishing fabric or tight-fitting |

## Kitchen / food contact

FDA food-contact materials, 21 CFR 174–178 (food-grade test report). LFGB/EU optional extras.

## Cross-category notes

- **GCC** (General Certificate of Conformity): self-issued for *non-children's* products subject to a CPSC rule (magnets, apparel flammability, etc.).
- **California Prop 65**: warning label obligations apply across categories.
- Amazon compliance requests arrive in Seller Central → **Manage Your Compliance**; missing docs lead to delisting.

## Sources

- CPSC: [Toy Safety Business Guidance](https://www.cpsc.gov/Business--Manufacturing/Business-Education/Toy-Safety), [ASTM F963 chart](https://www.cpsc.gov/Business--Manufacturing/Business-Education/Toy-Safety/ASTM-F-963-Chart), [CPC](https://www.cpsc.gov/Business--Manufacturing/Testing-Certification/Childrens-Product-Certificate), [rules requiring third-party testing](https://www.cpsc.gov/Business--Manufacturing/Testing-Certification/Lab-Accreditation/Rules-Requiring-Third-Party-Testing), [CPSIA](https://www.cpsc.gov/Regulations-Laws--Standards/Statutes/The-Consumer-Product-Safety-Improvement-Act), [button cell guidance](https://www.cpsc.gov/Business--Manufacturing/Business-Education/Business-Guidance/Button-Cell-and-Coin-Battery), [children's sleepwear](https://www.cpsc.gov/FAQ/Childrens-Sleepwear)
- eCFR: [16 CFR 1262 (magnets)](https://www.ecfr.gov/current/title-16/chapter-II/subchapter-B/part-1262), [16 CFR 1263 (button cells)](https://www.ecfr.gov/current/title-16/chapter-II/subchapter-B/part-1263), [16 CFR 1615](https://www.ecfr.gov/current/title-16/chapter-II/subchapter-D/part-1615)/[1616](https://www.ecfr.gov/current/title-16/chapter-II/subchapter-D/part-1616), [21 CFR 111](https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-111)
- FDA: [MoCRA overview](https://www.fda.gov/cosmetics/cosmetics-laws-regulations/modernization-cosmetics-regulation-act-2022-mocra), [cosmetic registration & listing](https://www.fda.gov/cosmetics/registration-listing-cosmetic-product-facilities-and-products), [registration guidance](https://www.fda.gov/regulatory-information/search-fda-guidance-documents/guidance-industry-registration-and-listing-cosmetic-product-facilities-and-products)
- UL: [Reese's Law / UL 4200A](https://www.ul.com/resources/reeses-lawul-4200a-standard-safety-products-incorporating-button-batteries-or-coin-cell)
- Amazon policy trackers: [2025 toy testing enforcement](https://amazonsellersappeal.com/amazon-toy-testing-requirements-2025-guide/), [2026 annual TIC testing](https://www.sellify.app/documentation/amazon-toy-compliance-2026-guide-how-to-handle-the-new-annual-tic-testing), [lithium battery requirements](https://www.compliancegate.com/amazon-lithium-batteries-requirements/), [electronics requirements](https://www.compliancegate.com/amazon-electronics-requirements/), [supplement requirements (ANAB)](https://anab.ansi.org/resource/dietary-supplements-seller-requirements/), [MoCRA for Amazon sellers](https://www.ao2management.com/article/mocra-compliance-update-for-amazon-sellers-what-you-need-to-know)
- Intertek: [16 CFR 1262 final rule](https://www.intertek.com/products-retail/insight-bulletins/2022/final-rule-16-cfr-1262-issued/), [Reese's Law](https://www.intertek.com/retail/us-reeses-law-button-cell-coin-battery/)
