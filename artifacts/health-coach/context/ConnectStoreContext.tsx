import React, { createContext, useContext } from "react";
import { useConnectStore, type ConnectStore } from "@/hooks/useConnectStore";

const ConnectStoreContext = createContext<ConnectStore | null>(null);

/**
 * Provides the single shared ConnectStore instance to the whole tree.
 * Wrap at the app root (inside FoodLoopProvider) so Today, Pillar, and
 * Connect screens all share the same persisted post list.
 */
export function ConnectStoreProvider({ children }: { children: React.ReactNode }) {
  const store = useConnectStore();
  return (
    <ConnectStoreContext.Provider value={store}>
      {children}
    </ConnectStoreContext.Provider>
  );
}

/**
 * Access the shared ConnectStore.  Must be rendered inside ConnectStoreProvider.
 */
export function useConnectStoreContext(): ConnectStore {
  const ctx = useContext(ConnectStoreContext);
  if (!ctx) throw new Error("useConnectStoreContext must be rendered inside ConnectStoreProvider");
  return ctx;
}
