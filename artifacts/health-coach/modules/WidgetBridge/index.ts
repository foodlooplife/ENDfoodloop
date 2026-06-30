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

/**
 * Quick Check-in payload written by the Apple Watch (QuickCheckinView) into the
 * shared App Group UserDefaults. Only the two subjective inputs are captured on
 * the wrist; the phone fills in neutral defaults for the rest.
 */
export interface PendingWatchCheckin {
  recovery: number; // 1-5 (higher = better)
  mood: number; // 1-5 (higher = better)
  at: number; // ms timestamp
}

/**
 * Reads AND clears (consumes) the pending Watch check-in. Returns it once, then
 * the native side deletes it so the same check-in is never applied twice. Returns
 * null when nothing is pending or the native module is unavailable.
 */
export async function readPendingCheckin(): Promise<PendingWatchCheckin | null> {
  if (!isNativeAvailable()) return null;
  try {
    const raw = (await NativeModules.WidgetBridgeModule.readPendingCheckin()) as
      | { recovery?: unknown; mood?: unknown; at?: unknown }
      | null;
    if (!raw) return null;
    const recovery = Number(raw.recovery);
    const mood = Number(raw.mood);
    if (!Number.isFinite(recovery) || !Number.isFinite(mood)) return null;
    return {
      recovery,
      mood,
      at: Number.isFinite(Number(raw.at)) ? Number(raw.at) : Date.now(),
    };
  } catch {
    return null;
  }
}
