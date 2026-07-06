/**
 * Curated running-route library for the Move pillar's "Strecke wählen" screen.
 *
 * Each route is a small, hand-authored loop/out-and-back near a real DACH
 * city (reusing the offline city coordinates already used for weather —
 * lib/geo.ts). Geometry is illustrative, not a precise street trace: it only
 * needs to be plausible enough to (a) render as a monochrome static-map
 * overlay and (b) derive per-km waypoint cues + a progress dot. No external
 * routing/navigation service is used or required.
 */
import type { LatLng } from "@/lib/geo";
import type { Difficulty } from "@/lib/types";

export interface RunRouteWaypoint {
  /** Cumulative distance (km) along the route where this cue fires. */
  atKm: number;
  /** Short directional cue, e.g. "Links am Ufer entlang". */
  label: string;
}

export interface RunRoute {
  id: string;
  name: string;
  location: string;
  distanceKm: number;
  difficulty: Difficulty;
  elevationGainM: number;
  /** Loop/out-and-back geometry, first point == start/finish for loops. */
  path: LatLng[];
  /** Ordered turn/progress cues; last entry is always the finish. */
  waypoints: RunRouteWaypoint[];
}

export const RUNNING_ROUTES: RunRoute[] = [
  {
    id: "isar-uferweg",
    name: "Isar-Uferweg",
    location: "München",
    distanceKm: 5.2,
    difficulty: "Einsteiger",
    elevationGainM: 22,
    path: [
      { lat: 48.1300, lng: 11.5830 },
      { lat: 48.1275, lng: 11.5810 },
      { lat: 48.1240, lng: 11.5795 },
      { lat: 48.1205, lng: 11.5825 },
      { lat: 48.1225, lng: 11.5870 },
      { lat: 48.1265, lng: 11.5875 },
      { lat: 48.1300, lng: 11.5830 },
    ],
    waypoints: [
      { atKm: 0.8, label: "Links am Isarufer entlang" },
      { atKm: 2.1, label: "Geradeaus unter der Reichenbachbrücke" },
      { atKm: 3.0, label: "Wendepunkt — zurück am gegenüberliegenden Ufer" },
      { atKm: 4.3, label: "Rechts zurück Richtung Deutsches Museum" },
      { atKm: 5.2, label: "Ziel erreicht" },
    ],
  },
  {
    id: "englischer-garten",
    name: "Englischer Garten Runde",
    location: "München",
    distanceKm: 8.0,
    difficulty: "Fortgeschritten",
    elevationGainM: 35,
    path: [
      { lat: 48.1590, lng: 11.6010 },
      { lat: 48.1650, lng: 11.6050 },
      { lat: 48.1720, lng: 11.6020 },
      { lat: 48.1760, lng: 11.5960 },
      { lat: 48.1700, lng: 11.5900 },
      { lat: 48.1630, lng: 11.5920 },
      { lat: 48.1590, lng: 11.6010 },
    ],
    waypoints: [
      { atKm: 1.5, label: "Rechts am Kleinhesseloher See vorbei" },
      { atKm: 3.2, label: "Geradeaus Richtung Monopteros" },
      { atKm: 4.8, label: "Links in den nördlichen Teil" },
      { atKm: 6.5, label: "Rechts zurück Richtung Chinesischer Turm" },
      { atKm: 8.0, label: "Ziel erreicht" },
    ],
  },
  {
    id: "tiergarten-loop",
    name: "Tiergarten Loop",
    location: "Berlin",
    distanceKm: 6.5,
    difficulty: "Einsteiger",
    elevationGainM: 15,
    path: [
      { lat: 52.5145, lng: 13.3500 },
      { lat: 52.5175, lng: 13.3580 },
      { lat: 52.5140, lng: 13.3680 },
      { lat: 52.5090, lng: 13.3650 },
      { lat: 52.5080, lng: 13.3550 },
      { lat: 52.5110, lng: 13.3490 },
      { lat: 52.5145, lng: 13.3500 },
    ],
    waypoints: [
      { atKm: 1.2, label: "Links Richtung Siegessäule" },
      { atKm: 2.8, label: "Geradeaus am Neuen See vorbei" },
      { atKm: 4.1, label: "Rechts Richtung Schloss Bellevue" },
      { atKm: 5.4, label: "Links zurück zum Start" },
      { atKm: 6.5, label: "Ziel erreicht" },
    ],
  },
  {
    id: "alsterrunde",
    name: "Alsterrunde",
    location: "Hamburg",
    distanceKm: 7.4,
    difficulty: "Fortgeschritten",
    elevationGainM: 10,
    path: [
      { lat: 53.5610, lng: 9.9937 },
      { lat: 53.5690, lng: 9.9960 },
      { lat: 53.5740, lng: 9.9900 },
      { lat: 53.5700, lng: 9.9800 },
      { lat: 53.5630, lng: 9.9790 },
      { lat: 53.5590, lng: 9.9860 },
      { lat: 53.5610, lng: 9.9937 },
    ],
    waypoints: [
      { atKm: 1.4, label: "Geradeaus am Ostufer entlang" },
      { atKm: 3.1, label: "Links über die Krugkoppelbrücke" },
      { atKm: 4.6, label: "Rechts am Westufer weiter" },
      { atKm: 6.2, label: "Links zurück zur Kennedybrücke" },
      { atKm: 7.4, label: "Ziel erreicht" },
    ],
  },
  {
    id: "donaukanal-sprint",
    name: "Donaukanal Sprint",
    location: "Wien",
    distanceKm: 4.0,
    difficulty: "Einsteiger",
    elevationGainM: 5,
    path: [
      { lat: 48.2130, lng: 16.3730 },
      { lat: 48.2170, lng: 16.3790 },
      { lat: 48.2210, lng: 16.3840 },
      { lat: 48.2190, lng: 16.3880 },
      { lat: 48.2150, lng: 16.3820 },
      { lat: 48.2130, lng: 16.3730 },
    ],
    waypoints: [
      { atKm: 1.0, label: "Geradeaus am Kanal entlang" },
      { atKm: 2.0, label: "Wendepunkt an der Salztorbrücke" },
      { atKm: 3.2, label: "Rechts zurück am anderen Ufer" },
      { atKm: 4.0, label: "Ziel erreicht" },
    ],
  },
  {
    id: "zurisee-trail",
    name: "Zürisee Trail",
    location: "Zürich",
    distanceKm: 10.1,
    difficulty: "Athlet",
    elevationGainM: 60,
    path: [
      { lat: 47.3600, lng: 8.5450 },
      { lat: 47.3520, lng: 8.5480 },
      { lat: 47.3430, lng: 8.5530 },
      { lat: 47.3370, lng: 8.5470 },
      { lat: 47.3420, lng: 8.5380 },
      { lat: 47.3510, lng: 8.5360 },
      { lat: 47.3600, lng: 8.5450 },
    ],
    waypoints: [
      { atKm: 2.0, label: "Geradeaus Richtung Seeuferweg" },
      { atKm: 4.4, label: "Links am Ufer weiter Richtung Süden" },
      { atKm: 6.3, label: "Wendepunkt am Zollikerberg" },
      { atKm: 8.7, label: "Rechts zurück Richtung Bellevue" },
      { atKm: 10.1, label: "Ziel erreicht" },
    ],
  },
];

export function getRunRoute(id: string | null | undefined): RunRoute | null {
  if (!id) return null;
  return RUNNING_ROUTES.find((r) => r.id === id) ?? null;
}
