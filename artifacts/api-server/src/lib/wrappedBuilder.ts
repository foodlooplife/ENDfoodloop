import { and, asc, eq } from "drizzle-orm";
import {
  db,
  scoresTable,
  wrappedSnapshotsTable,
  usersTable,
  type WrappedSnapshot,
} from "@workspace/db";
import {
  buildWrapped,
  currentPeriodKey,
  dateInPeriod,
  type WrappedData,
  type WrappedPeriodKind,
  type WrappedScorePoint,
} from "@workspace/wrapped";

/**
 * Infers the period kind from a period key shape: "2026-06" → month, "2026" → year.
 */
export function periodKindFromKey(key: string): WrappedPeriodKind {
  return /^\d{4}-\d{2}$/.test(key) ? "month" : "year";
}

/**
 * Loads the user's persisted score rows that fall within the given period and
 * maps them into the neutral WrappedScorePoint shape `buildWrapped` consumes.
 * Only READS the deterministic score — never recomputes.
 */
async function loadScorePoints(
  userId: string,
  kind: WrappedPeriodKind,
  periodKey: string,
): Promise<WrappedScorePoint[]> {
  const rows = await db
    .select({
      date: scoresTable.date,
      total: scoresTable.biologicalScore,
      recover: scoresTable.recoverScore,
      move: scoresTable.moveScore,
      fuel: scoresTable.fuelScore,
      mind: scoresTable.mindScore,
    })
    .from(scoresTable)
    .where(eq(scoresTable.userId, userId))
    .orderBy(asc(scoresTable.date));

  return rows
    // Orval-independent: scoresTable.date is a yyyy-mm-dd string here.
    .filter((r) => typeof r.date === "string" && dateInPeriod(kind, periodKey, r.date))
    .filter((r) => r.total != null)
    .map((r) => ({
      date: r.date as string,
      total: r.total ?? 0,
      recover: r.recover ?? 0,
      move: r.move ?? 0,
      fuel: r.fuel ?? 0,
      mind: r.mind ?? 0,
    }));
}

async function userName(userId: string): Promise<string | undefined> {
  const [u] = await db
    .select({ name: usersTable.name })
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);
  return u?.name ?? undefined;
}

/**
 * Builds the Wrapped deck for a user + period from persisted score data and
 * upserts the deterministic snapshot. Returns the WrappedData with a stable
 * `generatedAt`. Idempotent: re-running for the same period overwrites the row
 * with the same content (numbers never change for a closed period).
 */
export async function buildAndPersistWrapped(
  userId: string,
  kind: WrappedPeriodKind,
  periodKey: string,
): Promise<WrappedData> {
  const [points, name] = await Promise.all([
    loadScorePoints(userId, kind, periodKey),
    userName(userId),
  ]);

  const data = buildWrapped({
    periodKind: kind,
    periodKey,
    name,
    points,
  });

  const generatedAt = new Date().toISOString();
  const dataJson: WrappedData = { ...data, generatedAt };

  await db
    .insert(wrappedSnapshotsTable)
    .values({
      userId,
      periodKind: kind,
      periodKey,
      dataJson,
    })
    .onConflictDoUpdate({
      target: [wrappedSnapshotsTable.userId, wrappedSnapshotsTable.periodKey],
      set: { dataJson, updatedAt: new Date() },
    });

  return dataJson;
}

/** Convenience: build + persist the Wrapped for the period containing `now`. */
export function buildCurrentWrapped(
  userId: string,
  kind: WrappedPeriodKind,
  now = new Date(),
): Promise<WrappedData> {
  return buildAndPersistWrapped(userId, kind, currentPeriodKey(kind, now));
}

/** Reads a persisted snapshot (no rebuild). Returns null when absent. */
export async function getWrappedSnapshot(
  userId: string,
  periodKey: string,
): Promise<WrappedData | null> {
  const [row] = await db
    .select()
    .from(wrappedSnapshotsTable)
    .where(
      and(
        eq(wrappedSnapshotsTable.userId, userId),
        eq(wrappedSnapshotsTable.periodKey, periodKey),
      ),
    )
    .limit(1);
  if (!row) return null;
  return (row as WrappedSnapshot).dataJson as WrappedData;
}

/** Lists the user's persisted Wrapped snapshots, newest period first. */
export async function listWrappedSnapshots(userId: string): Promise<
  {
    periodKind: WrappedPeriodKind;
    periodKey: string;
    periodLabel: string;
    headlineScore: number;
    generatedAt: string;
  }[]
> {
  const rows = await db
    .select()
    .from(wrappedSnapshotsTable)
    .where(eq(wrappedSnapshotsTable.userId, userId));

  return rows
    .map((row) => {
      const data = (row as WrappedSnapshot).dataJson as WrappedData;
      return {
        periodKind: data.periodKind,
        periodKey: data.periodKey,
        periodLabel: data.periodLabel,
        headlineScore: data.headlineScore,
        generatedAt:
          data.generatedAt ?? (row as WrappedSnapshot).createdAt.toISOString(),
      };
    })
    .sort((a, b) => (a.periodKey < b.periodKey ? 1 : a.periodKey > b.periodKey ? -1 : 0));
}
