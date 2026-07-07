# FoodLoop Travel Mode

## What & Why
Baue einen **Travel Mode**, der den Tagesplan automatisch anpasst, wenn der Nutzer reist: Jetlag-Protokoll, Zeitzonen-/Schlaf-Anpassung, Koffein-/Mahlzeiten-Timing, Hydration, Hotelgym-/Bodyweight-Workout, Recovery- und Schrittziel-Anpassung.

## Done looks like
- Nutzer kann eine Reise anlegen (Zielort/Zeitzonen-Offset, Reisedatum); FoodLoop erzeugt daraus deterministisch einen Reise-Anpassungsplan.
- Ein Travel-Mode-Screen zeigt: Jetlag-/Schlafenszeit-Anpassung, verschobenes Koffeinfenster, angepasstes Meal-Timing, Hydrations- und Recovery-Reminder, ein Hotelgym-/Bodyweight-Workout und ein angepasstes Schrittziel — jeweils mit kurzer Begründung.
- Bei aktivem Travel Mode spiegeln Today/Daily Plan die Reise-Anpassungen wider (z. B. „Du reist morgen nach London — Koffeinfenster, Schlafenszeit und Training angepasst").
- Alles deterministisch aus Zeitzonen-Offset + vorhandenen Demo-Metriken; keine echten Flug-/Karten-/Wetter-Integrationen.
- Travel Mode lässt sich aktivieren/deaktivieren und persistiert über AsyncStorage; Medizin-sichere Formulierungen.

## Out of scope
- Echte Flug-/Kalender-/Maps-Integration, automatische Reise-Erkennung.
- Restaurant-Empfehlungen mit echten Standortdaten (höchstens generische Demo-Hinweise).

## Steps
1. **Reise-Modell & Engine** — Typen für eine Reise (Zeitzonen-Offset, Datum) und eine deterministische Engine, die daraus Schlaf-/Koffein-/Meal-/Hydration-/Workout-/Schritt-Anpassungen ableitet.
2. **Travel-Mode-Screen** — Reise anlegen + Anpassungsplan anzeigen; aktivieren/deaktivieren; Persistenz im Context.
3. **Today/Daily-Plan-Integration** — Bei aktivem Travel Mode die Reise-Anpassungen im Tagesplan einblenden.
4. **Tests** — Deterministische Tests für die Anpassungs-Engine (gleicher Offset+Tag → gleicher Plan; Richtung der Jetlag-Verschiebung korrekt).

## Relevant files
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/recommendations.ts`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
