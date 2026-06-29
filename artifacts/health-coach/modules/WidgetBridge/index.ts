// WidgetBridge — JS-API
// Schreibt den schlanken Widget-Snapshot in die iOS App Group UserDefaults
// und löst danach automatisch WidgetCenter.reloadAllTimelines() aus.
//
// Läuft NUR auf iOS mit nativem Build. Auf allen anderen Plattformen
// (Android, Web, Expo Go ohne nativen Build) ist jede Funktion ein no-op.
//
// Verwendung:
//   import { writeWidgetSnapshot } from "@/modules/WidgetBridge";
//   await writeWidgetSnapshot({ score: 74, category: "Good", ... });

import { Platform, NativeModules } from "react-native";

export interface WidgetSnapshot {
  score: number;
  category: string;
  limitingPillar: string;
  limitingPillarLabel: string;
  bestAction: string;
  date: string;
  updatedAt: number;
}

function isNativeAvailable(): boolean {
  return Platform.OS === "ios" && !!NativeModules.WidgetBridgeModule;
}

/**
 * Schreibt den Snapshot in die App Group UserDefaults und triggert
 * WidgetCenter.reloadAllTimelines(). Ist das native Modul nicht verfügbar
 * (Expo Go, Web, Android), wird der Aufruf ohne Fehler ignoriert.
 */
export async function writeWidgetSnapshot(snapshot: WidgetSnapshot): Promise<void> {
  if (!isNativeAvailable()) return;
  try {
    await NativeModules.WidgetBridgeModule.writeSnapshot(snapshot);
  } catch (e) {
    if (__DEV__) {
      console.warn("[WidgetBridge] writeSnapshot failed:", e);
    }
  }
}

/**
 * Liest den zuletzt geschriebenen Snapshot aus dem App Group Storage zurück.
 * Gibt null zurück wenn nichts gespeichert ist oder das Modul nicht verfügbar ist.
 */
export async function readWidgetSnapshot(): Promise<WidgetSnapshot | null> {
  if (!isNativeAvailable()) return null;
  try {
    return await NativeModules.WidgetBridgeModule.readSnapshot() as WidgetSnapshot | null;
  } catch {
    return null;
  }
}
