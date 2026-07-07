# Coach Chat & Voice sicherstellen

## What & Why
Der Nutzer findet im AI-Coach kein Chat-Eingabefeld und wünscht sich eine Spracheingabe wie bei anderen KI-Tools. Beide Funktionen existieren bereits im Code (`TextInput` „Frag deinen Coach…" + `VoiceCaptureBar` mit Mikrofon und Server-Transkription), sind aber im Web-Preview ausgeblendet bzw. durch Gating schwer auffindbar. Ziel ist, dass Chat-Eingabe und Spracheingabe zuverlässig sichtbar, auffindbar und auf dem nativen Gerät robust nutzbar sind.

## Done looks like
- Das Text-Eingabefeld ist im Coach immer sichtbar und nutzbar (außer bei klar kommuniziertem Tageslimit) — auch beim ersten Öffnen ohne vorheriges Scrollen.
- Die Spracheingabe (Mikrofon) ist auf dem nativen iOS-Gerät klar sichtbar und auffindbar; nach dem Sprechen erscheint der transkribierte Text als Coach-Nachricht.
- Im Web-Preview, wo Audioaufnahme technisch nicht geht, wird statt eines fehlenden Buttons ein dezenter, verständlicher Hinweis gezeigt (kein stilles Verschwinden), sodass klar ist, dass die Funktion auf dem Gerät verfügbar ist.
- Fehlerzustände der Transkription (kein Netz, Server ohne Schlüssel, zu kurz) sind klar und freundlich; nichts schlägt still fehl.
- Bei erreichtem Tageslimit ist verständlich, warum das Eingabefeld deaktiviert ist und wann es zurückgesetzt wird.

## Out of scope
- Neue Coach-Rollen oder Änderungen an der Score-/LLM-Logik.
- Änderungen am 3-Nachrichten-Tageslimit selbst (nur dessen Kommunikation).
- Text-to-Speech/Vorlesen (existiert bereits, bleibt unangetastet).

## Steps
1. **Ursache der fehlenden Sichtbarkeit finden** — Untersuchen, warum der Nutzer kein Eingabefeld sieht (Web-Ausblendung des Mikrofons, Limit-Gating, Layout/KeyboardAvoiding, Onboarding-/Launch-Gate im Web). Den konkreten Auslöser dokumentieren.
2. **Chat-Eingabe absichern** — Sicherstellen, dass die Composer-Leiste mit Textfeld und Senden-Button beim Betreten des Coach-Screens zuverlässig sichtbar und bedienbar ist; bei Tageslimit verständlicher Deaktivierungs-Hinweis.
3. **Voice auffindbar & robust machen** — Mikrofon-Button auf nativem Gerät klar platzieren und beschriften; im Web einen ruhigen „auf dem Gerät verfügbar"-Hinweis statt komplettem Ausblenden; alle Fehler-/Leerzustände der Transkription sauber surfacen.
4. **Verifizieren** — Über Typecheck und sauberes Bundle prüfen (Web-Screenshots sind durch das Launch-Gate unzuverlässig); Voice-Pipeline-Tests grün halten.

## Relevant files
- `artifacts/health-coach/app/(tabs)/coach.tsx:740-869`
- `artifacts/health-coach/components/VoiceCaptureBar.tsx`
- `artifacts/health-coach/hooks/useVoiceRecorder.ts`
- `artifacts/health-coach/lib/voiceTranscribe.ts`
- `artifacts/health-coach/lib/voiceTranscribe.test.ts`
- `artifacts/api-server/src/routes/coach.ts`
