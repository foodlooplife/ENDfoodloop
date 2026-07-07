# ARKit Face Scan → Digital Twin

## What & Why
Nutzer können ihr echtes Gesicht per ARKit TrueDepth-Kamera (Face ID-fähige iPhones) einscannen. Das resultierende 3D-Gesichtsnetz wird auf den Hologramm-Körper im Digital Twin Tab gesetzt, sodass der Zwilling das eigene Gesicht trägt — transluzent blau im bestehenden Hologramm-Stil.

## Done looks like
- Im Digital Twin Tab gibt es einen „Gesicht scannen"-Einstiegspunkt (Button oder leerer Kopfbereich)
- Ein nativer Scan-Screen öffnet sich: Kamera-Preview mit ARKit Face Tracking — das erkannte Gesichtsnetz wird live als Drahtgitter-Overlay visualisiert
- Ein „Aufnehmen"-Button friert das Netz ein und speichert es in AsyncStorage
- Der Digital Twin zeigt ab sofort das personalisierte 3D-Gesicht (same transluzenter Hologramm-Shader wie der Body)
- Auf Geräten ohne TrueDepth-Kamera (kein Face ID) erscheint ein erklärender Hinweis, der Feature gracefully überspringt
- Das Feature funktioniert nur nach EAS-Build (expo-go nicht unterstützt) — ein entsprechender Hinweis erscheint im Dev-Modus

## Out of scope
- Android-Support (ARKit ist iOS-only)
- Facial expression tracking / Live-Animation des Gesichts
- Upload in die Cloud / server-seitige Speicherung
- Kombination mit Option A (Ready Player Me / Avaturn)
- Haare, Bart oder Hautfarbe-Anpassungen

## Steps

1. **Expo Config Plugin `withARKitFaceScan`** — Neues Plugin in `artifacts/health-coach/plugins/withARKitFaceScan.ts`. Fügt `NSCameraUsageDescription` und `NSFaceIDUsageDescription` in `ios.infoPlist` ein. Aktiviert `ARFaceTracking` capability. Wird in `app.json` unter `plugins` registriert.

2. **Natives Swift-Modul `ARFaceScanModule`** — Swift-Datei in `artifacts/health-coach/modules/ARFaceScan/`. Exponiert `checkSupport(): boolean` (prüft `ARFaceTrackingConfiguration.isSupported`), `startScan()` (öffnet ARSession mit `ARFaceTrackingConfiguration`), `stopScan()` und einen Callback `onFaceMesh(data)` der das serialisierte Mesh übergibt: `{ vertices: number[], indices: number[], uvs: number[] }` aus `ARFaceAnchor.geometry`. Expo Modules API (`ExpoModule`) als Bridge verwenden, kein altes React Native Bridge Pattern.

3. **`FaceScanScreen` — nativer Scan-UI** — Neuer Screen `artifacts/health-coach/app/face-scan.tsx` (Modal-Route). Zeigt `GLView` oder `Camera`-Preview mit ARKit-Session. Rendert das Live-Gesichtsnetz als weißes Drahtgitter-Overlay (THREE.WireframeGeometry über das laufende ARFaceAnchor-Mesh). Enthält Capture-Button, Cancel-Button und Fortschrittsindikator. Nach Capture: Netz in AsyncStorage unter Schlüssel `fl_face_mesh_v1` persistieren, zurück zur Twin-Tab navigieren.

4. **Einstiegspunkt im Twin Tab** — In `app/(tabs)/twin.tsx` (Übersicht-Subtab, nahe Kopfbereich): Wenn kein Mesh gespeichert → kleinen „Gesicht hinzufügen"-Button/Chip anzeigen. Wenn Mesh vorhanden → Chip „Gesicht zurücksetzen". Navigiert zu `face-scan` Modal. Gerät ohne TrueDepth → Sheet mit Erklärung statt Navigation.

5. **Gesichtsnetz in `DigitalTwinBody3D.tsx` einbauen** — Beim Initialisieren: Mesh aus AsyncStorage laden. Aus `vertices` / `indices` / `uvs` ein `THREE.BufferGeometry` erstellen. Als separates Mesh an den Kopf-Ankerpunkt des Body-Modells hängen (Y-Position kalibriert zur baked Body-Geometrie). Denselben `makeHologramMaterial`-Shader anwenden wie der Body — der Kopf sieht wie ein nahtloser Teil des Hologramms aus. Bei fehlendem Mesh: generischer Kugelkopf-Platzhalter (bestehende Body-Geometrie, kein sichtbarer Bruch).

6. **Dev-Mode-Guard & Fallbacks** — Zur Laufzeit: `Constants.appOwnership === 'expo'` → Toast „Face Scan nur im nativen Build verfügbar". Kein TrueDepth → erklärenden Alert zeigen. ARSession-Fehler → `onFaceMesh` nicht aufgerufen, Fehler-State in Screen anzeigen.

## Relevant files
- `artifacts/health-coach/components/DigitalTwinBody3D.tsx`
- `artifacts/health-coach/app/(tabs)/twin.tsx`
- `artifacts/health-coach/assets/models/twin/body.glb`
- `artifacts/health-coach/app.json`
- `artifacts/health-coach/EAS_BUILD.md`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/hooks/useColors.ts`
