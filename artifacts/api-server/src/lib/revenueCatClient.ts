import { createClient } from "@replit/revenuecat-sdk/client";

async function getRevenueCatApiKey(): Promise<string> {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY
    ? "repl " + process.env.REPL_IDENTITY
    : process.env.WEB_REPL_RENEWAL
      ? "depl " + process.env.WEB_REPL_RENEWAL
      : null;

  if (!hostname || !xReplitToken) {
    throw new Error("RevenueCat connector environment not available.");
  }

  const resp = await fetch(
    `https://${hostname}/api/v2/connection?include_secrets=true&connector_names=revenuecat`,
    {
      headers: { Accept: "application/json", "X-Replit-Token": xReplitToken },
      signal: AbortSignal.timeout(10_000),
    },
  );

  if (!resp.ok) {
    throw new Error(`Failed to fetch RevenueCat credentials: ${resp.status}`);
  }

  const data = (await resp.json()) as {
    items?: Array<{ settings?: { secret?: string } }>;
  };
  const secret = data.items?.[0]?.settings?.secret;

  if (!secret) {
    throw new Error("RevenueCat integration not connected or missing API key.");
  }

  return secret;
}

export function isRevenueCatConfigured(): boolean {
  return !!(
    process.env.REPLIT_CONNECTORS_HOSTNAME &&
    (process.env.REPL_IDENTITY || process.env.WEB_REPL_RENEWAL) &&
    process.env.REVENUECAT_PROJECT_ID
  );
}

export async function getUncachableRevenueCatClient() {
  const apiKey = await getRevenueCatApiKey();
  return createClient({
    baseUrl: "https://api.revenuecat.com/v2",
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
  });
}
