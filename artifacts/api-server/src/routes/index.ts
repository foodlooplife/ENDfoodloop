import { Router, type IRouter } from "express";
import healthRouter from "./health";
import scoresRouter from "./scores";
import coachRouter from "./coach";
import recommendationsRouter from "./recommendations";
import consentRouter from "./consent";
import connectRouter from "./connect";
import shopRouter from "./shop";
import communityRouter from "./community";
import partnerRouter from "./partner";

const router: IRouter = Router();

// Health module owns the /healthz liveness check and the future /health/* data
// endpoints, so it is mounted at the API root.
router.use(healthRouter);
router.use("/scores", scoresRouter);
router.use("/coach", coachRouter);
router.use("/recommendations", recommendationsRouter);
router.use("/consents", consentRouter);
router.use("/connect", connectRouter);
router.use("/shop", shopRouter);
router.use("/community", communityRouter);
router.use("/partner", partnerRouter);

export default router;
