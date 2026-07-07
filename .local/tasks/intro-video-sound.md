# Intro-Video Sound

## What & Why
Das Onboarding-Intro-Video (`assets/videos/foodloop_intro.mp4`) läuft derzeit ohne Ton. Ein kurzer, cineastischer Ambient-Sound soll es unterlegen – ruhig, premiumwertig, zum FoodLoop-Monochrom-Stil passend (z. B. ein sanfter, tiefer Chime oder ein leises atmosphärisches Rauschen, das sich mit einem weichen Fade-out auflöst).

## Done looks like
- Beim Start des Intro-Videos startet der Sound automatisch mit.
- Der Sound endet spätestens wenn das Video endet (oder klingt natürlich aus, falls kürzer).
- Wenn der Nutzer das Video überspringt ("Überspringen"-Button), stoppt der Sound sofort.
- Auf Web oder bei Berechtigungs-/Ladefehler ist die Audiowiedergabe ein stiller No-op (kein Crash).
- `useReducedMotion` ist respektiert: bei reduced motion wird der Sound nicht abgespielt.

## Out of scope
- Hintergrundmusik nach dem Onboarding.
- Systemlautstärke-Regler oder Mute-Schaltfläche im UI.

## Steps
1. **Sound erzeugen** — Mit dem media-generation-Tool (audio_generation) einen kurzen Ambient-Sound erzeugen (ca. 5–8 s, cineastischer Chime oder atmospheric tone, kein Beat). Als `assets/audio/intro_chime.mp3` speichern.

2. **Audio-Wiedergabe in `IntroVideo`** — In der `IntroVideo`-Komponente (`app/onboarding.tsx`) via `expo-av` `Audio.Sound` die Datei laden und synchron mit dem Video starten (`shouldPlay`). `onPlaybackStatusUpdate` → Sound stoppen sobald das Video fertig ist; `onDone()`-Aufruf (Skip-Button) stoppt den Sound vorher via `sound.stopAsync()`. Cleanup via `useEffect`-Return. Kein Audio bei `useReducedMotion`.

3. **Audio-Session konfigurieren** — `Audio.setAudioModeAsync({ playsInSilentModeIOS: false })` setzen, damit der Sound den iOS-Stummschalter respektiert (kein Autoplay gegen den Nutzer-Willen).

## Relevant files
- `artifacts/health-coach/app/onboarding.tsx:1032-1080`
- `artifacts/health-coach/assets/videos/foodloop_intro.mp4`
