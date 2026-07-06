import { useEffect, useState } from "react";
import { useAuth } from "@clerk/expo";
import { resetLocalAccountStateIfOwnerChanged } from "@/lib/accountStorageReset";

/**
 * Gates its children until local AsyncStorage has been verified — and, if
 * necessary, wiped — to belong to the CURRENT Clerk identity.
 *
 * Must wrap FoodLoopProvider / ConnectStoreProvider (and anything else that
 * hydrates from AsyncStorage on mount) so their hydrate effects never read a
 * previous account's cached data. Also naturally remounts those providers
 * whenever the identity changes (sign-out → sign-in as someone else),
 * resetting their in-memory React state back to defaults, not just storage.
 *
 * See lib/accountStorageReset.ts for why this exists.
 */
export function AccountIdentityGate({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isLoaded, userId } = useAuth();
  const currentOwner = isLoaded ? (userId ?? null) : undefined;
  const [readyForOwner, setReadyForOwner] = useState<string | null | undefined>(
    undefined,
  );

  useEffect(() => {
    if (currentOwner === undefined) return;
    let cancelled = false;
    void resetLocalAccountStateIfOwnerChanged(currentOwner).then(() => {
      if (!cancelled) setReadyForOwner(currentOwner);
    });
    return () => {
      cancelled = true;
    };
  }, [currentOwner]);

  if (currentOwner === undefined || readyForOwner !== currentOwner) {
    return null;
  }

  return <>{children}</>;
}
