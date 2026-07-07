# Siri & App Intents (Sprachbefehle)

## What & Why
FoodLoop soll per Siri und über System-App-Intents bedienbar werden, damit Nutzer zentrale Aktionen ohne die App zu öffnen auslösen können: „Hey Siri, starte eine Atemübung", „log mein Frühstück", „mach meinen Check-in", „wie ist mein Score?". Das macht die App systemnah, premium und reduziert Reibung beim täglichen Loop.

## Done looks like
- Nutzer können per Siri (und über die iOS-Kurzbefehle-App / Spotlight) mindestens diese Intents auslösen:
  - „Score abfragen" → Siri spricht/zeigt den aktuellen Biological Score (read-only).
  - „Atemübung starten" → öffnet bzw. startet den Breathwork-/Protokoll-Player.
  - „Check-in starten" → öffnet den täglichen Check-in.
  - „Mahlzeit/Essen loggen" → öffnet den Fuel-Track-Flow zum schnellen Eintragen.
- Aktionen, die Daten verändern (Logging, Check-in), laufen über die bestehenden Context-Logger, sodass der Biological Score danach korrekt live nachgerechnet wird – kein paralleler Schreibpfad.
- Die Intents erscheinen als vorgeschlagene Kurzbefehle in iOS und sind in der App auffindbar (kurze Hinweiszeile/Eintrag, wo Nutzer sie aktivieren/anlernen).
- Funktioniert in einem nativen Dev-/Preview-Build (EAS), nicht nur im Expo-Go-Web-Preview.

## Out of scope
- Android App Actions / Google Assistant (iOS-first; separat planen).
- Komplexe, frei formulierte Sprachdialoge – nur die fest definierten Intents oben.
- Neue Score-Logik oder neue Metriken; Intents nutzen ausschließlich vorhandene Engines/Logger.

## Steps
1. **App-Intents-Fundament** — Einen Weg etablieren, native App Intents in der Expo-App bereitzustellen (Config-Plugin/native Target im Dev-Build), inkl. Eintrag in der iOS-Konfiguration. Dokumentieren, dass dies einen nativen Build erfordert (kein Web-Preview).
2. **Intents definieren & verdrahten** — Die vier Intents (Score abfragen, Atemübung starten, Check-in starten, Essen loggen) implementieren. Schreibende Intents müssen durch die bestehenden Context-Logger laufen, damit der Score live nachgerechnet wird; der Score-Abruf ist read-only.
3. **Deep-Links & Routing** — Intents, die einen Screen brauchen, über das vorhandene expo-router-Schema (`foodloop://`) auf die richtigen Screens leiten (Breathwork/Protokoll, Check-in, Fuel-Track).
4. **Auffindbarkeit & Vorschläge** — Intents als Siri-Vorschläge/Kurzbefehle registrieren und in der App eine knappe Stelle ergänzen, an der Nutzer sie kennenlernen/aktivieren.
5. **Build-Doku aktualisieren** — `EAS_BUILD.md` um die für App Intents nötigen Build-Schritte/Voraussetzungen ergänzen.

## Relevant files
- `artifacts/health-coach/app.json:16-102`
- `artifacts/health-coach/eas.json`
- `artifacts/health-coach/EAS_BUILD.md`
- `artifacts/health-coach/context/FoodLoopContext.tsx:285-300,1178-1276`
- `artifacts/health-coach/app/checkin.tsx`
- `artifacts/health-coach/app/breathwork.tsx`
- `artifacts/health-coach/app/protocol/[id].tsx`
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/lib/scoreEngine.ts`
