---
name: Open Food Facts search endpoint
description: Why FoodLoop's nutrition proxy uses search-a-licious for text search but the v2 product API for barcode.
---

For Open Food Facts text search, use the search-a-licious service
(`https://search.openfoodfacts.org/search?q=…`), NOT the legacy
`cgi/search.pl`.

**Why:** `cgi/search.pl` is fast via curl (~0.5s) but pathologically slow over
Node/undici `fetch` (30+s, reliably aborts a 6s timeout) — so the proxy's
search silently returned empty while barcode worked. search-a-licious answers
in ~0.3–0.6s from Node. Response shape differs: results are under `hits` (not
`products`) and `brands` is a string[] (the v2 product API returns it as a
comma string) — normalize before reusing the product mapper.

**How to apply:** Barcode lookups still use the fast `api/v2/product/<code>.json`
endpoint. Only the text-search path needs search-a-licious. USDA FoodData
Central is English-only, so German queries surface OFF results; USDA fills in
generic English foods.
