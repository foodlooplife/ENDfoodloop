---
name: Google Maps proxy (Connect "Near You")
description: How FoodLoop serves monochrome maps + geocoding, and the Google Cloud setup it depends on.
---

# Google Maps in FoodLoop

The Connect "In deiner Nähe" map uses **Google Static Maps + Geocoding through a server proxy**, NOT react-native-maps.

**Why static-image-over-overlay instead of react-native-maps:** react-native-maps does not render in Expo Go or the web preview; a static-map `<Image>` with client-drawn pins works in both and naturally satisfies the "key must stay server-side" requirement (an `<Image>` can't attach a bearer token, so the proxy endpoints are intentionally public).

**Contract:** `GET /api/maps/static?center=lat,lng&zoom=&w=&h=&scale=` (pipes a monochrome PNG; styles baked server-side) and `GET /api/maps/geocode?q=` → `{lat,lng,label}`. Key read from `GOOGLE_MAPS_API_KEY` env; returns 503 if missing. Client builds URLs directly against `EXPO_PUBLIC_*` domain (co-located image proxy needs a plain URL, so it does NOT use the OpenAPI-generated client).

**Setup gotcha — the key alone is not enough.** The Google Cloud project must have **Maps Static API** AND **Geocoding API** enabled, or every request returns `REQUEST_DENIED` / HTTP 403 with "This API is not activated on your API project." Diagnose by curling Google directly and reading `status` + `error_message`. The UI degrades gracefully on failure (fallback panel, geocode→null), so a disabled API looks like "map never loads" rather than a crash.
