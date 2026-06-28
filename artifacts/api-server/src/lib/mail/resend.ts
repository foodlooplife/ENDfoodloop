import { ReplitConnectors } from "@replit/connectors-sdk";

/**
 * Resend transport resolution. Two paths are supported:
 *
 *   1. RESEND_API_KEY env var → direct REST call to the Resend API. Used in
 *      deployments and for local testing without the connector.
 *   2. The Replit "Resend" connector via @replit/connectors-sdk, which proxies
 *      the request and injects auth automatically (token refresh handled by the
 *      SDK). This is the default in the Replit workspace.
 *
 * `resolveResendTransport` returns null when neither is available, so the mailer
 * can cleanly report "skipped" instead of throwing.
 */

const RESEND_BASE = "https://api.resend.com";
const SEND_PATH = "/emails";

export type ResendTransport =
  | { mode: "apiKey"; apiKey: string }
  | { mode: "connector" };

function connectorAvailable(): boolean {
  return (
    !!process.env.REPLIT_CONNECTORS_HOSTNAME &&
    (!!process.env.REPL_IDENTITY || !!process.env.WEB_REPL_RENEWAL)
  );
}

export function resolveResendTransport(): ResendTransport | null {
  if (process.env.RESEND_API_KEY) {
    return { mode: "apiKey", apiKey: process.env.RESEND_API_KEY };
  }
  if (connectorAvailable()) {
    return { mode: "connector" };
  }
  return null;
}

export interface ResendSendInput {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface ResendSendResponse {
  id: string;
}

/**
 * Single raw send via the resolved transport. Throws on any non-2xx response so
 * the caller's retry layer can decide whether to try again. Never caches the
 * SDK client — connector tokens rotate.
 */
export async function resendSend(
  transport: ResendTransport,
  input: ResendSendInput,
): Promise<ResendSendResponse> {
  const payload = {
    from: input.from,
    to: input.to,
    subject: input.subject,
    html: input.html,
    text: input.text,
  };

  let res: Response;
  if (transport.mode === "apiKey") {
    res = await fetch(`${RESEND_BASE}${SEND_PATH}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${transport.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  } else {
    // Resend connector (blueprint id: resend) via the Replit connectors proxy.
    const connectors = new ReplitConnectors();
    res = await connectors.proxy("resend", SEND_PATH, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Resend responded ${res.status}: ${body.slice(0, 500)}`);
  }

  const data = (await res.json().catch(() => ({}))) as { id?: string };
  return { id: data.id ?? "" };
}
