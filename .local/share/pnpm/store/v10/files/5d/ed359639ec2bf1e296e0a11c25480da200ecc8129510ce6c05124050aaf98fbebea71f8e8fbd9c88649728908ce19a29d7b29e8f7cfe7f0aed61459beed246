import type { ClientResource, SignedInSessionResource } from '@clerk/shared/types';
import { type MutableRefObject } from 'react';
import type { TokenCache } from '../cache/types';
export type SyncableClerkInstance = {
    addListener?: (listener: () => void, options?: {
        skipInitialEmit?: boolean;
    }) => () => void;
    addOnLoaded?: (listener: () => void) => void;
    client?: ClientResource;
    handleUnauthenticated?: (options?: {
        broadcast?: boolean;
    }) => Promise<unknown>;
    loaded?: boolean;
    session?: SignedInSessionResource | null;
    setActive?: (params: {
        session: SignedInSessionResource | string | null;
    }) => Promise<void>;
    updateClient?: (client: ClientResource, options?: {
        __internal_dangerouslySkipEmit?: boolean;
    }) => void;
    __internal_reloadInitialResources?: () => void | Promise<void>;
};
export type NativeRefreshFromJsController = {
    cancel: () => void;
};
export type DeviceTokenCacheListener = (deviceToken: string | null) => void;
export declare function useSyncableTokenCache({ suppressTokenCacheNotificationsRef, tokenCache, tokenCacheListenersRef, }: {
    suppressTokenCacheNotificationsRef: MutableRefObject<number>;
    tokenCache: TokenCache | undefined;
    tokenCacheListenersRef: MutableRefObject<Set<DeviceTokenCacheListener>>;
}): TokenCache | undefined;
/**
 * Syncs JS SDK client changes to the native Clerk SDK so native components
 * (UserButton, UserProfileView) stay in sync after JS-owned resource changes.
 *
 * Must be rendered inside `ClerkReactProvider` so the Clerk instance has loaded
 * resources to emit.
 */
export declare function NativeClientSync({ clerkInstance, nativeRefreshFromJsControllerRef, suppressJsClientChangedRef, suppressTokenCacheNotificationsRef, tokenCache, tokenCacheListenersRef, }: {
    clerkInstance: SyncableClerkInstance | null | undefined;
    nativeRefreshFromJsControllerRef: MutableRefObject<NativeRefreshFromJsController | null>;
    suppressJsClientChangedRef: MutableRefObject<number>;
    suppressTokenCacheNotificationsRef: MutableRefObject<number>;
    tokenCache: TokenCache | undefined;
    tokenCacheListenersRef: MutableRefObject<Set<DeviceTokenCacheListener>>;
}): null;
export declare function useNativeClientBootstrap({ publishableKey, suppressTokenCacheNotificationsRef, tokenCache, clerkInstance, }: {
    publishableKey: string;
    suppressTokenCacheNotificationsRef: MutableRefObject<number>;
    tokenCache: TokenCache | undefined;
    clerkInstance: SyncableClerkInstance | null | undefined;
}): MutableRefObject<boolean>;
export declare function useNativeClientEventSync({ clerkInstance, isMountedRef, nativeRefreshFromJsControllerRef, suppressJsClientChangedRef, suppressTokenCacheNotificationsRef, tokenCache, }: {
    clerkInstance: SyncableClerkInstance | null | undefined;
    isMountedRef: MutableRefObject<boolean>;
    nativeRefreshFromJsControllerRef: MutableRefObject<NativeRefreshFromJsController | null>;
    suppressJsClientChangedRef: MutableRefObject<number>;
    suppressTokenCacheNotificationsRef: MutableRefObject<number>;
    tokenCache: TokenCache | undefined;
}): void;
//# sourceMappingURL=nativeClientSync.d.ts.map