/**
 * Background service worker: fetches FBA fee estimates from Seller Central's
 * public Revenue Calculator APIs. Runs here because content scripts can't
 * make cross-origin calls to sellercentral.amazon.com; the fetch rides on
 * the user's own Seller Central session cookies (credentials: "include").
 */
"use strict";

const SC = "https://sellercentral.amazon.com";

async function fetchJson(url, init) {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Step 1: product match — returns size/weight/product-group for the ASIN. */
async function productMatch(asin) {
  const json = await fetchJson(
    `${SC}/rcpublic/productmatch?searchKey=${encodeURIComponent(asin)}&countryCode=US&locale=en-US`,
    {
      credentials: "include",
      headers: { accept: "application/json" },
    },
  );
  if (!json.succeed) throw new Error("Revenue Calculator rejected the lookup");
  const products = [
    ...(json.data?.otherProducts?.products || []),
    ...(json.data?.myProducts?.products || []),
  ];
  const p = products.find((x) => x.asin === asin) || products[0];
  if (!p) throw new Error("ASIN not found in the Revenue Calculator");
  return p;
}

/** Step 2: fee estimate for the matched product at the given price. */
async function getFees(asin, priceStr) {
  const p = await productMatch(asin);
  const body = {
    countryCode: "US",
    itemInfo: {
      asin,
      glProductGroupName: p.gl || "",
      packageLength: String(p.length ?? 0),
      packageWidth: String(p.width ?? 0),
      packageHeight: String(p.height ?? 0),
      dimensionUnit: p.dimensionUnit || "",
      packageWeight: String(p.weight ?? 0),
      weightUnit: p.weightUnit || "",
      afnPriceStr: priceStr,
      mfnPriceStr: priceStr,
      mfnShippingPriceStr: "0",
      currency: "USD",
      isNewDefined: false,
    },
    programIdList: ["Core#0", "MFN#1"],
    programParamMap: {
      "Core#0": {
        inboundingFeeParam: {
          regionLocationsMap: { West: 1 },
          serviceOption: "Premium",
          unitToInbound: 1,
        },
      },
    },
  };
  const json = await fetchJson(`${SC}/rcpublic/getfees?countryCode=US&locale=en-US`, {
    method: "POST",
    credentials: "include",
    headers: {
      accept: "application/json",
      "content-type": "application/json; charset=UTF-8",
      "anti-csrftoken-a2z": "",
    },
    body: JSON.stringify(body),
  });
  if (!json.succeed) throw new Error("Fee estimate request was rejected");
  return { product: p, fees: json.data };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type !== "wls-get-fees") return;
  getFees(msg.asin, msg.price)
    .then((data) => sendResponse({ ok: true, data }))
    .catch((e) =>
      sendResponse({ ok: false, error: (e && e.message) || String(e) }),
    );
  return true; // keep the message channel open for the async response
});
