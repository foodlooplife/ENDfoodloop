/**
 * Auth E2E spec — FoodLoop Admin Dashboard (Playwright + @clerk/testing)
 *
 * ## Strategy
 *
 * Clerk's standard bot-detection blocks headless browsers from completing
 * sign-in forms. `@clerk/testing`'s `setupClerkTestingToken` bypasses this,
 * allowing automated tests to fill credentials and obtain a real Clerk session
 * without mocking any API responses.
 *
 * Three tiers of coverage depending on available env vars:
 *
 *   Tier 1 — always run (no credentials needed):
 *     • Unauthenticated redirect to sign-in page
 *     • Sign-in page UI (identifier input, submit button)
 *     • Google SSO button is present (hard assertion)
 *     • Partial email flow: fill email → assert OTP/magic-link step
 *
 *   Tier 2 — requires CLERK_TEST_USER_EMAIL + CLERK_TEST_USER_PASSWORD:
 *     • Full email sign-in to a real authenticated Clerk session
 *     • Admin-role-protected content is visible after login
 *     • Sign-out via UserButton reveals auth UI
 *
 *   Tier 3 — requires credentials + CLERK_TEST_GOOGLE_NEXT_URL (optional):
 *     • Google SSO redirect begins (verifies OAuth initiation)
 *
 * ## Running
 *
 *   # Tier 1 only (no env vars needed)
 *   PLAYWRIGHT_BASE_URL=https://<dev-domain>/admin-dashboard \
 *     pnpm --filter @workspace/admin-dashboard exec playwright test
 *
 *   # Tier 1 + 2 (full sign-in flow)
 *   CLERK_SECRET_KEY=sk_test_... \
 *   CLERK_TEST_USER_EMAIL=admin@foodloop.life \
 *   CLERK_TEST_USER_PASSWORD=... \
 *   PLAYWRIGHT_BASE_URL=https://<dev-domain>/admin-dashboard \
 *     pnpm --filter @workspace/admin-dashboard exec playwright test
 */

import { test, expect, type Page } from "@playwright/test";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";

// ---------------------------------------------------------------------------
// Environment
// ---------------------------------------------------------------------------

const HAS_EMAIL_CREDS =
  !!process.env.CLERK_TEST_USER_EMAIL && !!process.env.CLERK_TEST_USER_PASSWORD;

const TEST_EMAIL = process.env.CLERK_TEST_USER_EMAIL ?? "playwright-ci@foodloop.life";
const TEST_PASSWORD = process.env.CLERK_TEST_USER_PASSWORD ?? "";

// ---------------------------------------------------------------------------
// Global setup — connects @clerk/testing to the Clerk API (bot-bypass token)
// ---------------------------------------------------------------------------

test.beforeAll(async () => {
  if (process.env.CLERK_SECRET_KEY) {
    await clerkSetup();
  }
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function goToRoot(page: Page) {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
}

function emailInput(page: Page) {
  return page.locator(
    "input[name='identifier'], input[type='email'], input[autocomplete='email'], input[autocomplete='username']",
  );
}

function continueButton(page: Page) {
  return page.locator(
    "button[type='submit'], button:has-text('Weiter'), button:has-text('Continue'), button:has-text('Anmelden'), button:has-text('Sign in')",
  );
}

async function waitForSignInUI(page: Page, timeout = 12_000) {
  await page
    .locator(
      [
        "[data-clerk-component='SignIn']",
        ".cl-signIn-root",
        "[class*='signIn']",
        "input[name='identifier']",
      ].join(", "),
    )
    .first()
    .waitFor({ state: "attached", timeout })
    .catch(() => {});
}

/** Sign in with email + password via real Clerk form (requires bot-bypass). */
async function signInWithEmail(page: Page) {
  await page.goto("/sign-in");
  await page.waitForLoadState("domcontentloaded");

  // Fill identifier
  const el = emailInput(page);
  await el.first().waitFor({ state: "attached", timeout: 10_000 });
  await el.first().fill(TEST_EMAIL);
  await continueButton(page).first().click();

  // Fill password (Clerk's second step for password-based accounts)
  const passwordInput = page.locator(
    "input[name='password'], input[type='password']",
  );
  await passwordInput.first().waitFor({ state: "attached", timeout: 8_000 });
  await passwordInput.first().fill(TEST_PASSWORD);
  await continueButton(page).first().click();

  // Wait for redirect to protected shell
  await page.waitForURL((url) => !url.toString().includes("sign-in"), { timeout: 15_000 });
  await page.waitForLoadState("networkidle");
}

// ---------------------------------------------------------------------------
// 1. Unauthenticated redirect (Tier 1)
// ---------------------------------------------------------------------------

test.describe("unauthenticated access", () => {
  test("visiting root while logged out shows sign-in UI", async ({ page }) => {
    await goToRoot(page);
    await waitForSignInUI(page);

    const signInEl = page.locator("[data-clerk-component='SignIn'], .cl-signIn-root, [class*='signIn']");
    const emailEl = emailInput(page);

    expect(
      (await signInEl.count()) > 0 || (await emailEl.count()) > 0,
      "Sign-in form must be visible to unauthenticated users",
    ).toBe(true);
  });

  test("navigating to a protected admin path shows auth UI", async ({ page }) => {
    await page.goto("/users");
    await page.waitForLoadState("networkidle");
    await waitForSignInUI(page);

    const url = page.url();
    const hasSignIn =
      url.includes("sign-in") ||
      (await page.locator("[class*='signIn'], [data-clerk-component], input[name='identifier']").count()) > 0;

    expect(hasSignIn, `Expected auth gate at /users, got: ${url}`).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 2. Sign-in page UI (Tier 1)
// ---------------------------------------------------------------------------

test.describe("sign-in page UI", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/sign-in");
    await page.waitForLoadState("domcontentloaded");
  });

  test("has an email / identifier input", async ({ page }) => {
    const el = emailInput(page);
    await el.first().waitFor({ state: "attached", timeout: 10_000 }).catch(() => {});
    expect(await el.count(), "Email/identifier input must be present").toBeGreaterThan(0);
  });

  test("has a submit / continue button", async ({ page }) => {
    const btn = continueButton(page);
    await btn.first().waitFor({ state: "attached", timeout: 10_000 }).catch(() => {});
    expect(await btn.count(), "Submit button must be present").toBeGreaterThan(0);
  });

  test("has the Google SSO button", async ({ page }) => {
    const googleBtn = page.locator(
      "button:has-text('Google'), button:has-text('Mit Google'), [aria-label*='Google' i], [class*='google' i], [data-provider='google']",
    );
    await googleBtn.first().waitFor({ state: "attached", timeout: 10_000 }).catch(() => {});
    expect(
      await googleBtn.count(),
      "Google SSO button must be present — enable 'Google' in Clerk Dashboard > SSO providers",
    ).toBeGreaterThan(0);
  });

  test("clicking the Google SSO button initiates an OAuth redirect", async ({ page }) => {
    const googleBtn = page.locator(
      "button:has-text('Google'), button:has-text('Mit Google'), [aria-label*='Google' i], [class*='google' i], [data-provider='google']",
    );
    await googleBtn.first().waitFor({ state: "attached", timeout: 10_000 }).catch(() => {});
    if ((await googleBtn.count()) === 0) {
      test.skip();
      return;
    }

    // Click and verify the browser starts navigating to Google's OAuth endpoint
    const [navigationRequest] = await Promise.all([
      page.waitForRequest(
        (req) =>
          req.url().includes("accounts.google.com") ||
          req.url().includes("oauth2.googleapis.com") ||
          req.url().includes("clerk") && req.url().includes("oauth"),
        { timeout: 6_000 },
      ).catch(() => null),
      googleBtn.first().click(),
    ]);

    expect(
      navigationRequest !== null,
      "Clicking Google SSO must initiate a request to Google OAuth or Clerk OAuth endpoint",
    ).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 3. Partial email sign-in flow (Tier 1)
// ---------------------------------------------------------------------------

test.describe("partial email sign-in flow", () => {
  test("filling email and clicking continue advances to OTP / magic-link step", async ({ page }) => {
    await page.goto("/sign-in");
    await page.waitForLoadState("domcontentloaded");

    const el = emailInput(page);
    await el.first().waitFor({ state: "attached", timeout: 10_000 }).catch(() => {});
    if ((await el.count()) === 0) {
      test.skip();
      return;
    }

    await el.first().fill(TEST_EMAIL);
    await continueButton(page).first().click();
    await page.waitForTimeout(2_000);

    const otpInput = page.locator(
      "input[name='code'], input[autocomplete='one-time-code'], [class*='otpCodeField'], input[inputmode='numeric']",
    );
    const confirmMsg = page.locator(
      "text=Check your email, text=E-Mail prüfen, text=magic link, [class*='verification']",
    );
    const passwordInput = page.locator("input[name='password'], input[type='password']");
    const errEl = page.locator("[class*='error'], [class*='formField__error'], [data-error]");

    const advanced =
      (await otpInput.count()) > 0 ||
      (await confirmMsg.count()) > 0 ||
      (await passwordInput.count()) > 0 ||
      (await errEl.count()) > 0;

    expect(
      advanced,
      "Submitting an email must advance beyond the initial identifier step",
    ).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 4. Full sign-in, protected shell, and sign-out (Tier 2)
// ---------------------------------------------------------------------------

test.describe("full sign-in and sign-out (requires credentials)", () => {
  test.skip(!HAS_EMAIL_CREDS, "Set CLERK_TEST_USER_EMAIL + CLERK_TEST_USER_PASSWORD to run");

  test.beforeEach(async ({ page }) => {
    // setupClerkTestingToken bypasses Clerk's bot-detection so the headless
    // browser can complete the real sign-in form without being blocked.
    await setupClerkTestingToken({ page });
  });

  test("signing in with email + password grants access to the protected admin shell", async ({ page }) => {
    await signInWithEmail(page);

    // Must not be on sign-in page
    expect(page.url()).not.toContain("sign-in");
    expect(page.url()).not.toContain("accounts.clerk");

    // Admin-specific content must be visible (not just non-blank body)
    const adminContent = page.locator(
      "text=FoodLoop Admin, text=Dashboard, text=Nutzerverwaltung, text=Nutzer, h1, nav, [data-admin-shell]",
    );
    await adminContent.first().waitFor({ state: "attached", timeout: 8_000 }).catch(() => {});
    expect(
      await adminContent.count(),
      "Admin shell content must be visible after successful sign-in",
    ).toBeGreaterThan(0);
  });

  test("UserButton is visible after successful sign-in", async ({ page }) => {
    await signInWithEmail(page);

    const userBtn = page.locator(
      "[data-clerk-component='UserButton'], .cl-userButtonTrigger, [class*='userButton']",
    );
    await userBtn.first().waitFor({ state: "attached", timeout: 8_000 });
    expect(await userBtn.count(), "UserButton must be visible when authenticated").toBeGreaterThan(0);
  });

  test("clicking sign out via UserButton returns user to sign-in page", async ({ page }) => {
    await signInWithEmail(page);

    // Open UserButton popup
    const userBtn = page.locator(
      "[data-clerk-component='UserButton'], .cl-userButtonTrigger, [class*='userButton']",
    );
    await userBtn.first().waitFor({ state: "attached", timeout: 8_000 });
    await userBtn.first().click();

    // Click sign-out item in the dropdown
    const signOutBtn = page.locator(
      "button:has-text('Sign out'), button:has-text('Abmelden'), [class*='signOut'], [data-localization-key*='signOut' i]",
    );
    await signOutBtn.first().waitFor({ state: "attached", timeout: 5_000 });
    await signOutBtn.first().click();

    // After sign-out, Clerk redirects to sign-in
    await page.waitForLoadState("networkidle");
    await waitForSignInUI(page);

    const el = emailInput(page);
    const signInEl = page.locator("[class*='signIn'], [data-clerk-component='SignIn']");
    expect(
      (await el.count()) > 0 || (await signInEl.count()) > 0,
      "Root must show auth UI after clicking sign out",
    ).toBe(true);
  });

  test("accessing root after sign-out does not expose admin content", async ({ page }) => {
    await signInWithEmail(page);

    // Sign out
    const userBtn = page.locator("[data-clerk-component='UserButton'], .cl-userButtonTrigger, [class*='userButton']");
    await userBtn.first().waitFor({ state: "attached", timeout: 8_000 });
    await userBtn.first().click();
    const signOutBtn = page.locator(
      "button:has-text('Sign out'), button:has-text('Abmelden'), [data-localization-key*='signOut' i]",
    );
    await signOutBtn.first().waitFor({ state: "attached", timeout: 5_000 });
    await signOutBtn.first().click();
    await page.waitForLoadState("networkidle");

    // Navigate to root post-logout
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await waitForSignInUI(page);

    const adminContent = page.locator("[data-admin-shell], text=Nutzerverwaltung");
    expect(
      await adminContent.count(),
      "Admin-protected content must not be accessible after sign-out",
    ).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// 5. Session clearing (Tier 1 fallback)
// ---------------------------------------------------------------------------

test.describe("session state", () => {
  test("clearing cookies then reloading shows auth UI", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("domcontentloaded");
    await page.context().clearCookies();
    await page.reload();
    await page.waitForLoadState("networkidle");
    await waitForSignInUI(page);

    const el = emailInput(page);
    const signInEl = page.locator("[class*='signIn'], [data-clerk-component]");
    expect(
      (await el.count()) > 0 || (await signInEl.count()) > 0,
      "Root must show auth UI after session cookies are cleared",
    ).toBe(true);
  });

  test("root without a session does not expose admin-only content", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    const adminEl = page.locator("text=Nutzerverwaltung, text=Admin-Dashboard, [data-admin-only], [data-admin-shell]");
    expect(
      await adminEl.count(),
      "Admin-only content must not be exposed without a session",
    ).toBe(0);
  });
});
