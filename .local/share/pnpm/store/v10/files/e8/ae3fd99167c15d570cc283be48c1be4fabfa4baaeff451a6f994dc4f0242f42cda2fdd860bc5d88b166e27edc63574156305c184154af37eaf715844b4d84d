Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
const require_runtime = require('../../_virtual/_rolldown/runtime.js');
let _clerk_shared_error = require("@clerk/shared/error");
let src_cache_MemoryTokenCache = require("../../cache/MemoryTokenCache");
let src_cache = require("../../cache");
let src_utils_errors = require("../../utils/errors");
let react_native = require("react-native");
let package_json = require("../../../package.json");
package_json = require_runtime.__toESM(package_json);
let src_utils_runtime = require("../../utils/runtime");
let src_constants = require("../../constants");
let src_errorThrower = require("../../errorThrower");

//#region src/provider/singleton/createClerkInstance.ts
function hasOwnOption(options, key) {
	return !!options && Object.prototype.hasOwnProperty.call(options, key);
}
let __internal_clerk;
let __internal_clerkOptions;
/**
* Resolves the next native singleton config while preserving existing values for omitted options.
* A publishable key change starts from a clean proxy/domain config unless those values are
* explicitly provided alongside the new key.
*/
function getUpdatedClerkOptions(currentOptions, nextOptions) {
	const hasNextProxyUrl = hasOwnOption(nextOptions, "proxyUrl");
	const hasNextDomain = hasOwnOption(nextOptions, "domain");
	const hasKeyChanged = !!currentOptions && typeof nextOptions?.publishableKey !== "undefined" && nextOptions.publishableKey !== currentOptions.publishableKey;
	const hasProxyChanged = !!currentOptions && hasNextProxyUrl && nextOptions.proxyUrl !== currentOptions.proxyUrl;
	const hasDomainChanged = !!currentOptions && hasNextDomain && nextOptions.domain !== currentOptions.domain;
	return {
		hasConfigChanged: hasKeyChanged || hasProxyChanged || hasDomainChanged,
		options: {
			publishableKey: nextOptions?.publishableKey ?? currentOptions?.publishableKey ?? "",
			proxyUrl: hasKeyChanged ? nextOptions?.proxyUrl : hasNextProxyUrl ? nextOptions.proxyUrl : currentOptions?.proxyUrl,
			domain: hasKeyChanged ? nextOptions?.domain : hasNextDomain ? nextOptions.domain : currentOptions?.domain
		}
	};
}
function createClerkInstance(ClerkClass) {
	return (options) => {
		const { tokenCache = src_cache_MemoryTokenCache.MemoryTokenCache, __experimental_resourceCache: createResourceCache } = options || {};
		const { hasConfigChanged, options: { publishableKey, proxyUrl, domain } } = getUpdatedClerkOptions(__internal_clerkOptions, options);
		if (!__internal_clerk && !publishableKey) src_errorThrower.errorThrower.throwMissingPublishableKeyError();
		if (!__internal_clerk || hasConfigChanged) {
			(0, src_utils_errors.assertValidProxyUrl)(proxyUrl);
			if (hasConfigChanged) tokenCache.clearToken?.(src_constants.CLERK_CLIENT_JWT_KEY);
			const getToken = (key) => tokenCache.getToken(key);
			const saveToken = (key, token) => tokenCache.saveToken(key, token);
			__internal_clerkOptions = {
				publishableKey,
				proxyUrl,
				domain
			};
			__internal_clerk = new ClerkClass(publishableKey, {
				proxyUrl,
				domain
			});
			if (react_native.Platform.OS === "ios" || react_native.Platform.OS === "android") {
				__internal_clerk.__internal_createPublicCredentials = (publicKeyCredential) => {
					return options?.__experimental_passkeys?.create ? options?.__experimental_passkeys?.create(publicKeyCredential) : src_errorThrower.errorThrower.throw("create() for passkeys is missing");
				};
				__internal_clerk.__internal_getPublicCredentials = ({ publicKeyOptions }) => {
					return options?.__experimental_passkeys?.get ? options?.__experimental_passkeys?.get({ publicKeyOptions }) : src_errorThrower.errorThrower.throw("get() for passkeys is missing");
				};
				__internal_clerk.__internal_isWebAuthnSupported = () => {
					return options?.__experimental_passkeys?.isSupported ? options?.__experimental_passkeys?.isSupported() : src_errorThrower.errorThrower.throw("isSupported() for passkeys is missing");
				};
				__internal_clerk.__internal_isWebAuthnAutofillSupported = () => {
					return options?.__experimental_passkeys?.isAutoFillSupported ? options?.__experimental_passkeys?.isAutoFillSupported() : src_errorThrower.errorThrower.throw("isSupported() for passkeys is missing");
				};
				__internal_clerk.__internal_isWebAuthnPlatformAuthenticatorSupported = () => {
					return Promise.resolve(true);
				};
				const isClerkNetworkError = (err) => (0, _clerk_shared_error.isClerkRuntimeError)(err) && err.code === "network_error";
				if (createResourceCache) {
					const retryInitilizeResourcesFromFAPI = async () => {
						try {
							await __internal_clerk?.__internal_reloadInitialResources();
						} catch (err) {
							if (isClerkNetworkError(err) || !(0, _clerk_shared_error.is4xxError)(err)) {
								const timeout = isClerkNetworkError(err) ? 2e3 : 1e4;
								setTimeout(() => void retryInitilizeResourcesFromFAPI(), timeout);
							}
						}
					};
					src_cache.EnvironmentResourceCache.init({
						publishableKey,
						storage: createResourceCache
					});
					src_cache.ClientResourceCache.init({
						publishableKey,
						storage: createResourceCache
					});
					src_cache.SessionJWTCache.init({
						publishableKey,
						storage: createResourceCache
					});
					__internal_clerk.addListener(({ client }) => {
						const environment = __internal_clerk?.__internal_environment;
						if (environment) src_cache.EnvironmentResourceCache.save(environment.__internal_toSnapshot());
						if (client) {
							src_cache.ClientResourceCache.save(client.__internal_toSnapshot());
							if (client.lastActiveSessionId) {
								const token = client.signedInSessions.find((s) => s.id === client.lastActiveSessionId)?.lastActiveToken?.getRawString();
								if (token) src_cache.SessionJWTCache.save(token);
							} else src_cache.SessionJWTCache.remove();
						}
					});
					__internal_clerk.__internal_getCachedResources = async () => {
						let environment = await src_cache.EnvironmentResourceCache.load();
						let client = await src_cache.ClientResourceCache.load();
						if (!environment || !client) {
							environment = src_cache.DUMMY_CLERK_ENVIRONMENT_RESOURCE;
							client = src_cache.DUMMY_CLERK_CLIENT_RESOURCE;
							setTimeout(() => void retryInitilizeResourcesFromFAPI(), 3e3);
						}
						return {
							client,
							environment
						};
					};
				}
			}
			__internal_clerk.__internal_onBeforeRequest(async (requestInit) => {
				requestInit.credentials = "omit";
				requestInit.url?.searchParams.append("_is_native", "1");
				const jwt = await getToken(src_constants.CLERK_CLIENT_JWT_KEY);
				requestInit.headers.set("authorization", jwt || "");
				if ((0, src_utils_runtime.isNative)()) {
					requestInit.headers.set("x-mobile", "1");
					requestInit.headers.set("x-expo-sdk-version", package_json.default.version);
				}
			});
			__internal_clerk.__internal_onAfterResponse(async (_, response) => {
				const authHeader = response.headers.get("authorization");
				if (authHeader) await saveToken(src_constants.CLERK_CLIENT_JWT_KEY, authHeader);
			});
		}
		return __internal_clerk;
	};
}

//#endregion
exports.createClerkInstance = createClerkInstance;
//# sourceMappingURL=createClerkInstance.js.map