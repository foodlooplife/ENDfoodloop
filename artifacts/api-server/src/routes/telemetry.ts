/**
 * Public client error-telemetry ingest. The mobile app forwards scrubbed crash
 * reports here (it has no direct Sentry access); this route scrubs again and
 * reports to Sentry. It is intentionally unauthenticated — crashes can happen
 * before sign-in — and carries NO health data.
 */
import { Router, type IRouter } from "express";
import { captureError } from "../instrument";
import { scrubString, scrubValue } from "../lib/scrub";

const router: IRouter = Router();

function str(v: unknown, max: number): string | undefined {
  if (typeof v !== "string") return undefined;
  return v.slice(0, max);
}

router.post("/error", (req, res) => {
  const b = (req.body ?? {}) as Record<string, unknown>;
  const name = str(b.name, 200);
  const message = str(b.message, 2000);
  const stack = str(b.stack, 8000);
  const componentStack = str(b.componentStack, 8000);
  const platform = str(b.platform, 50);
  const appVersion = str(b.appVersion, 50);
  const fatal = b.fatal === true;

  // A report must carry at least a message or a name to be meaningful.
  if (!name && !message) {
    res.status(400).json({ error: "invalid_report" });
    return;
  }

  const safeName = name ? scrubString(name) : "ClientError";
  const safeMessage = message ? scrubString(message) : "Unknown client error";

  req.log?.warn(
    {
      clientError: scrubValue({
        name: safeName,
        message: safeMessage,
        platform,
        appVersion,
        fatal,
      }),
    },
    "client error report",
  );

  const err = new Error(safeMessage);
  err.name = safeName;
  if (stack) err.stack = scrubString(stack);
  captureError(err, {
    level: fatal ? "fatal" : "error",
    tags: {
      source: "mobile",
      ...(platform ? { platform } : {}),
      ...(appVersion ? { appVersion } : {}),
    },
    ...(componentStack
      ? { extra: { componentStack: scrubString(componentStack) } }
      : {}),
  });

  res.status(204).end();
});

export default router;
