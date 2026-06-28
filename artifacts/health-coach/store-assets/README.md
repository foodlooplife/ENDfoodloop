# FoodLoop — App Store Connect Assets

Visuelle Assets für die App-Store-Einreichung von **FoodLoop** (iOS, Expo).
Strikt monochrom (Schwarz/Weiß), Apple-Design, deutsche UI.

> Out of Scope dieses Bundles: Upload, Store-Texte (Beschreibung/Keywords),
> App-Vorschau-Videos. Hier liegen nur die Bild-Assets.

## Inhalt

```
store-assets/
├── icon/
│   └── app-icon-1024.png        App-Icon 1024×1024, sRGB, 8-bit, KEIN Alpha
├── screenshots/
│   ├── 6.7-inch/                5× PNG, 1290×2796 (iPhone 15/16 Pro Max etc.)
│   └── 6.5-inch/                5× PNG, 1242×2688 (iPhone 11 Pro Max / XS Max)
└── raw/                         Unframte Roh-Captures (430×932) als Referenz
```

## App-Icon

- `icon/app-icon-1024.png` — 1024×1024 px, sRGB, 8-bit, **ohne Alphakanal**
  (App-Store-Pflicht). Weiße FoodLoop-Plate-Marke auf nahezu schwarzem
  Verlauf (#1c1c1e → #000).
- Bereits im App-Build verdrahtet: `assets/images/icon.png` (App-Icon),
  `splash-icon.png` (Splash + Notifications), `adaptive-icon.png`
  (Android Foreground). Konfiguration in `app.json`.
- In App Store Connect: unter **App-Informationen → App-Symbol** wird das
  Icon aus dem hochgeladenen Build gezogen; dieses 1024er dient als
  Marketing-/Referenz-Asset.

## Screenshots

Pro Gerätegröße 5 gerahmte Marketing-Screenshots in fester Reihenfolge:

| # | Screen | Bildunterschrift |
|---|--------|------------------|
| 01 | Today | Dein Biological Score — jeden Morgen neu |
| 02 | Score-Detail | Verstehe, warum dein Score sich bewegt |
| 03 | Coach | Ein KI-Coach, der erklärt — nie diagnostiziert |
| 04 | Pillar (Recover) | Recover · Move · Fuel · Mind — vier Säulen |
| 05 | Connect | Dein Score führt dich zum richtigen Studio |

- **6.7-inch (1290×2796)** ist die primäre Pflichtgröße in App Store Connect.
  Apple skaliert daraus automatisch für kleinere moderne Geräte.
- **6.5-inch (1242×2688)** ist separat beigelegt, falls der ältere
  6.5"-Slot bedient werden soll.
- Rahmen: monochromer Verlaufs-Hintergrund, FoodLoop-Marke oben, deutsche
  Inter-Bold-Headline + Subline, abgerundetes Gerät mit weicher Schatten.

### Hochladen

1. App Store Connect → App → Version → **App-Vorschauen und Screenshots**.
2. Größe **6,7"** wählen, die fünf PNGs aus `screenshots/6.7-inch/`
   in der nummerierten Reihenfolge (01→05) hochladen.
3. Optional Größe **6,5"** mit den Dateien aus `screenshots/6.5-inch/`.

## Reproduktion

Die Rahmen werden aus den Roh-Captures (`raw/`) via
`screenshots/frame.sh` (Projekt-Root) mit ImageMagick + Inter erzeugt:

```
bash screenshots/frame.sh 6.7in        # alle 5 in 6.7"
bash screenshots/frame.sh 6.5in        # alle 5 in 6.5"
bash screenshots/frame.sh 6.7in today  # nur ein Screen
```
