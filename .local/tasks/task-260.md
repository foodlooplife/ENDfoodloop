---
title: Ausführliches Onboarding & Profil-Datenmodell
---
# Ausführliches Onboarding & Profil-Datenmodell

## What & Why
FoodLoop hat aktuell nur ein 4-Schritt-Onboarding (Ziel, Datenquellen, Privatsphäre, Baseline). Der Nutzer wünscht ein hochwertiges, mehrstufiges Onboarding im Apple-Stil, das ein vollständiges Gesundheitsprofil erfasst (Körper, Aktivität, Ernährung, Training, Schlaf/Recovery, Mind, Arbeitszeiten/Tagesrhythmus, Wearables, Consent) und daraus ein erstes AI-Health-Profil generiert. Dieses Profil ist die Datengrundlage für die spätere Startseiten-Aufwertung. Alles bleibt deutschsprachig und strikt monochrom (schwarz/weiß), Apple-Design.

## Done looks like
- Beim ersten Start durchläuft der Nutzer einen ruhigen, mehrstufigen Onboarding-Flow mit Fortschrittsanzeige, weichen Übergängen und je einer klaren Hauptaktion pro Schritt.
- Erfasst werden: Begrüßung/Intro, Basisdaten (Name, Geburtsdatum, Geschlecht, Land/Sprache), primäres + sekundäre Ziele (priorisierbar), Körperdaten (Größe, Gewicht, Zielgewicht, optional KFA/Muskelmasse, Verletzungen/Allergien/Unverträglichkeiten mit medizinischem Disclaimer), Aktivitätslevel, Ernährungsprofil (Typ, Mahlzeiten/Tag, Fasten, Koffein, Wasserziel, Vorlieben/No-Gos, Supplemente), Trainingsprofil (Sportarten, Equipment, Häufigkeit, Dauer, Level, Reha), Recovery-Profil (Schlafzeiten, Qualität, Alkohol/Koffein abends), Mind-Profil (Stress/Fokus/Stimmung, Coaching-Stil), Arbeitszeiten/Tagesrhythmus, Wearables/Datenquellen und granularer DSGVO-Consent.
- Sensible Felder sind klar gekennzeichnet und überspringbar; unrealistische Werte werden validiert; alle Eingaben sind später im Profil änderbar.
- Nach dem letzten Schritt erscheint ein hochwertiger „AI-Health-Profil wird erstellt"-Screen (animierter Loop, Pillars verbinden sich), der ein erstes Baseline-Profil + erste Empfehlung zeigt und in die App überleitet.
- Das komplette Profil wird persistent gespeichert und übersteht App-Neustarts; das bestehende Onboarding-Gating und der Reset (Profil → „Demo & Mehr") funktionieren weiter.
- Typecheck grün; Expo-Bundle sauber.

## Out of scope
- Echte Wearable-/Apple-Health-Datensynchronisation (nur Verbindungs-/Auswahl-UI + Consent wie heute; echte Sync ist separate Arbeit).
- Die Startseiten-Neugestaltung selbst (eigene, abhängige Aufgabe) — hier nur das Datenmodell + Onboarding.
- Wetter (eigene Aufgabe).
- Juristisches Verfassen der Datenschutz-/AGB-Texte.

## Steps
1. **Profil-Datenmodell** — Erweitere die Domain-Typen um strukturierte Profil-Sub-Modelle (Basisdaten, Ziele inkl. Priorisierung, Körper-, Ernährungs-, Trainings-, Recovery-, Mind-Profil, Arbeitszeiten, verbundene Geräte, Consent-Settings). Bestehende `UserProfile`-Felder bleiben kompatibel.
2. **Context-Persistenz** — Nimm die neuen Profilbereiche in den zentralen State + AsyncStorage-Persistenz auf, inkl. Migration/Default-Merge für bestehende Nutzer (kein Datenverlust, neue Felder bekommen sinnvolle Defaults).
3. **Mehrstufiger Onboarding-Flow** — Baue das Onboarding als premium-mehrstufige Sequenz mit Fortschritt, animierten Übergängen und wiederverwendbaren Eingabe-Bausteinen (Auswahlkacheln, Slider, Chips, sortierbare Prioritäten) — strikt monochrom, deutsch, mit Validierung, Skip- und Disclaimer-Logik.
4. **AI-Health-Profil-Generierung** — Abschluss-Screen mit animiertem Loop/Pillar-Verbindung, der aus den Eingaben deterministisch erste Baselines + eine erste Empfehlung ableitet und in die App überleitet.
5. **Verifikation** — Typecheck + sauberer Bundle-Start; Onboarding-Reset und Gating prüfen. Hinweis: Screenshots zeigen oft nur das einmalige LaunchSequence-Overlay — über Typecheck + sauberen Bundle verifizieren.

## Architektur-Hinweise
- Strikt monochrom (keine Farbtöne), Apple-Design; nur Reanimated/SVG/gradient/blur (kein Skia).
- Deterministische Demo-Daten bleiben Quelle der Wahrheit; das Onboarding-Profil darf den deterministischen Biological Score nicht heimlich verändern — es liefert Kontext/Defaults, nicht neue Score-Metriken.
- Deutsche UI; sensible Gesundheitsdaten getrennt und consent-gated behandeln.

## Relevant files
- `artifacts/health-coach/app/onboarding.tsx`
- `artifacts/health-coach/app/(tabs)/_layout.tsx`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/components/ui.tsx`
- `artifacts/health-coach/components/Logo.tsx`