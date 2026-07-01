// FoodLoop Partner — CSV export utility.
// Serialises already-aggregated, privacy-gated dashboard data to a flat CSV.
// No individual-level data ever reaches this layer — all inputs are cohort
// aggregates that have already passed through the MIN_COHORT_N gate.

import { SeriesPoint, BarDatum, StackedPoint, Cohort } from "./types";

type CsvSection = {
  title: string;
  headers: string[];
  rows: (string | number | null)[][];
};

function escapeCell(v: string | number | null): string {
  if (v === null) return "Zu wenige Daten";
  const s = String(v);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function renderSection(s: CsvSection): string {
  const lines: string[] = [];
  lines.push(`# ${s.title}`);
  lines.push(s.headers.map(escapeCell).join(","));
  for (const row of s.rows) {
    lines.push(row.map(escapeCell).join(","));
  }
  return lines.join("\n");
}

function seriesToCsv(title: string, series: SeriesPoint[]): CsvSection {
  return {
    title,
    headers: ["Zeitraum", "Wert"],
    rows: series.map((p) => [p.label, p.value]),
  };
}

function barsToCsv(title: string, bars: BarDatum[]): CsvSection {
  return {
    title,
    headers: ["Kategorie", "Wert"],
    rows: bars.map((b) => [b.label, b.value]),
  };
}

function stackedToCsv(title: string, points: StackedPoint[]): CsvSection {
  return {
    title,
    headers: ["Zeitraum", "Niedrig (%)", "Mittel (%)", "Hoch (%)"],
    rows: points.map((p) => [p.label, p.low, p.medium, p.high]),
  };
}

function cohortsToCsv(title: string, cohorts: Cohort[], metricKeys: string[], metricLabels: string[]): CsvSection {
  return {
    title,
    headers: ["Kohorte", "Mitglieder (n)", ...metricLabels],
    rows: cohorts.map((c) => [
      c.label,
      c.members,
      ...(c.suppressed
        ? metricKeys.map(() => null)
        : metricKeys.map((k) => c.metrics[k] ?? null)),
    ]),
  };
}

// ─── Role-specific serialisers ────────────────────────────────────────────────

import type { GymDashboard, RunClubDashboard, CorporateDashboard, InsuranceDashboard, PhysioDashboard } from "./types";

export function gymToCsvSections(d: GymDashboard): CsvSection[] {
  return [
    seriesToCsv("Mitgliederentwicklung", d.membershipTrend),
    seriesToCsv("Umsatzentwicklung (EUR)", d.revenueTrend),
    barsToCsv("Kursbuchungen nach Kursart", d.classBookings),
    barsToCsv("Trainingsfrequenz / Woche", d.frequencyDistribution),
    barsToCsv("Fortschrittsverteilung", d.progressBands),
    barsToCsv("Lead-Funnel", d.leadsFunnel),
    cohortsToCsv("Retention-Kohorten", d.retentionCohorts, ["retention", "frequency"], ["Retention (%)", "Ø Frequenz"]),
  ];
}

export function runclubToCsvSections(d: RunClubDashboard): CsvSection[] {
  return [
    seriesToCsv("Läuferbeteiligung (wöchentlich)", d.participationTrend),
    seriesToCsv("Community-Wachstum", d.communityGrowth),
    barsToCsv("Läufe nach Typ", d.runsByType),
    {
      title: "Challenge-Fortschritt",
      headers: ["Challenge", "Teilnehmer", "Fortschritt (%)"],
      rows: d.challengeProgress.map((c) => [c.title, c.participants, c.progress]),
    },
    {
      title: "Events",
      headers: ["Titel", "Zeitpunkt", "Plätze", "Gebucht"],
      rows: d.events.map((e) => [e.title, e.dayLabel, e.spots, e.booked]),
    },
  ];
}

export function corporateToCsvSections(d: CorporateDashboard): CsvSection[] {
  return [
    seriesToCsv("Stress-Trend", d.stressTrend),
    seriesToCsv("Schlaf-Trend (Ø Score)", d.sleepTrend),
    seriesToCsv("Recovery-Trend (Ø Score)", d.recoveryTrend),
    stackedToCsv("Burnout-Risiko Verteilung (%)", d.burnoutBands),
    {
      title: "Präventions-Indikatoren",
      headers: ["Indikator", "Ist (%)", "Ziel (%)"],
      rows: d.preventionIndicators.map((i) => [i.label, i.value, i.target]),
    },
    barsToCsv("Challenge-Beteiligung", d.challengeParticipation),
    cohortsToCsv("Team-Kohorten", d.cohorts, ["avgScore", "recover", "move", "fuel", "mind", "stress"], ["Ø Score", "Recover", "Move", "Fuel", "Mind", "Stress"]),
  ];
}

export function insuranceToCsvSections(d: InsuranceDashboard): CsvSection[] {
  return [
    barsToCsv("Präventionsprogramm-Nutzung", d.preventionUsage),
    seriesToCsv("Adhärenz-Trend", d.adherenceTrend),
    seriesToCsv("Outcome-Trend", d.outcomeTrend),
    stackedToCsv("Risikotrend-Verteilung (%)", d.riskTrends),
    cohortsToCsv("Teilnahme-Segmente", d.participationSegments, ["participation", "adherence"], ["Teilnahme (%)", "Adhärenz (%)"]),
  ];
}

export function physioToCsvSections(d: PhysioDashboard): CsvSection[] {
  return [
    seriesToCsv("Schmerztrend (Ø 0–10)", d.painTrend),
    seriesToCsv("Mobilitätstrend", d.mobilityTrend),
    barsToCsv("Übungsadhärenz-Verteilung", d.adherenceDistribution),
    barsToCsv("Return-to-Sport Status", d.rtsBreakdown),
    cohortsToCsv("Programm-Kohorten", d.programCohorts, ["adherence", "painDrop"], ["Adhärenz (%)", "Schmerzreduktion"]),
  ];
}

// ─── Main export ─────────────────────────────────────────────────────────────

export function buildCsv(sections: CsvSection[], title: string, periodLabel: string): string {
  const header = [
    `# FoodLoop Partner – ${title}`,
    `# Zeitraum: ${periodLabel}`,
    `# Exportiert am: ${new Date().toLocaleDateString("de-DE")}`,
    `# Datenschutz: Alle Werte aggregiert und anonymisiert. Kohorten n<10 → "Zu wenige Daten".`,
    "",
  ].join("\n");
  return header + sections.map(renderSection).join("\n\n") + "\n";
}

export function downloadCsv(csv: string, filename: string): void {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
