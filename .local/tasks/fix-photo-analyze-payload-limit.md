# Fix Foto-Analyse: Request zu groß

## What & Why
Der `/api/nutrition/photo-analyze`-Endpoint wirft `PayloadTooLargeError` (413) weil `express.json()` in `app.ts` das Standard-Limit von 100 KB hat. Ein einzelnes JPEG als Base64 ist ~350–400 KB — der Server lehnt den Request ab, bevor die OpenAI-Logik läuft. Deshalb sieht der Nutzer „Analyse nicht möglich".

## Done looks like
- Foto aufnehmen → „KI analysieren" tippen → KI analysiert das Bild und gibt Mahlzeit-Items zurück
- Bis zu 5 Fotos (Max ~2 MB Base64) werden korrekt verarbeitet
- Alle anderen Routen bleiben bei ihrem jetzigen 100 KB-Limit

## Out of scope
- Änderungen an der KI-Logik oder dem Prompt
- Kompression auf Client-Seite (aktuell schon JPEG 50% quality)

## Steps
1. **Body-Parser-Limit erhöhen** — In `app.ts` das globale `express.json()` auf `"25mb"` erhöhen. Alternativ: ein separates `express.json({ limit: "25mb" })`-Middleware nur auf der `/nutrition`-Route registrieren, damit andere Routen weiter beim Standard-Limit bleiben. Die Nutrition-Route-Option ist sauberer und gezielter.

2. **Smoke-Test verifizieren** — Kurz prüfen dass die bestehenden Tests (photo-analyze-coverage, photo-analyze-no-leak) weiterhin grün sind und der Server neu startet.

## Relevant files
- `artifacts/api-server/src/app.ts:71`
- `artifacts/api-server/src/routes/nutrition.ts:364-395`
- `artifacts/api-server/src/routes/__tests__/photo-analyze-coverage.test.ts`
