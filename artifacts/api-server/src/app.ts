import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import { captureError } from "./instrument";
import { clerkMiddleware } from "@clerk/express";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import {
  CLERK_PROXY_PATH,
  clerkProxyMiddleware,
  getClerkProxyHost,
} from "./middlewares/clerkProxyMiddleware";
import router from "./routes";
import { logger } from "./lib/logger";
import { WebhookHandlers } from "./lib/webhookHandlers";
import { handleRevenueCatWebhook } from "./lib/billing";
import { photoAnalyzeAuthGate } from "./lib/photoAnalyzeAuthGate";

const app: Express = express();

// Trust exactly one reverse proxy (Replit's edge). This lets Express resolve
// `req.ip` to the real client IP from the X-Forwarded-For chain without
// trusting the full chain (which would be spoofable). With trust proxy = 1,
// any extra IP prepended by the client is ignored — Express takes the
// rightmost unverified entry (the first one added by the trusted proxy).
app.set("trust proxy", 1);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

// Clerk Frontend API proxy — must be mounted BEFORE body parsers (it streams
// raw bytes). Production-only; a no-op in development.
app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());

// Stripe webhook — MUST be registered BEFORE express.json() so the raw request
// body is preserved for signature verification. stripe-replit-sync validates
// the signature and keeps the local `stripe` schema in sync.
app.post(
  "/api/stripe/webhook",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    const signature = req.headers["stripe-signature"];
    if (typeof signature !== "string") {
      res.status(400).send("Missing stripe-signature header");
      return;
    }
    try {
      await WebhookHandlers.processWebhook(req.body as Buffer, signature);
      res.json({ received: true });
    } catch (err) {
      logger.error({ err }, "Stripe webhook processing failed");
      res.status(400).send("Webhook Error");
    }
  },
);

app.use(cors({ credentials: true, origin: true }));

// Resolve the publishable key from the incoming request host so the same
// server can serve multiple Clerk custom domains. getClerkProxyHost is shared
// with clerkProxyMiddleware so both halves agree on the canonical hostname.
// Mounted BEFORE body parsers: clerkMiddleware only reads headers/cookies, so
// running it early lets us gate the oversized photo-analyze body parser on
// authentication before any large request body is buffered.
app.use(
  clerkMiddleware((req) => ({
    publishableKey: publishableKeyFromHost(
      getClerkProxyHost(req) ?? "",
      process.env.CLERK_PUBLISHABLE_KEY,
    ),
  })),
);

// Photo-analyze ships up to 5 base64 JPEGs (~2 MB encoded), which blows past
// the default 100 KB JSON limit. That route requires auth, so unauthenticated
// callers are rejected here — from headers alone, no body parsing yet — before
// the oversized 25 MB parser ever runs. This prevents an unauthenticated
// caller from repeatedly forcing the server to buffer/parse large bodies on
// `/api/nutrition/photo-analyze` (or any other path under the subtree, which
// never gets more than the default 100 KB limit below).
app.use("/api/nutrition/photo-analyze", photoAnalyzeAuthGate);
app.use("/api/nutrition/photo-analyze", express.json({ limit: "25mb" }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// RevenueCat webhook — processes store subscription lifecycle events
// (purchases, renewals, cancellations, refunds, expirations).
//
// Auth: fail-closed. REVENUECAT_WEBHOOK_AUTH_TOKEN MUST be set in env vars or
// the endpoint returns 503 (unconfigured). When set, RevenueCat must send it
// as the Bearer token in the Authorization header (configured in the RC
// dashboard under "Webhooks → Authorization header"). Requests without a valid
// token are rejected with 401.
app.post("/api/revenuecat/webhook", async (req, res) => {
  const expectedToken = process.env.REVENUECAT_WEBHOOK_AUTH_TOKEN;

  // Fail-closed: reject all requests when the shared secret is not configured.
  if (!expectedToken) {
    logger.warn("RevenueCat webhook received but REVENUECAT_WEBHOOK_AUTH_TOKEN is not set — rejecting");
    res.status(503).send("Webhook not configured");
    return;
  }

  const authHeader = req.headers["authorization"] ?? "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7)
    : authHeader;

  if (!token || token !== expectedToken) {
    res.status(401).send("Unauthorized");
    return;
  }

  try {
    await handleRevenueCatWebhook(req.body as Record<string, unknown>);
    res.json({ received: true });
  } catch (err) {
    logger.error({ err }, "RevenueCat webhook processing failed");
    res.status(500).send("Webhook Error");
  }
});

app.use("/api", router);

// Final error-handling middleware: report to Sentry (no-op when disabled) and
// return a generic 500 without leaking internals to the client.
app.use(
  (err: unknown, req: Request, res: Response, _next: NextFunction): void => {
    captureError(err, {
      userId: req.dbUser?.id,
      tags: { source: "server", method: req.method },
    });
    req.log?.error({ err }, "unhandled request error");
    if (res.headersSent) return;
    res.status(500).json({ error: "internal_error" });
  },
);

export default app;
