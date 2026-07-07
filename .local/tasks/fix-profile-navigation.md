# Fix: Profil-Navigation vom Home-Screen

## What & Why
Der Initialen-Avatar oben rechts im Home-Tab navigiert mit `router.push("/profile")`. Da der Profil-Tab `href: null` hat (hidden tab), löst expo-router diesen Kurzpfad nicht auf — der Druck passiert, aber es öffnet sich nichts. Derselbe Fehler tritt im Coach-Screen auf. Das Profil ist für den Nutzer faktisch unerreichbar außer über den Tab-Direktzugriff.

## Done looks like
- Tippen auf das Avatar/Initialen-Icon oben rechts im Home-Screen öffnet sofort den Profil-Screen
- Tippen auf „Zum Profil" im Coach-Screen öffnet ebenfalls das Profil
- Alle anderen Einstiegspunkte ins Profil funktionieren weiterhin unverändert

## Out of scope
- Umbau der Tab-Struktur oder des Profil-Screens selbst
- Neue Navigation-Patterns außer dem direkten Fix

## Steps
1. **`app/(tabs)/index.tsx` korrigieren** — Den `navigate("/profile")`-Aufruf im Avatar-`onPress` auf `navigate("/(tabs)/profile")` ändern, damit expo-router die Route mit dem vollen Tab-Gruppen-Pfad auflöst (identisch zum funktionierenden Pattern in `shop.tsx`).

2. **`app/(tabs)/coach.tsx` korrigieren** — Den `router.push("/profile" as any)`-Aufruf (Zeile ~619) ebenfalls auf `"/(tabs)/profile"` aktualisieren.

3. **Alle weiteren `/profile`-Vorkommen prüfen** — Gesamte `app/`-Verzeichnisstruktur auf weitere nackte `"/profile"`-Pushes scannen und einheitlich auf `"/(tabs)/profile"` umstellen.

## Relevant files
- `artifacts/health-coach/app/(tabs)/index.tsx:272`
- `artifacts/health-coach/app/(tabs)/coach.tsx`
- `artifacts/health-coach/app/(tabs)/_layout.tsx:212`
- `artifacts/health-coach/app/(tabs)/shop.tsx:302`
