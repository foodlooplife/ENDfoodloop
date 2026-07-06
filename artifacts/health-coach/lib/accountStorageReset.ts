import AsyncStorage from "@react-native-async-storage/async-storage";

const OWNER_KEY = "foodloop_account_owner_v1";
const GUEST_OWNER = "__guest__";

/**
 * FoodLoop persists a large amount of per-account state directly in
 * AsyncStorage (score history, health profile, coach/twin memory, billing/
 * tier caches, face-mesh samples, community state, ...) under flat,
 * non-namespaced keys (see `foodloop_state_v1` etc.). None of it is scoped
 * by Clerk user id.
 *
 * If a different account signs in on the same device — or a user signs out
 * and a new one signs in — every hook/context that eagerly hydrates from
 * AsyncStorage on mount would otherwise read the PREVIOUS account's data.
 * AppStateSyncManager could even upload that stale local blob to the new
 * account's server row. This is the concrete mechanism behind "I land in a
 * different account / no account at all".
 *
 * Fix: track which identity last owned local storage. Whenever the current
 * identity (Clerk userId, or a sentinel for signed-out/guest) differs from
 * the recorded owner, wipe ALL local storage before anything else in the
 * app tree gets a chance to hydrate from it. This must run and resolve
 * BEFORE FoodLoopProvider / ConnectStoreProvider mount — see
 * components/auth/AccountIdentityGate.tsx.
 */
export async function resetLocalAccountStateIfOwnerChanged(
  currentUserId: string | null,
): Promise<void> {
  const currentOwner = currentUserId ?? GUEST_OWNER;

  let recordedOwner: string | null = null;
  try {
    recordedOwner = await AsyncStorage.getItem(OWNER_KEY);
  } catch {
    // Unreadable storage — treat as unknown owner, fall through to reset.
  }

  if (recordedOwner === currentOwner) return;

  try {
    const allKeys = await AsyncStorage.getAllKeys();
    const keysToClear = allKeys.filter((k) => k !== OWNER_KEY);
    if (keysToClear.length > 0) {
      await AsyncStorage.multiRemove(keysToClear);
    }
  } catch {
    // Best-effort — even a partial clear is safer than leaving another
    // account's data readable by the next identity.
  }

  try {
    await AsyncStorage.setItem(OWNER_KEY, currentOwner);
  } catch {
    // Ignore — worst case we re-check (and safely no-op or retry) next launch.
  }
}
