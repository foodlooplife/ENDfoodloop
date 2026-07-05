import { Router, type IRouter } from "express";
import healthRouter from "./health";
import storageRouter from "./storage";
import healthDataRouter from "./healthData";
import meRouter from "./me";
import syncStateRouter from "./syncState";
import adminRouter from "./admin";
import scoresRouter from "./scores";
import wrappedRouter from "./wrapped";
import coachRouter from "./coach";
import pillarRouter from "./pillar";
import recommendationsRouter from "./recommendations";
import consentRouter from "./consent";
import privacyRouter from "./privacy";
import connectRouter from "./connect";
import connectPartnersRouter from "./connectPartners";
import shopRouter, { adminShopRouter } from "./shop";
import communityRouter from "./community";
import partnerRouter from "./partner";
import partnerApplicationsRouter, {
  partnerApplicationsAdminRouter,
} from "./partnerApplications";
import connectAdminRouter from "./connectAdmin";
import mailRouter from "./mail";
import notificationsRouter from "./notifications";
import mapsRouter from "./maps";
import billingRouter, { billingReturnRouter } from "./billing";
import revenueCatWebhookRouter from "./revenueCatWebhook";
import telemetryRouter from "./telemetry";
import nutritionRouter from "./nutrition";
import weatherRouter from "./weather";
import wearableOAuthRouter from "./wearableOAuth";
import articlesRouter from "./articles";
import legalRouter from "./legal";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

// Health module owns the /healthz liveness check and the future /health/* data
// endpoints, so it is mounted at the API root. It is intentionally public.
router.use(healthRouter);

// Object storage: presigned upload URL + private object serving.
// The presigned-URL endpoint is intentionally public so unauthenticated partner
// applicants can upload documents during the application flow.
router.use("/storage", storageRouter);

// Google Maps proxy (static map tiles + geocoding). Intentionally public — the
// static map is loaded via <Image> (no bearer token) and neither endpoint
// touches user data. The Google API key stays server-side.
router.use("/maps", mapsRouter);

// Client crash/error telemetry ingest. Public on purpose — crashes can occur
// before authentication — and carries no health data.
router.use("/telemetry", telemetryRouter);

// Nutrition proxy (Open Food Facts product/barcode + USDA FoodData Central
// generic foods). Intentionally public — it relays only impersonal food data
// (no user records) and is consumed by plain fetch. API keys stay server-side.
router.use("/nutrition", nutritionRouter);

// Weather proxy (Open-Meteo, keyless). Intentionally public — relays only
// anonymous location-based weather data, no user records touched.
router.use("/weather", weatherRouter);

// Partner application: /partner/apply is public; /partner/my-application uses
// inline requireAuth. Mount before the auth-gated partner router so the public
// POST /apply is reachable without a Bearer token.
router.use("/partner", partnerApplicationsRouter);

// Public Connect partner listing — approved & profile-complete partners surfaced
// for the app's Connect tab. Mounted BEFORE the auth-gated connect router so it
// is reachable without a Bearer token.
router.use("/connect", connectPartnersRouter);

// Admin partner-applications sub-tree (self-guarded with requireRole("admin")).
// Mount BEFORE the general admin router so the more-specific path wins first.
router.use("/admin/partner-applications", partnerApplicationsAdminRouter);

// Admin Connect verification-application review (self-guarded with
// requireRole("admin")). Mount BEFORE the general admin router.
router.use("/admin/connect/verification-applications", connectAdminRouter);

// Admin shop product management — mounted BEFORE the general admin router so
// the more-specific path wins first. Self-guarded with requireRole("admin").
router.use("/admin/shop", adminShopRouter);

// Authenticated account + role surface.
router.use("/me", meRouter);
// Cloud sync: app-state snapshot upload/download (authenticated users only).
router.use("/me/sync-state", requireAuth, syncStateRouter);
router.use("/admin", adminRouter);

// Wearable OAuth is partially public (the OAuth callback and demo-connect
// endpoints are browser-facing redirects with no Bearer token). Mount it
// BEFORE the auth-gated healthDataRouter so the public routes are handled
// first; per-route requireAuth guards the two authenticated endpoints.
router.use("/health", wearableOAuthRouter);

// Authenticated health-data import, sources, metrics and daily summaries. The
// public /healthz liveness check lives on healthRouter; this owns /health/*.
router.use("/health", requireAuth, healthDataRouter);

// All personal data routes require an authenticated session and operate only on
// the requesting user's own record (enforced via requireAuth → req.dbUser).
router.use("/scores", requireAuth, scoresRouter);
router.use("/wrapped", requireAuth, wrappedRouter);
router.use("/coach", requireAuth, coachRouter);
router.use("/pillar", pillarRouter);
router.use("/recommendations", requireAuth, recommendationsRouter);
router.use("/consents", requireAuth, consentRouter);
router.use("/privacy", requireAuth, privacyRouter);
router.use("/connect", requireAuth, connectRouter);
router.use("/shop", requireAuth, shopRouter);
router.use("/community", requireAuth, communityRouter);
router.use("/partner", requireAuth, partnerRouter);
router.use("/mail", requireAuth, mailRouter);
router.use("/notifications", requireAuth, notificationsRouter);

// Billing: the return bridge is public (the browser hits it without a token),
// the rest is authed and operates on the requesting user's own subscription.
router.use("/billing", billingReturnRouter);
router.use("/billing", billingRouter);

// RevenueCat webhook — public (RC posts without a user auth token).
// The handler validates the optional HMAC signature internally.
// Register this URL in the RC dashboard: Project Settings → Integrations → Webhooks.
router.use("/revenuecat/webhook", revenueCatWebhookRouter);

// Articles — daily AI-generated health education.
// Public read (today/archive/single) + authed user interaction + internal cron.
router.use("/articles", articlesRouter);

// Legal pages — static German privacy policy and terms of service.
// Intentionally public and unauthenticated.
router.use("/legal", legalRouter);

export default router;
