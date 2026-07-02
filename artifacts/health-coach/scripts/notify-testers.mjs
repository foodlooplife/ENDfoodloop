#!/usr/bin/env node
/**
 * notify-testers.mjs
 *
 * Reads the JSON output produced by `eas build --wait --json`, extracts the
 * install URL for every finished build, then sends a single Resend email to
 * every address listed in the TESTER_EMAILS environment variable.
 *
 * Required env vars
 *   RESEND_API_KEY   — Resend API key (create at https://resend.com/api-keys)
 *   TESTER_EMAILS    — comma-separated list of tester email addresses
 *
 * Optional env vars (added automatically by GitHub Actions)
 *   GITHUB_SHA, GITHUB_REF_NAME, GITHUB_SERVER_URL, GITHUB_REPOSITORY,
 *   GITHUB_RUN_ID, GITHUB_ACTOR
 *
 * Usage (from .github/workflows/eas-preview-build.yml)
 *   node scripts/notify-testers.mjs build-output.json
 */

import { readFileSync } from "node:fs";

// ---------------------------------------------------------------------------
// 1. Parse arguments
// ---------------------------------------------------------------------------
const filePath = process.argv[2];
if (!filePath) {
  console.error("Usage: node notify-testers.mjs <build-output.json>");
  process.exit(1);
}

const RESEND_API_KEY = process.env.RESEND_API_KEY ?? "";
const TESTER_EMAILS_RAW = process.env.TESTER_EMAILS ?? "";
const GITHUB_SHA = process.env.GITHUB_SHA ?? "";
const GITHUB_REF_NAME = process.env.GITHUB_REF_NAME ?? "";
const GITHUB_SERVER_URL = process.env.GITHUB_SERVER_URL ?? "https://github.com";
const GITHUB_REPOSITORY = process.env.GITHUB_REPOSITORY ?? "";
const GITHUB_RUN_ID = process.env.GITHUB_RUN_ID ?? "";
const GITHUB_ACTOR = process.env.GITHUB_ACTOR ?? "";

if (!RESEND_API_KEY) {
  console.log(
    "[notify-testers] RESEND_API_KEY not set — skipping email notification."
  );
  process.exit(0);
}

const testerEmails = TESTER_EMAILS_RAW.split(",")
  .map((e) => e.trim())
  .filter(Boolean);

if (testerEmails.length === 0) {
  console.log(
    "[notify-testers] TESTER_EMAILS is empty — skipping email notification."
  );
  process.exit(0);
}

// ---------------------------------------------------------------------------
// 2. Parse EAS build JSON
// ---------------------------------------------------------------------------
let builds;
try {
  const raw = readFileSync(filePath, "utf8");
  const parsed = JSON.parse(raw);
  builds = Array.isArray(parsed) ? parsed : [parsed];
} catch (err) {
  console.error("[notify-testers] Failed to parse build JSON:", err.message);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// 3. Extract links per build
// ---------------------------------------------------------------------------
/**
 * @typedef {{ platform: string; profile: string; installUrl: string; expoUrl: string }} BuildInfo
 */
/** @type {BuildInfo[]} */
const buildInfos = builds
  .filter((b) => b.status === "FINISHED" || b.status === "finished")
  .map((b) => {
    const platform =
      (b.platform ?? "unknown").toLowerCase() === "ios" ? "iOS" : "Android";
    const profile = b.metadata?.buildProfile ?? "preview";
    const installUrl =
      b.artifacts?.applicationArchiveUrl ??
      b.artifacts?.buildUrl ??
      "";
    const buildId = b.id ?? "";
    const expoUrl = buildId
      ? `https://expo.dev/accounts/${b.metadata?.username ?? "benebraun"}/projects/${b.metadata?.appName ?? "health-coach"}/builds/${buildId}`
      : "";
    return { platform, profile, installUrl, expoUrl };
  });

if (buildInfos.length === 0) {
  console.log(
    "[notify-testers] No FINISHED builds found in output — skipping notification."
  );
  process.exit(0);
}

// ---------------------------------------------------------------------------
// 4. Build email HTML
// ---------------------------------------------------------------------------
const shortSha = GITHUB_SHA.slice(0, 7);
const commitUrl =
  GITHUB_REPOSITORY && GITHUB_SHA
    ? `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/commit/${GITHUB_SHA}`
    : null;
const runUrl =
  GITHUB_REPOSITORY && GITHUB_RUN_ID
    ? `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`
    : null;

const buildRows = buildInfos
  .map(({ platform, profile, installUrl, expoUrl }) => {
    const installCell = installUrl
      ? `<a href="${installUrl}" style="color:#000;font-weight:600;">⬇ Download .ipa / .apk</a>`
      : `<a href="${expoUrl}" style="color:#000;font-weight:600;">Open in Expo Dashboard</a>`;
    const expoCell = expoUrl
      ? `<a href="${expoUrl}" style="color:#555;font-size:12px;">Expo Build</a>`
      : "—";
    return `
      <tr>
        <td style="padding:12px 16px;border-bottom:1px solid #eee;font-weight:600;">${platform}</td>
        <td style="padding:12px 16px;border-bottom:1px solid #eee;">${profile}</td>
        <td style="padding:12px 16px;border-bottom:1px solid #eee;">${installCell}<br>${expoCell}</td>
      </tr>`;
  })
  .join("");

const metaLines = [
  commitUrl
    ? `Commit: <a href="${commitUrl}" style="color:#000;">${shortSha}</a>`
    : shortSha && `Commit: ${shortSha}`,
  GITHUB_REF_NAME && `Branch: ${GITHUB_REF_NAME}`,
  GITHUB_ACTOR && `Triggered by: ${GITHUB_ACTOR}`,
  runUrl
    ? `<a href="${runUrl}" style="color:#555;font-size:12px;">View CI run</a>`
    : null,
]
  .filter(Boolean)
  .join(" &nbsp;·&nbsp; ");

const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#f9f9f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f9f9f9;padding:32px 0;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid #e5e5e5;border-radius:8px;overflow:hidden;">
        <!-- Header -->
        <tr>
          <td style="background:#000;padding:24px 32px;">
            <span style="color:#fff;font-size:20px;font-weight:700;letter-spacing:-0.5px;">FoodLoop</span>
            <span style="color:#888;font-size:14px;margin-left:12px;">Preview Build Ready</span>
          </td>
        </tr>
        <!-- Body -->
        <tr>
          <td style="padding:24px 32px;">
            <p style="margin:0 0 20px;color:#111;font-size:15px;">
              A new preview build finished successfully. Install it on your device to test:
            </p>
            <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e5e5;border-radius:6px;overflow:hidden;font-size:14px;">
              <tr style="background:#f5f5f5;">
                <th style="padding:10px 16px;text-align:left;font-size:12px;color:#666;font-weight:600;text-transform:uppercase;letter-spacing:.5px;">Platform</th>
                <th style="padding:10px 16px;text-align:left;font-size:12px;color:#666;font-weight:600;text-transform:uppercase;letter-spacing:.5px;">Profile</th>
                <th style="padding:10px 16px;text-align:left;font-size:12px;color:#666;font-weight:600;text-transform:uppercase;letter-spacing:.5px;">Install</th>
              </tr>
              ${buildRows}
            </table>
            <p style="margin:20px 0 0;color:#888;font-size:12px;line-height:1.6;">
              ${metaLines}
            </p>
          </td>
        </tr>
        <!-- Footer -->
        <tr>
          <td style="padding:16px 32px;border-top:1px solid #eee;background:#fafafa;">
            <p style="margin:0;color:#aaa;font-size:11px;">
              You're receiving this because you're on the FoodLoop tester list.
              Builds are signed for internal distribution — iOS devices must be registered via EAS.
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

// ---------------------------------------------------------------------------
// 5. Send via Resend
// ---------------------------------------------------------------------------
const subject =
  buildInfos.length === 1
    ? `FoodLoop ${buildInfos[0].profile} build ready — ${buildInfos[0].platform}`
    : `FoodLoop preview builds ready (${buildInfos.map((b) => b.platform).join(" + ")})`;

console.log(
  `[notify-testers] Sending build notification to ${testerEmails.length} tester(s) via Resend…`
);

let response;
try {
  response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "FoodLoop CI <noreply@foodloop.life>",
      to: testerEmails,
      subject,
      html,
    }),
  });
} catch (err) {
  console.error("[notify-testers] Network error sending email:", err.message);
  process.exit(0);
}

if (response.ok) {
  const data = await response.json().catch(() => ({}));
  console.log(
    `[notify-testers] Email sent successfully. id=${data.id ?? "unknown"}`
  );
} else {
  const body = await response.text().catch(() => "");
  console.error(
    `[notify-testers] Resend returned ${response.status}: ${body}`
  );
  // Exit non-zero so CI surfaces a visible failure when notification is
  // explicitly configured (secrets are present) but the send fails.
  process.exit(1);
}
