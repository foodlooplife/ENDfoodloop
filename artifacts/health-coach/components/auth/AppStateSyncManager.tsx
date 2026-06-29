import { useEffect, useRef } from "react";
import { useAuth } from "@clerk/expo";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { downloadSyncState, uploadSyncState } from "@/lib/syncClient";
import { STORAGE_KEY } from "@/lib/syncStorageKey";
import { mergeSnapshots, type Snapshot } from "@/lib/snapshotMerge";

const UPLOAD_DEBOUNCE_MS = 4_000;

/**
 * Exponential-backoff retry delays (ms): 15s, 60s, 5min, 15min.
 * The next user-triggered state change resets the retry sequence.
 */
const RETRY_DELAYS_MS = [15_000, 60_000, 5 * 60_000, 15 * 60_000];

/**
 * AppStateSyncManager — Cloud sync background process.
 *
 * Conflict rule: last-writer-wins by `clientUpdatedAt` (whole-snapshot,
 * enforced atomically in SQL — see syncState.ts PUT route). The server
 * guarantees the row with the higher clientUpdatedAt is always kept with no
 * TOCTOU gap; both devices receive the winning snapshot in the response.
 *
 * Behaviour:
 * 1. Sign-in / cold start — downloads the server snapshot then picks a direction:
 *    - Server newer  → applyServerSnapshot (cross-device restore). The remote
 *      payload (plus a stamped _localUpdatedAt) is written to AsyncStorage so
 *      the NEXT cold start sees the correct data, not the old localBlob.
 *    - Local newer   → upload immediately (handles offline changes that survived
 *      an app restart because _localUpdatedAt is baked into the blob by persist()).
 *    - Equal         → no-op.
 * 2. State change (lastPersistAt) → debounce 4s → upload. On conflict the server
 *    returns the winning snapshot; AppStateSyncManager applies it locally.
 * 3. Network failures: exponential back-off retry (15s → 60s → 5min → 15min,
 *    up to 4 attempts). Next user action resets the sequence.
 * 4. Sign-out / unmount: all pending timers are cancelled immediately.
 * 5. Demo-mode accounts: isSignedIn + !demoMode guard — demo data is never uploaded
 *    to the server, keeping demo and real accounts strictly isolated.
 * 6. Score is never stored or applied — it is always recomputed deterministically
 *    from the restored inputs inside FoodLoopContext.
 */
export function AppStateSyncManager() {
  const { isSignedIn, getToken } = useAuth();
  const { lastPersistAt, applyServerSnapshot, demoMode } = useFoodLoop();

  const uploadTimer  = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryTimers  = useRef<ReturnType<typeof setTimeout>[]>([]);
  const isMounted    = useRef(true);
  const retryAttempt = useRef(0);

  useEffect(() => {
    isMounted.current = true;
    return () => { isMounted.current = false; };
  }, []);

  const clearAllTimers = () => {
    if (uploadTimer.current) { clearTimeout(uploadTimer.current); uploadTimer.current = null; }
    retryTimers.current.forEach(clearTimeout);
    retryTimers.current = [];
  };

  // Shared upload helper — schedules retries with exponential backoff on failure.
  // useRef keeps identity stable so retry closures don't capture stale state.
  const doUpload = useRef<((token: string, overrideTs?: number) => Promise<void>) | undefined>(undefined);
  doUpload.current = async (token: string, overrideTs?: number) => {
    const localRaw = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null);
    if (!localRaw || !isMounted.current) return;

    let blob: Record<string, unknown>;
    try { blob = JSON.parse(localRaw) as Record<string, unknown>; }
    catch { return; }

    const localUpdatedAt = overrideTs ?? (blob._localUpdatedAt as number | undefined) ?? Date.now();
    const clientUpdatedAt = new Date(localUpdatedAt).toISOString();

    const result = await uploadSyncState(token, blob, clientUpdatedAt);

    if (!isMounted.current) return;

    if (!result) {
      // Network / server error — schedule retry with back-off.
      const idx = Math.min(retryAttempt.current, RETRY_DELAYS_MS.length - 1);
      retryAttempt.current = idx + 1;
      const timer = setTimeout(async () => {
        if (!isMounted.current) return;
        const t = await getToken().catch(() => null);
        if (t && isMounted.current) await doUpload.current!(t);
      }, RETRY_DELAYS_MS[idx]);
      retryTimers.current.push(timer);
      return;
    }

    // Success — reset retry counter.
    retryAttempt.current = 0;

    const resultTs = new Date(result.clientUpdatedAt).getTime();
    if (resultTs !== localUpdatedAt && isMounted.current) {
      // The server returned a different snapshot than what we uploaded —
      // either a conflict (server had a newer version from another device) or
      // the server's timestamp changed. Apply a per-entity merge so independent
      // changes from both devices are preserved.
      const merged = mergeSnapshots(
        blob as Snapshot,
        result.payload as Snapshot,
        localUpdatedAt,
        resultTs,
      );
      const mergedTs = Date.now();
      const mergedWithTs = { ...merged, _localUpdatedAt: mergedTs };

      // Apply the merged result locally (this also writes it to AsyncStorage).
      applyServerSnapshot(mergedWithTs);

      // Re-upload so the server holds the merged state.
      // Use a short delay to avoid an immediate retry loop.
      const mergeToken = await getToken().catch(() => null);
      if (mergeToken && isMounted.current) {
        const reUpload = await uploadSyncState(
          mergeToken,
          mergedWithTs,
          new Date(mergedTs).toISOString(),
        );
        if (reUpload && isMounted.current) {
          // If re-upload also returned a different version, apply it directly
          // (no recursive merge — trust the server's merged state).
          const reUpTs = new Date(reUpload.clientUpdatedAt).getTime();
          if (reUpTs !== mergedTs) {
            const finalPayload = {
              ...(reUpload.payload as Snapshot),
              _localUpdatedAt: reUpTs,
            };
            applyServerSnapshot(finalPayload);
          }
        }
      }
    }
  };

  // On sign-in / cold start: compare local vs server and sync in the right direction.
  // Also guards against demo mode — demo data is never uploaded to the server.
  useEffect(() => {
    if (!isSignedIn || demoMode) {
      clearAllTimers();
      return;
    }

    let cancelled = false;
    void (async () => {
      const token = await getToken().catch(() => null);
      if (!token || cancelled) return;

      // Read local blob + its modification timestamp (survives restarts because
      // persist() bakes _localUpdatedAt into the blob).
      const localRaw = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null);
      let localUpdatedAt = 0;
      let localBlob: Record<string, unknown> | null = null;
      if (localRaw) {
        try {
          localBlob = JSON.parse(localRaw) as Record<string, unknown>;
          localUpdatedAt = (localBlob._localUpdatedAt as number | undefined) ?? 0;
        } catch { /* corrupt blob — treat as empty */ }
      }

      const remote = await downloadSyncState(token);
      if (cancelled || !isMounted.current) return;

      const remoteTs = remote ? new Date(remote.clientUpdatedAt).getTime() : 0;

      if (remoteTs > localUpdatedAt) {
        // Server is newer — apply the remote payload.
        // IMPORTANT: we pass the remote payload (+ _localUpdatedAt stamp) to
        // applyServerSnapshot, which then writes it to AsyncStorage. We do NOT
        // write localBlob over it — that would be the data-loss bug.
        const restorePayload = {
          ...(remote!.payload as Record<string, unknown>),
          _localUpdatedAt: remoteTs,
        };
        applyServerSnapshot(restorePayload);
        // applyServerSnapshot already writes to AsyncStorage — no extra write needed.
      } else if (localUpdatedAt > remoteTs && localBlob) {
        // Local is newer (offline changes that survived a restart) — upload immediately.
        await doUpload.current!(token, localUpdatedAt);
      }
      // Equal timestamps → no-op.
    })();

    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedIn, demoMode]);

  // On every state change: debounce and upload.
  // Guard: skip for demo-mode or unsigned-in users.
  useEffect(() => {
    if (!isSignedIn || demoMode || lastPersistAt === 0) return;

    // A new user-triggered change resets backoff and cancels pending timers.
    clearAllTimers();
    retryAttempt.current = 0;

    uploadTimer.current = setTimeout(() => {
      void (async () => {
        const token = await getToken().catch(() => null);
        if (!token || !isMounted.current) return;
        await doUpload.current!(token, lastPersistAt);
      })();
    }, UPLOAD_DEBOUNCE_MS);

    return () => {
      if (uploadTimer.current) { clearTimeout(uploadTimer.current); uploadTimer.current = null; }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedIn, demoMode, lastPersistAt]);

  // Cleanup on unmount.
  useEffect(() => {
    return clearAllTimers;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
