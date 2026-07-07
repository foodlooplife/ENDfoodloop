---
title: Connect & Community zu einem Health-Action-Layer verschmelzen
---
# Connect-Community-Layer

## What & Why
Connect und Community werden zu **einem** System verschmolzen: dem **Connect-Community-Layer**. Heute sind es zwei getrennte Tabs — Connect (Partner/Buchung) und Community (Feed/Challenges). Künftig aktiviert Community Connect statt daneben zu stehen. Die Leitlogik:

**Score → passende Aktivität → passende Menschen → passende Location → Buchung → gemeinsames Erlebnis → Feedback → bessere Matches.**

So wird Connect ein lokaler Handlungs-Layer (warum, was, mit wem, wo, buchen), nicht ein Branchenbuch oder isolierter Feed. Alles bleibt **deterministisch aus den vorhandenen Demo-/Score-Daten** abgeleitet (kein echtes Backend, kein Chat-Server, keine Karten-SDK, keine Zahlungen) und **strikt monochrom (Schwarz-Weiß)**, Apple-Design, deutsche UI — konsistent mit dem Rest der App.

**Zentrale Architektur-Entscheidung:** Der eigenständige Community-Tab entfällt; sein Inhalt (sozialer Beweis, Gruppen, Challenges, Feed) wird in Connect integriert. Die Tab-Leiste reduziert sich von 6 auf 5 Tabs (Heute · Coach · Pillars · Connect · Profil).

## Done looks like
- Der Community-Tab ist verschwunden; sein Inhalt lebt jetzt in Connect.
- Connect öffnet auf **„Für dich"** mit einer großen **„Heute am besten"-Karte** (Today's Best Match): erklärt scoregetrieben, warum genau diese Aktivität heute passt (z. B. „Recovery niedrig → 45-min Mobility um 18:30"), zeigt Partner, Entfernung, freie Plätze, „X aus deiner Community nehmen teil", Buttons **Buchen** und **Buddy einladen**.
- **Recovery-aware Matching:** Menschen/Gruppen werden nach Tageszustand gematcht, nicht nur Standort — High-Performance / Easy / Recovery getrennt; jede Empfehlung erklärt „Warum heute?".
- Connect-Bereiche (als Sub-Tab-Leiste): **Für dich**, **Gruppen** (Run Clubs, Mobility/Recovery Groups, Buddies), **Events** (Heute/Diese Woche/Empfohlen/Freunde dabei/Partner-Events), **Challenges** (mit Partner-/Gruppen-Verknüpfung), **Gebucht** (bestehend).
- **Accountability Buddy:** App schlägt passende Buddys vor (ähnliches Ziel/Level/Standort, opt-in); Nutzer kann „einladen/anfragen" (Demo-Status, persistiert).
- **Feedback Loop:** Nach Event/Buchung fragt die App „passende Intensität? hat die Gruppe geholfen? wieder buchen?"; Antworten persistieren und beeinflussen sichtbar künftige Matches/Partnerqualität.
- Partnerseite zeigt zusätzlich Community-Layer: passende Pillars, typische Score-Trigger, kommende Events/Gruppen, „Wer aus deiner Community geht hin?", Challenge-Verknüpfung, Datenschutz-Hinweis.
- **Privacy-first by default:** niemals HRV/Schlaf/Stress/Ernährung/mentale Daten/Gewicht/Zyklus/Diagnosen öffentlich; nur opt-in zeigt Aktivitätstyp, Teilnahme, relative Fortschritte, Challenge-Fortschritt, selbstgewählte Ziele, Buddy-Matching. Konsistent mit Privacy-Center-Consents.
- Typecheck grün, Metro-Bundle sauber, kein Hue-Leak (Monochrom-Audit).

## Out of scope
- Echtes Messaging/Chat, Push, echtes Buddy-Netzwerk (nur Demo-Status/Anfrage).
- Echte Karten-SDK / Geo (statische „München"-Demo bleibt; Karte nur als Platzhalter-Aktion).
- Echte Zahlungen/Provisionen, Partner-CMS, Coach-Marketplace, Sponsoring (nur Demo-Buchung wie bisher).
- Server/DB — alles bleibt AsyncStorage + seeded Demo-Daten.

## Steps
1. **Datenmodell & Demo-Daten** — Neue Typen und seeded, deterministische Demo-Daten für Gruppen, Events, Buddies und Teilnahme/„wer geht hin" ergänzen; Challenges um Partner-/Kategorie-Verknüpfung erweitern. Privacy-Felder (opt-in) mitmodellieren.
2. **Matching-Engine erweitern** — In der Loop-Match-Logik eine score-/tageszustandsbasierte Aktivitätsempfehlung (Aktivitätstyp + Intensitätsband High/Easy/Recovery) sowie Ranking für Gruppen, Events und Buddys ergänzen, jeweils mit „Warum heute?"-Begründung.
3. **State & Persistenz** — Zentralen Zustand um beigetretene Gruppen, Event-Zusagen, Buddy-Anfragen/-Verbindungen und Event-Feedback erweitern; persistieren/hydrieren wie bestehende Likes/Challenges.
4. **Connect-Hub umbauen** — Connect zum Connect-Community-Hub mit Sub-Tabs Für dich / Gruppen / Events / Challenges / Gebucht; „Heute am besten"-Hero oben; Feed/Challenges aus Community integrieren; neue, rein monochrome UI-Bausteine wiederverwenden/ergänzen.
5. **Tab-Struktur** — Eigenständigen Community-Tab entfernen und Routing/Querparam-Synchronisation auf die neue Connect-Struktur anpassen; sicherstellen, dass keine toten Links auf den alten Tab verbleiben.
6. **Partnerseite + Feedback-Loop** — Partnerprofil um Community-Layer (Trigger, Events, „wer geht hin", Challenge-Link, Datenschutz) erweitern; Rating/Feedback nach Event/Buchung um Intensitäts-/Gruppen-/Wiederbuchen-Fragen erweitern und sichtbar ins Matching zurückführen.
7. **Audit & Verifikation** — Strikt-Monochrom-Audit der berührten Screens, Determinismus prüfen, Typecheck + sauberes Bundle, Privacy-Defaults verifizieren.

## Relevant files
- `artifacts/health-coach/app/(tabs)/discover.tsx`
- `artifacts/health-coach/app/(tabs)/community.tsx`
- `artifacts/health-coach/app/(tabs)/_layout.tsx`
- `artifacts/health-coach/lib/loopMatch.ts`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/components/connect/parts.tsx`
- `artifacts/health-coach/app/partner/[id].tsx`
- `artifacts/health-coach/app/book.tsx`
- `artifacts/health-coach/app/rate.tsx`