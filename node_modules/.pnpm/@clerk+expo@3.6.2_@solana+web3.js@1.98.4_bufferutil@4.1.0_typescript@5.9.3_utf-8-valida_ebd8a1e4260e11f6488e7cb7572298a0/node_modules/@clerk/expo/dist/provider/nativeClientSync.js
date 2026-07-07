Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
let src_cache = require("../cache");
let react = require("react");
let src_utils_native_module = require("../utils/native-module");
let react_native = require("react-native");
let src_constants = require("../constants");
let src_hooks_useNativeClientEvents = require("../hooks/useNativeClientEvents");

//#region src/provider/nativeClientSync.tsx
const tokenCacheReadTimeoutMs = 1e3;
const nativeDeviceTokenPollIntervalMs = 100;
const nativeDeviceTokenAvailabilityTimeoutMs = 3e3;
const nativeClientSyncSourceIdPrefix = "clerk-expo-js-sync";
function delay(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}
function useSyncableTokenCache({ suppressTokenCacheNotificationsRef, tokenCache, tokenCacheListenersRef }) {
	return (0, react.useMemo)(() => {
		const effectiveTokenCache = tokenCache ?? (react_native.Platform.OS === "ios" || react_native.Platform.OS === "android" ? src_cache.MemoryTokenCache : void 0);
		if (!effectiveTokenCache) return;
		const notifyDeviceTokenListeners = (deviceToken) => {
			if (suppressTokenCacheNotificationsRef.current > 0) return;
			for (const listener of tokenCacheListenersRef.current) listener(deviceToken);
		};
		return {
			getToken: (key) => effectiveTokenCache.getToken(key),
			saveToken: async (key, token) => {
				await effectiveTokenCache.saveToken(key, token);
				if (key === src_constants.CLERK_CLIENT_JWT_KEY) notifyDeviceTokenListeners(token);
			},
			clearToken: async (key) => {
				await effectiveTokenCache.clearToken?.(key);
				if (key === src_constants.CLERK_CLIENT_JWT_KEY) notifyDeviceTokenListeners(null);
			}
		};
	}, [
		suppressTokenCacheNotificationsRef,
		tokenCache,
		tokenCacheListenersRef
	]);
}
async function readNativeDeviceToken({ waitForToken }) {
	const ClerkExpo = src_utils_native_module.ClerkExpoModule;
	if (!ClerkExpo?.getClientToken) return null;
	const startedAt = Date.now();
	let remainingMs = nativeDeviceTokenAvailabilityTimeoutMs;
	do {
		const nativeDeviceToken = await ClerkExpo.getClientToken();
		if (nativeDeviceToken) return nativeDeviceToken;
		if (!waitForToken) return null;
		remainingMs = nativeDeviceTokenAvailabilityTimeoutMs - (Date.now() - startedAt);
		if (remainingMs <= 0) return null;
		await delay(Math.min(nativeDeviceTokenPollIntervalMs, remainingMs));
	} while (remainingMs > 0);
	return null;
}
async function syncDeviceTokenToCache(tokenCache, deviceToken) {
	if (deviceToken) {
		await tokenCache?.saveToken(src_constants.CLERK_CLIENT_JWT_KEY, deviceToken);
		return;
	}
	await tokenCache?.clearToken?.(src_constants.CLERK_CLIENT_JWT_KEY);
}
async function syncDeviceTokenToCacheWithoutNotifying({ deviceToken, suppressTokenCacheNotificationsRef, tokenCache }) {
	suppressTokenCacheNotificationsRef.current += 1;
	try {
		await syncDeviceTokenToCache(tokenCache, deviceToken);
	} finally {
		suppressTokenCacheNotificationsRef.current = Math.max(0, suppressTokenCacheNotificationsRef.current - 1);
	}
}
async function syncNativeDeviceTokenToCache({ deviceToken, suppressTokenCacheNotificationsRef, tokenCache }) {
	if (suppressTokenCacheNotificationsRef) {
		await syncDeviceTokenToCacheWithoutNotifying({
			deviceToken,
			suppressTokenCacheNotificationsRef,
			tokenCache
		});
		return;
	}
	await syncDeviceTokenToCache(tokenCache, deviceToken);
}
function getDefaultSignedInSession(client) {
	if (!client) return null;
	if (client.lastActiveSessionId) {
		const lastActiveSession = client.signedInSessions.find((session) => session.id === client.lastActiveSessionId);
		if (lastActiveSession) return lastActiveSession;
	}
	return client.signedInSessions[0] ?? null;
}
async function refreshJsClientFromServer(clerkInstance) {
	const client = clerkInstance.client;
	if (typeof client?.fetch !== "function" || typeof clerkInstance.updateClient !== "function") return null;
	const refreshedClient = await client.fetch({ fetchMaxTries: 1 });
	clerkInstance.updateClient(refreshedClient);
	return refreshedClient;
}
async function refreshJsClientFromNativeState({ clerkInstance, nativeDeviceToken, reloadInitialResources, shouldSyncDeviceToken = true, suppressTokenCacheNotificationsRef, tokenCache }) {
	if (shouldSyncDeviceToken) await syncNativeDeviceTokenToCache({
		deviceToken: nativeDeviceToken,
		suppressTokenCacheNotificationsRef,
		tokenCache
	});
	if (await refreshJsClientFromServer(clerkInstance)) {
		await reconcileJsActiveSessionFromClient({ clerkInstance });
		return true;
	}
	if (reloadInitialResources && typeof clerkInstance.__internal_reloadInitialResources === "function") {
		await clerkInstance.__internal_reloadInitialResources();
		await reconcileJsActiveSessionFromClient({ clerkInstance });
		return Boolean(getDefaultSignedInSession(clerkInstance.client));
	}
	return false;
}
async function reloadJsClientFromNativeState({ clerkInstance, nativeDeviceToken, suppressTokenCacheNotificationsRef, tokenCache }) {
	await syncNativeDeviceTokenToCache({
		deviceToken: nativeDeviceToken,
		suppressTokenCacheNotificationsRef,
		tokenCache
	});
	await clerkInstance.__internal_reloadInitialResources?.();
	await reconcileJsActiveSessionFromClient({ clerkInstance });
	return Boolean(getDefaultSignedInSession(clerkInstance.client));
}
async function recoverJsClientFromNativeDeviceToken({ clerkInstance, error, suppressTokenCacheNotificationsRef, tokenCache }) {
	const nativeDeviceToken = await readNativeDeviceToken({ waitForToken: false });
	if (!nativeDeviceToken) return false;
	try {
		return await reloadJsClientFromNativeState({
			clerkInstance,
			nativeDeviceToken,
			suppressTokenCacheNotificationsRef,
			tokenCache
		});
	} catch (recoveryError) {
		return false;
	}
}
async function reconcileJsActiveSessionFromClient({ clerkInstance }) {
	const fallbackSession = getDefaultSignedInSession(clerkInstance.client);
	if (!fallbackSession || typeof clerkInstance.setActive !== "function") return;
	const currentSession = clerkInstance.session;
	if ((currentSession ? clerkInstance.client?.signedInSessions.some((session) => session.id === currentSession.id) : false) && currentSession?.id === fallbackSession.id) return;
	await clerkInstance.setActive({ session: fallbackSession });
}
async function runWithSuppressedJsClientChanges(suppressJsClientChangedRef, task) {
	if (!suppressJsClientChangedRef) return task();
	suppressJsClientChangedRef.current += 1;
	try {
		return await task();
	} finally {
		suppressJsClientChangedRef.current = Math.max(0, suppressJsClientChangedRef.current - 1);
	}
}
function mergePendingNativeRefreshOptions(current, next) {
	if (!current) return next;
	const merged = {
		didChangeClient: current.didChangeClient || next.didChangeClient,
		didChangeDeviceToken: current.didChangeDeviceToken || next.didChangeDeviceToken
	};
	if ("deviceToken" in current) merged.deviceToken = current.deviceToken ?? null;
	if ("deviceToken" in next) merged.deviceToken = next.deviceToken ?? null;
	return merged;
}
async function getCachedDeviceToken(tokenCache) {
	if (!tokenCache) return null;
	let timeoutId;
	try {
		return await Promise.race([tokenCache.getToken(src_constants.CLERK_CLIENT_JWT_KEY), new Promise((resolve) => {
			timeoutId = setTimeout(() => resolve(null), tokenCacheReadTimeoutMs);
		})]) ?? null;
	} finally {
		if (timeoutId) clearTimeout(timeoutId);
	}
}
async function syncNativeClientToJs({ clerkInstance, nativeRefreshFromJsControllerRef, nativeClientEvent, suppressJsClientChangedRef, suppressTokenCacheNotificationsRef, tokenCache }) {
	const didChangeClient = nativeClientEvent?.changed.client ?? true;
	const didChangeDeviceToken = nativeClientEvent?.changed.deviceToken ?? true;
	if (!didChangeClient && !didChangeDeviceToken) return;
	const nativeDeviceToken = nativeClientEvent ? nativeClientEvent.deviceToken : await readNativeDeviceToken({ waitForToken: true });
	if (!nativeDeviceToken && !nativeClientEvent) return;
	await runWithSuppressedJsClientChanges(suppressJsClientChangedRef, async () => {
		nativeRefreshFromJsControllerRef?.current?.cancel();
		await refreshJsClientFromNativeState({
			clerkInstance,
			nativeDeviceToken,
			reloadInitialResources: true,
			shouldSyncDeviceToken: didChangeDeviceToken,
			suppressTokenCacheNotificationsRef,
			tokenCache
		});
	});
}
/**
* Syncs JS SDK client changes to the native Clerk SDK so native components
* (UserButton, UserProfileView) stay in sync after JS-owned resource changes.
*
* Must be rendered inside `ClerkReactProvider` so the Clerk instance has loaded
* resources to emit.
*/
function NativeClientSync({ clerkInstance, nativeRefreshFromJsControllerRef, suppressJsClientChangedRef, suppressTokenCacheNotificationsRef, tokenCache, tokenCacheListenersRef }) {
	const isRefreshingNativeFromJsRef = (0, react.useRef)(false);
	const pendingNativeRefreshRef = (0, react.useRef)(null);
	const nativeRefreshGenerationRef = (0, react.useRef)(0);
	const cancelNativeRefreshFromJs = (0, react.useCallback)(() => {
		pendingNativeRefreshRef.current = null;
		nativeRefreshGenerationRef.current += 1;
		isRefreshingNativeFromJsRef.current = false;
	}, []);
	(0, react.useEffect)(() => {
		nativeRefreshFromJsControllerRef.current = { cancel: cancelNativeRefreshFromJs };
		return () => {
			if (nativeRefreshFromJsControllerRef.current?.cancel === cancelNativeRefreshFromJs) nativeRefreshFromJsControllerRef.current = null;
		};
	}, [cancelNativeRefreshFromJs, nativeRefreshFromJsControllerRef]);
	(0, react.useEffect)(() => {
		if (!clerkInstance || typeof clerkInstance.updateClient !== "function" || typeof clerkInstance.setActive !== "function") return;
		const originalUpdateClient = clerkInstance.updateClient.bind(clerkInstance);
		let isReconcilingRemovedActiveSession = false;
		const updateClient = (newClient, options) => {
			const currentSessionId = clerkInstance.session?.id;
			const fallbackSession = getDefaultSignedInSession(newClient);
			const currentSessionWasRemoved = currentSessionId ? !newClient.signedInSessions.some((session) => session.id === currentSessionId) : false;
			const alreadyReconcilingRemovedActiveSession = isReconcilingRemovedActiveSession;
			if ((currentSessionWasRemoved || alreadyReconcilingRemovedActiveSession) && fallbackSession) {
				isReconcilingRemovedActiveSession = true;
				originalUpdateClient(newClient, { __internal_dangerouslySkipEmit: true });
				if (alreadyReconcilingRemovedActiveSession) return;
				runWithSuppressedJsClientChanges(suppressJsClientChangedRef, async () => {
					try {
						await clerkInstance.setActive?.({ session: fallbackSession });
					} catch (error) {
						originalUpdateClient(newClient, options);
					} finally {
						isReconcilingRemovedActiveSession = false;
					}
				});
				return;
			}
			if (options) {
				originalUpdateClient(newClient, options);
				return;
			}
			originalUpdateClient(newClient);
		};
		clerkInstance.updateClient = updateClient;
		return () => {
			if (clerkInstance.updateClient === updateClient) clerkInstance.updateClient = originalUpdateClient;
		};
	}, [clerkInstance, suppressJsClientChangedRef]);
	const queueNativeRefreshFromJs = (0, react.useCallback)((options) => {
		if (isRefreshingNativeFromJsRef.current) {
			pendingNativeRefreshRef.current = mergePendingNativeRefreshOptions(pendingNativeRefreshRef.current, options);
			nativeRefreshGenerationRef.current += 1;
			return;
		}
		const initialGeneration = nativeRefreshGenerationRef.current + 1;
		nativeRefreshGenerationRef.current = initialGeneration;
		isRefreshingNativeFromJsRef.current = true;
		const refreshNativeFromJsClient = async (options, generation) => {
			const ClerkExpo = src_utils_native_module.ClerkExpoModule;
			if (!ClerkExpo || generation !== nativeRefreshGenerationRef.current) return;
			const deviceToken = options.didChangeDeviceToken ? options.deviceToken ?? null : null;
			if (generation !== nativeRefreshGenerationRef.current) return;
			const sourceId = `${nativeClientSyncSourceIdPrefix}-${generation}`;
			await ClerkExpo.syncClientStateFromJs(deviceToken, sourceId, options.didChangeClient, options.didChangeDeviceToken);
		};
		let latestRunGeneration = initialGeneration;
		(async () => {
			let pendingOptions = options;
			let generation = initialGeneration;
			do {
				latestRunGeneration = generation;
				pendingNativeRefreshRef.current = null;
				try {
					await refreshNativeFromJsClient(pendingOptions, generation);
				} catch (error) {}
				pendingOptions = pendingNativeRefreshRef.current ?? {
					didChangeClient: false,
					didChangeDeviceToken: false
				};
				if (pendingNativeRefreshRef.current !== null) {
					generation = nativeRefreshGenerationRef.current + 1;
					nativeRefreshGenerationRef.current = generation;
				}
			} while (pendingNativeRefreshRef.current !== null);
		})().finally(() => {
			if (latestRunGeneration === nativeRefreshGenerationRef.current || pendingNativeRefreshRef.current === null) isRefreshingNativeFromJsRef.current = false;
		});
	}, []);
	(0, react.useEffect)(() => {
		const listener = (deviceToken) => {
			queueNativeRefreshFromJs({
				deviceToken,
				didChangeClient: false,
				didChangeDeviceToken: true
			});
		};
		const tokenCacheListeners = tokenCacheListenersRef.current;
		tokenCacheListeners.add(listener);
		return () => {
			tokenCacheListeners.delete(listener);
		};
	}, [queueNativeRefreshFromJs, tokenCacheListenersRef]);
	(0, react.useEffect)(() => {
		if (!clerkInstance || typeof clerkInstance.handleUnauthenticated !== "function") return;
		const originalHandleUnauthenticated = clerkInstance.handleUnauthenticated.bind(clerkInstance);
		let isHandlingUnauthenticated = false;
		const handleUnauthenticated = async (options) => {
			if (isHandlingUnauthenticated) return;
			isHandlingUnauthenticated = true;
			try {
				return await runWithSuppressedJsClientChanges(suppressJsClientChangedRef, async () => {
					try {
						if (await refreshJsClientFromNativeState({
							clerkInstance,
							nativeDeviceToken: await readNativeDeviceToken({ waitForToken: false }),
							reloadInitialResources: false,
							suppressTokenCacheNotificationsRef,
							tokenCache
						})) return;
					} catch (error) {
						if (await recoverJsClientFromNativeDeviceToken({
							clerkInstance,
							error,
							suppressTokenCacheNotificationsRef,
							tokenCache
						})) return;
					}
					return originalHandleUnauthenticated(options);
				});
			} finally {
				isHandlingUnauthenticated = false;
			}
		};
		clerkInstance.handleUnauthenticated = handleUnauthenticated;
		return () => {
			if (clerkInstance.handleUnauthenticated === handleUnauthenticated) clerkInstance.handleUnauthenticated = originalHandleUnauthenticated;
		};
	}, [
		clerkInstance,
		suppressJsClientChangedRef,
		suppressTokenCacheNotificationsRef,
		tokenCache
	]);
	(0, react.useEffect)(() => {
		if (!clerkInstance || typeof clerkInstance.addListener !== "function") return;
		const unsubscribe = clerkInstance.addListener(() => {
			if (suppressJsClientChangedRef.current > 0) return;
			queueNativeRefreshFromJs({
				didChangeClient: true,
				didChangeDeviceToken: false
			});
		}, { skipInitialEmit: true });
		return () => {
			unsubscribe();
		};
	}, [
		clerkInstance,
		queueNativeRefreshFromJs,
		suppressJsClientChangedRef
	]);
	return null;
}
function useNativeClientBootstrap({ publishableKey, suppressTokenCacheNotificationsRef, tokenCache, clerkInstance }) {
	const initStartedRef = (0, react.useRef)(false);
	const nativeClientSyncedRef = (0, react.useRef)(false);
	const isMountedRef = (0, react.useRef)(true);
	(0, react.useEffect)(() => {
		initStartedRef.current = false;
		nativeClientSyncedRef.current = false;
	}, [publishableKey]);
	(0, react.useEffect)(() => {
		isMountedRef.current = true;
		if ((react_native.Platform.OS === "ios" || react_native.Platform.OS === "android") && publishableKey && !initStartedRef.current) {
			initStartedRef.current = true;
			const configureNativeClerk = async () => {
				try {
					const ClerkExpo = src_utils_native_module.ClerkExpoModule;
					if (ClerkExpo?.configure) {
						await ClerkExpo.configure(publishableKey, null);
						if (!isMountedRef.current) return;
						let cachedDeviceToken = null;
						try {
							cachedDeviceToken = await getCachedDeviceToken(tokenCache);
						} catch (e) {}
						if (cachedDeviceToken) {
							await ClerkExpo.configure(publishableKey, cachedDeviceToken);
							if (!isMountedRef.current) return;
						}
						if (clerkInstance) {
							const waitForLoad = () => {
								return new Promise((resolve) => {
									if (clerkInstance.loaded) resolve();
									else if (typeof clerkInstance.addOnLoaded === "function") clerkInstance.addOnLoaded(() => resolve());
									else resolve();
								});
							};
							await waitForLoad();
							if (!isMountedRef.current) return;
							if (!nativeClientSyncedRef.current) {
								nativeClientSyncedRef.current = true;
								await syncNativeClientToJs({
									clerkInstance,
									suppressTokenCacheNotificationsRef,
									tokenCache
								});
							}
						}
					}
				} catch (error) {
					if (error instanceof Error && error.message.includes("Cannot find native module")) {}
				}
			};
			configureNativeClerk();
		}
		return () => {
			isMountedRef.current = false;
		};
	}, [
		publishableKey,
		suppressTokenCacheNotificationsRef,
		tokenCache,
		clerkInstance
	]);
	return isMountedRef;
}
function useNativeClientEventSync({ clerkInstance, isMountedRef, nativeRefreshFromJsControllerRef, suppressJsClientChangedRef, suppressTokenCacheNotificationsRef, tokenCache }) {
	const { nativeClientEvent } = (0, src_hooks_useNativeClientEvents.useNativeClientEvents)();
	(0, react.useEffect)(() => {
		if (!nativeClientEvent || !clerkInstance) return;
		if (nativeClientEvent.sourceId?.startsWith(nativeClientSyncSourceIdPrefix)) return;
		const syncNativeClientStateToJs = async () => {
			try {
				if (!isMountedRef.current) return;
				await syncNativeClientToJs({
					clerkInstance,
					nativeRefreshFromJsControllerRef,
					nativeClientEvent,
					suppressJsClientChangedRef,
					suppressTokenCacheNotificationsRef,
					tokenCache
				});
			} catch (error) {
				console.error(`[ClerkProvider] Failed to sync native client state:`, error);
			}
		};
		syncNativeClientStateToJs();
	}, [
		nativeClientEvent,
		clerkInstance,
		isMountedRef,
		nativeRefreshFromJsControllerRef,
		suppressJsClientChangedRef,
		suppressTokenCacheNotificationsRef,
		tokenCache
	]);
}

//#endregion
exports.NativeClientSync = NativeClientSync;
exports.useNativeClientBootstrap = useNativeClientBootstrap;
exports.useNativeClientEventSync = useNativeClientEventSync;
exports.useSyncableTokenCache = useSyncableTokenCache;
//# sourceMappingURL=nativeClientSync.js.map