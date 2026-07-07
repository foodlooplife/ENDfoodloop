# Breathwork Phasen-Haptik & Audio-Cues

## What & Why
Der Breathwork-Player bekommt sanfte, phasen-synchrone Sinnesreize, damit Nutzer die Augen schließen können, statt ständig auf den Bildschirm zu schauen: ein leichtes Haptik-Signal bei jedem Phasenwechsel (Einatmen/Halten/Ausatmen) und optionale, dezente Audio-Cues (Ton oder gesprochene Kurzansage) zur Atemführung. Beides ist standardmäßig an, aber pro Kategorie abschaltbar.

## Done looks like
- Bei jedem Phasenwechsel (Einatmen → Halten → Ausatmen → Halten) gibt es ein kurzes, unterschiedlich intensives Haptik-Feedback (z. B. leichter Impact bei Einatmen/Ausatmen-Start, sanftere Selection-Haptik beim Halten) — no-op auf Web
- Optionale Audio-Cues: ein dezenter Ton (oder kurze gesprochene Ansage wie "Einatmen") markiert jeden Phasenwechsel; Lautstärke gering, keine Musik, keine Dauerbeschallung
- Ein Einstellungs-Toggle im Setup-Screen des Breathwork-Players erlaubt getrenntes Ein/Ausschalten von Haptik und Ton, mit sinnvollem Default (beide an)
- Die Einstellung wird persistiert und bei der nächsten Session respektiert
- Läuft eine Session mit deaktivierter Haptik/Audio, bleibt der Rest der Erfahrung unverändert (Orbit-Ring/Kugel-Animation aus der parallelen Visual-Task ist unabhängig davon)
- Reduced-Motion-Nutzer bekommen weiterhin Haptik/Audio-Cues (das sind keine Bewegungsreize, daher nicht von `useReducedMotion` betroffen)
- Kein Sound/Haptik während der Setup- oder Done-Stage, nur während `stage === "running"`

## Out of scope
- Keine Änderungen an der visuellen Orbit-Ring/Kometenkugel-Animation (separate Task)
- Keine Musikbibliothek oder Drittanbieter-Sounds — nur einfache, selbst erzeugte/gebündelte kurze Cue-Sounds
- Keine Sprachsteuerung oder Spracherkennung
- Keine Cross-Screen-Einstellungen (z. B. globale App-weite Sound-Settings) — Scope bleibt der Breathwork-Player

## Steps

1. **Persistierte Einstellungen** — Zwei neue boolesche Präferenzen (`breathworkHapticsEnabled`, `breathworkAudioEnabled`, Default `true`) im `FoodLoopContext`/`Persisted`-Interface ergänzen, analog zu bestehenden Boolean-Preferences. AsyncStorage-Persistenz sicherstellen.

2. **Setup-UI Toggles** — Im Setup-Stage von `breathwork.tsx` zwei kompakte Toggle-Zeilen ergänzen ("Haptik" / "Ton"), monochromes Design konsistent mit bestehenden `Pressable`-Segmenten. Zustand liest/schreibt über den Context.

3. **Phasen-Haptik verdrahten** — Im bestehenden `useEffect`, der bei Phasenwechsel die Kreis-Animation triggert (`prog.phaseIdx`-Wechsel), zusätzlich `expo-haptics` auslösen, wenn `breathworkHapticsEnabled`: unterschiedliche Intensität für Einatmen/Ausatmen-Start (`impactAsync`) vs. Halten (`selectionAsync`). No-op-Fehlerbehandlung wie beim bestehenden `tapFeedback`.

4. **Audio-Cue-Engine** — Kurze, gebündelte Cue-Sounds (z. B. weicher Glockenton, oder kurze gesprochene Wörter "Einatmen"/"Halten"/"Ausatmen") über `expo-av` laden und bei Phasenwechsel abspielen, wenn `breathworkAudioEnabled`. Lautstärke gedämpft (~0.3–0.4). Sound-Objekt sauber pro Cue laden/entladen oder vorab cachen, um Latenz zu vermeiden. Player stumm schalten/stoppen bei Screen-Exit, Pause oder Session-Ende.

5. **Lifecycle & Cleanup** — Sicherstellen, dass Audio-Player und Haptik-Timer bei Unmount, Pause (`running=false`) und Abschluss (`finishEarly`/`save`) sauber gestoppt/aufgeräumt werden, damit kein Ton nach Verlassen des Screens weiterläuft.

6. **Typecheck** — `pnpm --filter @workspace/health-coach run typecheck` ausführen und alle TS-Fehler beheben.

## Relevant files
- `artifacts/health-coach/app/breathwork.tsx`
- `artifacts/health-coach/components/ui.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/package.json`
