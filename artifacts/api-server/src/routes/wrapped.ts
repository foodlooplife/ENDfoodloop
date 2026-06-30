import { Router, type IRouter } from "express";
import {
  ListWrappedResponse,
  GetWrappedCurrentResponse,
  GetWrappedByPeriodResponse,
} from "@workspace/api-zod";
import { requireConsent } from "../lib/consent";
import {
  buildCurrentWrapped,
  getWrappedSnapshot,
  listWrappedSnapshots,
  periodKindFromKey,
} from "../lib/wrappedBuilder";
import type { WrappedPeriodKind } from "@workspace/wrapped";

const router: IRouter = Router();

// Wrapped is built from personal health scores → consent-gated.
router.use(requireConsent("health_metrics"));

/** List the user's available Wrapped snapshots (newest first). */
router.get("/", async (req, res) => {
  const userId = req.dbUser!.id;
  const items = await listWrappedSnapshots(userId);
  res.json(ListWrappedResponse.parse(items));
});

/** Build (and persist) the current period's Wrapped. */
router.get("/current", async (req, res) => {
  const userId = req.dbUser!.id;
  const kind: WrappedPeriodKind = req.query.kind === "year" ? "year" : "month";
  const data = await buildCurrentWrapped(userId, kind);
  res.json(GetWrappedCurrentResponse.parse(data));
});

/** Fetch a persisted Wrapped snapshot by period key. */
router.get("/:periodKey", async (req, res) => {
  const userId = req.dbUser!.id;
  const periodKey = req.params.periodKey;
  let data = await getWrappedSnapshot(userId, periodKey);
  // Self-heal: if no snapshot exists yet for a well-formed period key, build it
  // deterministically on demand so deep-links and emails always resolve.
  if (!data && /^\d{4}(-\d{2})?$/.test(periodKey)) {
    const { buildAndPersistWrapped } = await import("../lib/wrappedBuilder");
    data = await buildAndPersistWrapped(
      userId,
      periodKindFromKey(periodKey),
      periodKey,
    );
  }
  if (!data) {
    res.status(404).json({ error: "not_found", message: "No Wrapped for period" });
    return;
  }
  res.json(GetWrappedByPeriodResponse.parse(data));
});

export default router;
