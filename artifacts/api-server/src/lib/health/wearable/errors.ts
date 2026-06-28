/**
 * Shared error types for the wearable OAuth + sync path.
 */

/**
 * Thrown by a provider data fetcher when the provider API rejects the access
 * token with HTTP 401. The sync handler catches this to trigger a one-shot
 * token refresh + retry.
 */
export class WearableAuthError extends Error {
  readonly name = "WearableAuthError";
  readonly provider: string;

  constructor(provider: string) {
    super(`${provider} API returned 401 (access token rejected)`);
    Object.setPrototypeOf(this, new.target.prototype);
    this.provider = provider;
  }
}

/**
 * Thrown when refreshing the token itself fails (the refresh token was revoked
 * or expired). The connection is marked `status = "expired"` and the sync
 * handler responds 409 so the app can prompt the user to reconnect.
 */
export class ConnectionExpiredError extends Error {
  readonly name = "ConnectionExpiredError";
  readonly provider: string;

  constructor(provider: string) {
    super(`${provider} connection expired — refresh token rejected`);
    Object.setPrototypeOf(this, new.target.prototype);
    this.provider = provider;
  }
}
