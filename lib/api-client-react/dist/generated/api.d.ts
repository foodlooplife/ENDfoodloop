import type { QueryKey, UseMutationOptions, UseMutationResult, UseQueryOptions, UseQueryResult } from '@tanstack/react-query';
import type { AddCommunityCommentBody, AddPartnerNoteInput, AdminCostsResponse, AdminGenerateArticleBody, AdminKpisResponse, AdminListArticlesParams, AdminOverviewResponse, AdminPartnerNoteResponse, AdminRunningAnalyticsResponse, AdminUpdateArticleBody, ApprovePartnerInput, ArticleFull, AuditLogEntry, BillingAddressRequest, BillingAddressResponse, BillingPlansResponse, BillingSubscriptionResponse, CheckoutRequest, CheckoutResponse, CoachMessageInput, CoachPlanInput, CoachSummaryResponse, CoachTextResponse, CommunityCommentItem, CommunityFeedResponse, CommunityPostItem, ConnectBooking, ConnectBookingsResponse, ConnectFriendRequestsResponse, ConnectFriendship, ConnectReportItem, ConnectSlotsResponse, ConnectStoryItem, ConnectVerificationApplicationItem, ConsentBlock, ConsentMutationRequest, ContentReport, CreateCommunityPostInput, CreateConnectBookingInput, CreateConnectStoryInput, CreateShopOrderInput, DailyHealthSummary, ErrorResponse, ExportPrivacyDataParams, FeatureFlag, FhirBundle, GenerateArticleTodayBody, GetAdminKpisParams, GetCommunityFeedParams, GetConnectVerificationStatus200, GetScoreExplanationParams, GetWearableOAuthUrlParams, GetWrappedCurrentParams, HealthConnectInput, HealthConnection, HealthDeleteInput, HealthDeleteResult, HealthDisconnectInput, HealthImportInput, HealthImportResult, HealthImportSummary, HealthMetric, HealthStatus, HealthSyncInput, HealthSyncResult, ListAdminShopOrders200, ListAdminShopOrdersParams, ListAdminShopProducts200, ListAdminShopProductsParams, ListArticles200, ListArticlesParams, ListConnectChallenges200, ListConnectFriends200, ListConnectNotifications200, ListConnectReportsParams, ListConnectStories200, ListConnectVerificationApplicationsParams, ListContentReportsParams, ListHealthMetricsParams, ListPartnerApplicationsParams, ListPrivacyRequestsParams, ListRecommendationsTodayParams, ListSavedConnectPosts200, ListScoreHistoryParams, ListShopProducts200, ListShopProductsParams, MailSendResult, MarkArticleRead200, MarkArticleReadBody, NotificationSendResult, OutcomeFeedback, PartnerApplicationActionResponse, PartnerApplicationDetail, PartnerApplicationSummary, PartnerBookingStatusInput, PartnerBookingsResponse, PartnerProfile, PartnerRecommendation, PillarProtocolResponse, PortalRequest, PortalResponse, PrivacyConnection, PrivacyExport, PrivacyRequest, PushToken, PushTokenInput, PushTokenRef, PutSyncStateRequest, Recommendation, RecommendationGenerateInput, RejectPartnerInput, ReminderInput, ReportCommunityPostBody, RequestPartnerInfoInput, ResolveConnectReportBody, ResolveContentReportRequest, ReviewConnectVerificationApplicationInput, RewardTrigger, SavePaymentMethodRequest, SavePaymentMethodResponse, Score, ScoreExplanation, ScoreModelChange, ScorePoint, ScoreRecomputeInput, SearchConnectUsers200, SearchConnectUsersParams, SetConnectPublicPosting200, SetConnectPublicPostingBody, SetConnectUserPublicPosting200, SetConnectUserPublicPostingBody, SetConnectUserVerification200, SetConnectUserVerificationBody, SetFeatureFlagRequest, SetupIntentResponse, ShopOrderResponse, ShopProductItem, StorageUploadRequestInput, StorageUploadUrlResult, SubmitConnectVerificationApplicationInput, SubmitOutcomeFeedbackInput, SubmitPartnerInput, SyncStateResponse, ToggleCommunityReaction200, ToggleCommunityReactionBody, TriggerRewardRequest, UpdateAdminArticleSettingsBody, UpdatePartnerProfileInput, UpdatePrivacyRequestRequest, UpdateUserRequest, UpgradeRequiredResponse, UpsertPartnerRecommendationRequest, UpsertShopProductInput, User, WearableOAuthUrl, WearableSyncInput, WearableSyncResult, WrappedData, WrappedSummary } from './api.schemas';
import { customFetch } from '../custom-fetch';
import type { ErrorType, BodyType } from '../custom-fetch';
type AwaitedInput<T> = PromiseLike<T> | T;
type Awaited<O> = O extends AwaitedInput<infer T> ? T : never;
type SecondParameter<T extends (...args: never) => unknown> = Parameters<T>[1];
export declare const getHealthCheckUrl: () => string;
/**
 * Returns server health status
 * @summary Health check
 */
export declare const healthCheck: (options?: RequestInit) => Promise<HealthStatus>;
export declare const getHealthCheckQueryKey: () => readonly ["/api/healthz"];
export declare const getHealthCheckQueryOptions: <TData = Awaited<ReturnType<typeof healthCheck>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof healthCheck>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof healthCheck>>, TError, TData> & {
    queryKey: QueryKey;
};
export type HealthCheckQueryResult = NonNullable<Awaited<ReturnType<typeof healthCheck>>>;
export type HealthCheckQueryError = ErrorType<unknown>;
/**
 * @summary Health check
 */
export declare function useHealthCheck<TData = Awaited<ReturnType<typeof healthCheck>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof healthCheck>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetMeUrl: () => string;
/**
 * Returns the user record linked to the authenticated session.
 * @summary Current authenticated user
 */
export declare const getMe: (options?: RequestInit) => Promise<User>;
export declare const getGetMeQueryKey: () => readonly ["/api/me"];
export declare const getGetMeQueryOptions: <TData = Awaited<ReturnType<typeof getMe>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getMe>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getMe>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetMeQueryResult = NonNullable<Awaited<ReturnType<typeof getMe>>>;
export type GetMeQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Current authenticated user
 */
export declare function useGetMe<TData = Awaited<ReturnType<typeof getMe>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getMe>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpdateMeUrl: () => string;
/**
 * Updates profile basics for the authenticated user only.
 * @summary Update current user profile
 */
export declare const updateMe: (updateUserRequest: UpdateUserRequest, options?: RequestInit) => Promise<User>;
export declare const getUpdateMeMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateMe>>, TError, {
        data: BodyType<UpdateUserRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateMe>>, TError, {
    data: BodyType<UpdateUserRequest>;
}, TContext>;
export type UpdateMeMutationResult = NonNullable<Awaited<ReturnType<typeof updateMe>>>;
export type UpdateMeMutationBody = BodyType<UpdateUserRequest>;
export type UpdateMeMutationError = ErrorType<ErrorResponse>;
/**
* @summary Update current user profile
*/
export declare const useUpdateMe: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateMe>>, TError, {
        data: BodyType<UpdateUserRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateMe>>, TError, {
    data: BodyType<UpdateUserRequest>;
}, TContext>;
export declare const getGetSyncStateUrl: () => string;
/**
 * Returns the most recent app-state snapshot stored for the authenticated user. Returns 404 when no snapshot exists yet (first-time login on a new device). The client compares `clientUpdatedAt` against its own local timestamp to decide whether to apply the server version.
 * @summary Download the user's server-side app-state snapshot
 */
export declare const getSyncState: (options?: RequestInit) => Promise<SyncStateResponse>;
export declare const getGetSyncStateQueryKey: () => readonly ["/api/me/sync-state"];
export declare const getGetSyncStateQueryOptions: <TData = Awaited<ReturnType<typeof getSyncState>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getSyncState>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getSyncState>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetSyncStateQueryResult = NonNullable<Awaited<ReturnType<typeof getSyncState>>>;
export type GetSyncStateQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Download the user's server-side app-state snapshot
 */
export declare function useGetSyncState<TData = Awaited<ReturnType<typeof getSyncState>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getSyncState>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getPutSyncStateUrl: () => string;
/**
 * Upserts the app-state snapshot for the authenticated user. Conflict rule: the server keeps whichever version has the higher `clientUpdatedAt`. If the server's current snapshot is newer, this request is a no-op and the server returns the existing snapshot so the client can apply it. The score is never stored — only the `Persisted` user-input blob.
 * @summary Upload the user's app-state snapshot
 */
export declare const putSyncState: (putSyncStateRequest: PutSyncStateRequest, options?: RequestInit) => Promise<SyncStateResponse>;
export declare const getPutSyncStateMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof putSyncState>>, TError, {
        data: BodyType<PutSyncStateRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof putSyncState>>, TError, {
    data: BodyType<PutSyncStateRequest>;
}, TContext>;
export type PutSyncStateMutationResult = NonNullable<Awaited<ReturnType<typeof putSyncState>>>;
export type PutSyncStateMutationBody = BodyType<PutSyncStateRequest>;
export type PutSyncStateMutationError = ErrorType<ErrorResponse>;
/**
* @summary Upload the user's app-state snapshot
*/
export declare const usePutSyncState: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof putSyncState>>, TError, {
        data: BodyType<PutSyncStateRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof putSyncState>>, TError, {
    data: BodyType<PutSyncStateRequest>;
}, TContext>;
export declare const getListUsersUrl: () => string;
/**
 * Returns all user records. Requires the admin role; enforced server-side.
 * @summary List all users (admin only)
 */
export declare const listUsers: (options?: RequestInit) => Promise<User[]>;
export declare const getListUsersQueryKey: () => readonly ["/api/admin/users"];
export declare const getListUsersQueryOptions: <TData = Awaited<ReturnType<typeof listUsers>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listUsers>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listUsers>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListUsersQueryResult = NonNullable<Awaited<ReturnType<typeof listUsers>>>;
export type ListUsersQueryError = ErrorType<ErrorResponse>;
/**
 * @summary List all users (admin only)
 */
export declare function useListUsers<TData = Awaited<ReturnType<typeof listUsers>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listUsers>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetAdminOverviewUrl: () => string;
/**
 * Returns aggregated, privacy-safe operating KPIs (users, partners, sessions, revenue, open moderation + privacy queues). Personal cohort rows are suppressed below the k-anonymity threshold (n≥10).
 * @summary Aggregated operating KPIs (admin only)
 */
export declare const getAdminOverview: (options?: RequestInit) => Promise<AdminOverviewResponse>;
export declare const getGetAdminOverviewQueryKey: () => readonly ["/api/admin/overview"];
export declare const getGetAdminOverviewQueryOptions: <TData = Awaited<ReturnType<typeof getAdminOverview>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminOverview>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getAdminOverview>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetAdminOverviewQueryResult = NonNullable<Awaited<ReturnType<typeof getAdminOverview>>>;
export type GetAdminOverviewQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Aggregated operating KPIs (admin only)
 */
export declare function useGetAdminOverview<TData = Awaited<ReturnType<typeof getAdminOverview>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminOverview>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetAdminCostsUrl: () => string;
/**
 * Returns actual LLM call counts and costs from llm_usage_log aggregated by calendar week (last 12 weeks), email counts from the Resend API, and computed KPIs (total 30d, cost/MAU, top category, month estimate). Shows "no data" state when the table is empty.
 * @summary Real operating costs — LLM + email (admin only)
 */
export declare const getAdminCosts: (options?: RequestInit) => Promise<AdminCostsResponse>;
export declare const getGetAdminCostsQueryKey: () => readonly ["/api/admin/costs"];
export declare const getGetAdminCostsQueryOptions: <TData = Awaited<ReturnType<typeof getAdminCosts>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminCosts>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getAdminCosts>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetAdminCostsQueryResult = NonNullable<Awaited<ReturnType<typeof getAdminCosts>>>;
export type GetAdminCostsQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Real operating costs — LLM + email (admin only)
 */
export declare function useGetAdminCosts<TData = Awaited<ReturnType<typeof getAdminCosts>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminCosts>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListFeatureFlagsUrl: () => string;
/**
 * @summary List feature flags (admin only)
 */
export declare const listFeatureFlags: (options?: RequestInit) => Promise<FeatureFlag[]>;
export declare const getListFeatureFlagsQueryKey: () => readonly ["/api/admin/feature-flags"];
export declare const getListFeatureFlagsQueryOptions: <TData = Awaited<ReturnType<typeof listFeatureFlags>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listFeatureFlags>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listFeatureFlags>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListFeatureFlagsQueryResult = NonNullable<Awaited<ReturnType<typeof listFeatureFlags>>>;
export type ListFeatureFlagsQueryError = ErrorType<ErrorResponse>;
/**
 * @summary List feature flags (admin only)
 */
export declare function useListFeatureFlags<TData = Awaited<ReturnType<typeof listFeatureFlags>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listFeatureFlags>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getSetFeatureFlagUrl: (key: string) => string;
/**
 * @summary Toggle a feature flag (admin only)
 */
export declare const setFeatureFlag: (key: string, setFeatureFlagRequest: SetFeatureFlagRequest, options?: RequestInit) => Promise<FeatureFlag>;
export declare const getSetFeatureFlagMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof setFeatureFlag>>, TError, {
        key: string;
        data: BodyType<SetFeatureFlagRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof setFeatureFlag>>, TError, {
    key: string;
    data: BodyType<SetFeatureFlagRequest>;
}, TContext>;
export type SetFeatureFlagMutationResult = NonNullable<Awaited<ReturnType<typeof setFeatureFlag>>>;
export type SetFeatureFlagMutationBody = BodyType<SetFeatureFlagRequest>;
export type SetFeatureFlagMutationError = ErrorType<ErrorResponse>;
/**
* @summary Toggle a feature flag (admin only)
*/
export declare const useSetFeatureFlag: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof setFeatureFlag>>, TError, {
        key: string;
        data: BodyType<SetFeatureFlagRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof setFeatureFlag>>, TError, {
    key: string;
    data: BodyType<SetFeatureFlagRequest>;
}, TContext>;
export declare const getListContentReportsUrl: (params?: ListContentReportsParams) => string;
/**
 * @summary Moderation queue (admin only)
 */
export declare const listContentReports: (params?: ListContentReportsParams, options?: RequestInit) => Promise<ContentReport[]>;
export declare const getListContentReportsQueryKey: (params?: ListContentReportsParams) => readonly ["/api/admin/content-reports", ...ListContentReportsParams[]];
export declare const getListContentReportsQueryOptions: <TData = Awaited<ReturnType<typeof listContentReports>>, TError = ErrorType<ErrorResponse>>(params?: ListContentReportsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listContentReports>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listContentReports>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListContentReportsQueryResult = NonNullable<Awaited<ReturnType<typeof listContentReports>>>;
export type ListContentReportsQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Moderation queue (admin only)
 */
export declare function useListContentReports<TData = Awaited<ReturnType<typeof listContentReports>>, TError = ErrorType<ErrorResponse>>(params?: ListContentReportsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listContentReports>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getResolveContentReportUrl: (id: string) => string;
/**
 * @summary Resolve or dismiss a report (admin only)
 */
export declare const resolveContentReport: (id: string, resolveContentReportRequest: ResolveContentReportRequest, options?: RequestInit) => Promise<ContentReport>;
export declare const getResolveContentReportMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof resolveContentReport>>, TError, {
        id: string;
        data: BodyType<ResolveContentReportRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof resolveContentReport>>, TError, {
    id: string;
    data: BodyType<ResolveContentReportRequest>;
}, TContext>;
export type ResolveContentReportMutationResult = NonNullable<Awaited<ReturnType<typeof resolveContentReport>>>;
export type ResolveContentReportMutationBody = BodyType<ResolveContentReportRequest>;
export type ResolveContentReportMutationError = ErrorType<ErrorResponse>;
/**
* @summary Resolve or dismiss a report (admin only)
*/
export declare const useResolveContentReport: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof resolveContentReport>>, TError, {
        id: string;
        data: BodyType<ResolveContentReportRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof resolveContentReport>>, TError, {
    id: string;
    data: BodyType<ResolveContentReportRequest>;
}, TContext>;
export declare const getListPrivacyRequestsUrl: (params?: ListPrivacyRequestsParams) => string;
/**
 * @summary Data-subject request queue (admin only)
 */
export declare const listPrivacyRequests: (params?: ListPrivacyRequestsParams, options?: RequestInit) => Promise<PrivacyRequest[]>;
export declare const getListPrivacyRequestsQueryKey: (params?: ListPrivacyRequestsParams) => readonly ["/api/admin/privacy-requests", ...ListPrivacyRequestsParams[]];
export declare const getListPrivacyRequestsQueryOptions: <TData = Awaited<ReturnType<typeof listPrivacyRequests>>, TError = ErrorType<ErrorResponse>>(params?: ListPrivacyRequestsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listPrivacyRequests>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listPrivacyRequests>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListPrivacyRequestsQueryResult = NonNullable<Awaited<ReturnType<typeof listPrivacyRequests>>>;
export type ListPrivacyRequestsQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Data-subject request queue (admin only)
 */
export declare function useListPrivacyRequests<TData = Awaited<ReturnType<typeof listPrivacyRequests>>, TError = ErrorType<ErrorResponse>>(params?: ListPrivacyRequestsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listPrivacyRequests>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpdatePrivacyRequestUrl: (id: string) => string;
/**
 * @summary Advance a data-subject request (admin only)
 */
export declare const updatePrivacyRequest: (id: string, updatePrivacyRequestRequest: UpdatePrivacyRequestRequest, options?: RequestInit) => Promise<PrivacyRequest>;
export declare const getUpdatePrivacyRequestMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updatePrivacyRequest>>, TError, {
        id: string;
        data: BodyType<UpdatePrivacyRequestRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updatePrivacyRequest>>, TError, {
    id: string;
    data: BodyType<UpdatePrivacyRequestRequest>;
}, TContext>;
export type UpdatePrivacyRequestMutationResult = NonNullable<Awaited<ReturnType<typeof updatePrivacyRequest>>>;
export type UpdatePrivacyRequestMutationBody = BodyType<UpdatePrivacyRequestRequest>;
export type UpdatePrivacyRequestMutationError = ErrorType<ErrorResponse>;
/**
* @summary Advance a data-subject request (admin only)
*/
export declare const useUpdatePrivacyRequest: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updatePrivacyRequest>>, TError, {
        id: string;
        data: BodyType<UpdatePrivacyRequestRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updatePrivacyRequest>>, TError, {
    id: string;
    data: BodyType<UpdatePrivacyRequestRequest>;
}, TContext>;
export declare const getListPartnerRecommendationsUrl: () => string;
/**
 * @summary Curated partner recommendations (admin only)
 */
export declare const listPartnerRecommendations: (options?: RequestInit) => Promise<PartnerRecommendation[]>;
export declare const getListPartnerRecommendationsQueryKey: () => readonly ["/api/admin/partner-recommendations"];
export declare const getListPartnerRecommendationsQueryOptions: <TData = Awaited<ReturnType<typeof listPartnerRecommendations>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listPartnerRecommendations>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listPartnerRecommendations>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListPartnerRecommendationsQueryResult = NonNullable<Awaited<ReturnType<typeof listPartnerRecommendations>>>;
export type ListPartnerRecommendationsQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Curated partner recommendations (admin only)
 */
export declare function useListPartnerRecommendations<TData = Awaited<ReturnType<typeof listPartnerRecommendations>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listPartnerRecommendations>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpsertPartnerRecommendationUrl: () => string;
/**
 * @summary Create or update a partner recommendation (admin only)
 */
export declare const upsertPartnerRecommendation: (upsertPartnerRecommendationRequest: UpsertPartnerRecommendationRequest, options?: RequestInit) => Promise<PartnerRecommendation>;
export declare const getUpsertPartnerRecommendationMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof upsertPartnerRecommendation>>, TError, {
        data: BodyType<UpsertPartnerRecommendationRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof upsertPartnerRecommendation>>, TError, {
    data: BodyType<UpsertPartnerRecommendationRequest>;
}, TContext>;
export type UpsertPartnerRecommendationMutationResult = NonNullable<Awaited<ReturnType<typeof upsertPartnerRecommendation>>>;
export type UpsertPartnerRecommendationMutationBody = BodyType<UpsertPartnerRecommendationRequest>;
export type UpsertPartnerRecommendationMutationError = ErrorType<ErrorResponse>;
/**
* @summary Create or update a partner recommendation (admin only)
*/
export declare const useUpsertPartnerRecommendation: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof upsertPartnerRecommendation>>, TError, {
        data: BodyType<UpsertPartnerRecommendationRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof upsertPartnerRecommendation>>, TError, {
    data: BodyType<UpsertPartnerRecommendationRequest>;
}, TContext>;
export declare const getListRewardTriggersUrl: () => string;
/**
 * @summary Reward trigger history (admin only)
 */
export declare const listRewardTriggers: (options?: RequestInit) => Promise<RewardTrigger[]>;
export declare const getListRewardTriggersQueryKey: () => readonly ["/api/admin/reward-triggers"];
export declare const getListRewardTriggersQueryOptions: <TData = Awaited<ReturnType<typeof listRewardTriggers>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listRewardTriggers>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listRewardTriggers>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListRewardTriggersQueryResult = NonNullable<Awaited<ReturnType<typeof listRewardTriggers>>>;
export type ListRewardTriggersQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Reward trigger history (admin only)
 */
export declare function useListRewardTriggers<TData = Awaited<ReturnType<typeof listRewardTriggers>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listRewardTriggers>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getTriggerRewardUrl: () => string;
/**
 * @summary Trigger a reward campaign (admin only)
 */
export declare const triggerReward: (triggerRewardRequest: TriggerRewardRequest, options?: RequestInit) => Promise<RewardTrigger>;
export declare const getTriggerRewardMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof triggerReward>>, TError, {
        data: BodyType<TriggerRewardRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof triggerReward>>, TError, {
    data: BodyType<TriggerRewardRequest>;
}, TContext>;
export type TriggerRewardMutationResult = NonNullable<Awaited<ReturnType<typeof triggerReward>>>;
export type TriggerRewardMutationBody = BodyType<TriggerRewardRequest>;
export type TriggerRewardMutationError = ErrorType<ErrorResponse>;
/**
* @summary Trigger a reward campaign (admin only)
*/
export declare const useTriggerReward: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof triggerReward>>, TError, {
        data: BodyType<TriggerRewardRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof triggerReward>>, TError, {
    data: BodyType<TriggerRewardRequest>;
}, TContext>;
export declare const getRequestUploadUrlUrl: () => string;
/**
 * Returns a presigned GCS PUT URL and object path for direct browser-to-GCS upload. Call this endpoint first, then PUT the file bytes to the returned uploadURL. The objectPath can be stored in the database.
 * @summary Request a presigned upload URL
 */
export declare const requestUploadUrl: (storageUploadRequestInput: StorageUploadRequestInput, options?: RequestInit) => Promise<StorageUploadUrlResult>;
export declare const getRequestUploadUrlMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof requestUploadUrl>>, TError, {
        data: BodyType<StorageUploadRequestInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof requestUploadUrl>>, TError, {
    data: BodyType<StorageUploadRequestInput>;
}, TContext>;
export type RequestUploadUrlMutationResult = NonNullable<Awaited<ReturnType<typeof requestUploadUrl>>>;
export type RequestUploadUrlMutationBody = BodyType<StorageUploadRequestInput>;
export type RequestUploadUrlMutationError = ErrorType<ErrorResponse>;
/**
* @summary Request a presigned upload URL
*/
export declare const useRequestUploadUrl: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof requestUploadUrl>>, TError, {
        data: BodyType<StorageUploadRequestInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof requestUploadUrl>>, TError, {
    data: BodyType<StorageUploadRequestInput>;
}, TContext>;
export declare const getSubmitPartnerApplicationUrl: () => string;
/**
 * Public endpoint (no auth required). Rate-limited to 5 submissions per IP per 24 hours. Creates a partner application in pending_review status and sends a confirmation email to the applicant.
 * @summary Submit a new partner application (public)
 */
export declare const submitPartnerApplication: (submitPartnerInput: SubmitPartnerInput, options?: RequestInit) => Promise<PartnerApplicationSummary>;
export declare const getSubmitPartnerApplicationMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof submitPartnerApplication>>, TError, {
        data: BodyType<SubmitPartnerInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof submitPartnerApplication>>, TError, {
    data: BodyType<SubmitPartnerInput>;
}, TContext>;
export type SubmitPartnerApplicationMutationResult = NonNullable<Awaited<ReturnType<typeof submitPartnerApplication>>>;
export type SubmitPartnerApplicationMutationBody = BodyType<SubmitPartnerInput>;
export type SubmitPartnerApplicationMutationError = ErrorType<ErrorResponse>;
/**
* @summary Submit a new partner application (public)
*/
export declare const useSubmitPartnerApplication: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof submitPartnerApplication>>, TError, {
        data: BodyType<SubmitPartnerInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof submitPartnerApplication>>, TError, {
    data: BodyType<SubmitPartnerInput>;
}, TContext>;
export declare const getGetPartnerProfileUrl: () => string;
/**
 * Returns the public profile for the authenticated user's approved partner application. Returns 403 if the application is not in approved status.
 * @summary Get the authenticated partner's public profile
 */
export declare const getPartnerProfile: (options?: RequestInit) => Promise<PartnerProfile>;
export declare const getGetPartnerProfileQueryKey: () => readonly ["/api/partner/profile"];
export declare const getGetPartnerProfileQueryOptions: <TData = Awaited<ReturnType<typeof getPartnerProfile>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPartnerProfile>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getPartnerProfile>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetPartnerProfileQueryResult = NonNullable<Awaited<ReturnType<typeof getPartnerProfile>>>;
export type GetPartnerProfileQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Get the authenticated partner's public profile
 */
export declare function useGetPartnerProfile<TData = Awaited<ReturnType<typeof getPartnerProfile>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPartnerProfile>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpdatePartnerProfileUrl: () => string;
/**
 * Saves profile fields (logo, photos, bio, services, availability) for the authenticated user's approved partner application. Only approved partners may call this endpoint.
 * @summary Update the authenticated partner's public profile
 */
export declare const updatePartnerProfile: (updatePartnerProfileInput: UpdatePartnerProfileInput, options?: RequestInit) => Promise<PartnerProfile>;
export declare const getUpdatePartnerProfileMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updatePartnerProfile>>, TError, {
        data: BodyType<UpdatePartnerProfileInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updatePartnerProfile>>, TError, {
    data: BodyType<UpdatePartnerProfileInput>;
}, TContext>;
export type UpdatePartnerProfileMutationResult = NonNullable<Awaited<ReturnType<typeof updatePartnerProfile>>>;
export type UpdatePartnerProfileMutationBody = BodyType<UpdatePartnerProfileInput>;
export type UpdatePartnerProfileMutationError = ErrorType<ErrorResponse>;
/**
* @summary Update the authenticated partner's public profile
*/
export declare const useUpdatePartnerProfile: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updatePartnerProfile>>, TError, {
        data: BodyType<UpdatePartnerProfileInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updatePartnerProfile>>, TError, {
    data: BodyType<UpdatePartnerProfileInput>;
}, TContext>;
export declare const getGetMyPartnerApplicationUrl: () => string;
/**
 * Returns the most recent application for the authenticated user.
 * @summary Get the current user's partner application status
 */
export declare const getMyPartnerApplication: (options?: RequestInit) => Promise<PartnerApplicationDetail>;
export declare const getGetMyPartnerApplicationQueryKey: () => readonly ["/api/partner/my-application"];
export declare const getGetMyPartnerApplicationQueryOptions: <TData = Awaited<ReturnType<typeof getMyPartnerApplication>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getMyPartnerApplication>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getMyPartnerApplication>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetMyPartnerApplicationQueryResult = NonNullable<Awaited<ReturnType<typeof getMyPartnerApplication>>>;
export type GetMyPartnerApplicationQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Get the current user's partner application status
 */
export declare function useGetMyPartnerApplication<TData = Awaited<ReturnType<typeof getMyPartnerApplication>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getMyPartnerApplication>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListPartnerApplicationsUrl: (params?: ListPartnerApplicationsParams) => string;
/**
 * @summary List all partner applications (admin only)
 */
export declare const listPartnerApplications: (params?: ListPartnerApplicationsParams, options?: RequestInit) => Promise<PartnerApplicationSummary[]>;
export declare const getListPartnerApplicationsQueryKey: (params?: ListPartnerApplicationsParams) => readonly ["/api/admin/partner-applications", ...ListPartnerApplicationsParams[]];
export declare const getListPartnerApplicationsQueryOptions: <TData = Awaited<ReturnType<typeof listPartnerApplications>>, TError = ErrorType<ErrorResponse>>(params?: ListPartnerApplicationsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listPartnerApplications>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listPartnerApplications>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListPartnerApplicationsQueryResult = NonNullable<Awaited<ReturnType<typeof listPartnerApplications>>>;
export type ListPartnerApplicationsQueryError = ErrorType<ErrorResponse>;
/**
 * @summary List all partner applications (admin only)
 */
export declare function useListPartnerApplications<TData = Awaited<ReturnType<typeof listPartnerApplications>>, TError = ErrorType<ErrorResponse>>(params?: ListPartnerApplicationsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listPartnerApplications>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetPartnerApplicationUrl: (id: string) => string;
/**
 * @summary Get full detail of a partner application (admin only)
 */
export declare const getPartnerApplication: (id: string, options?: RequestInit) => Promise<PartnerApplicationDetail>;
export declare const getGetPartnerApplicationQueryKey: (id: string) => readonly [`/api/admin/partner-applications/${string}`];
export declare const getGetPartnerApplicationQueryOptions: <TData = Awaited<ReturnType<typeof getPartnerApplication>>, TError = ErrorType<ErrorResponse>>(id: string, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPartnerApplication>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getPartnerApplication>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetPartnerApplicationQueryResult = NonNullable<Awaited<ReturnType<typeof getPartnerApplication>>>;
export type GetPartnerApplicationQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Get full detail of a partner application (admin only)
 */
export declare function useGetPartnerApplication<TData = Awaited<ReturnType<typeof getPartnerApplication>>, TError = ErrorType<ErrorResponse>>(id: string, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPartnerApplication>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getApprovePartnerApplicationUrl: (id: string) => string;
/**
 * @summary Approve a partner application (admin only)
 */
export declare const approvePartnerApplication: (id: string, approvePartnerInput?: ApprovePartnerInput, options?: RequestInit) => Promise<PartnerApplicationActionResponse>;
export declare const getApprovePartnerApplicationMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof approvePartnerApplication>>, TError, {
        id: string;
        data?: BodyType<ApprovePartnerInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof approvePartnerApplication>>, TError, {
    id: string;
    data?: BodyType<ApprovePartnerInput>;
}, TContext>;
export type ApprovePartnerApplicationMutationResult = NonNullable<Awaited<ReturnType<typeof approvePartnerApplication>>>;
export type ApprovePartnerApplicationMutationBody = BodyType<ApprovePartnerInput> | undefined;
export type ApprovePartnerApplicationMutationError = ErrorType<ErrorResponse>;
/**
* @summary Approve a partner application (admin only)
*/
export declare const useApprovePartnerApplication: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof approvePartnerApplication>>, TError, {
        id: string;
        data?: BodyType<ApprovePartnerInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof approvePartnerApplication>>, TError, {
    id: string;
    data?: BodyType<ApprovePartnerInput>;
}, TContext>;
export declare const getRejectPartnerApplicationUrl: (id: string) => string;
/**
 * @summary Reject a partner application (admin only)
 */
export declare const rejectPartnerApplication: (id: string, rejectPartnerInput: RejectPartnerInput, options?: RequestInit) => Promise<PartnerApplicationActionResponse>;
export declare const getRejectPartnerApplicationMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof rejectPartnerApplication>>, TError, {
        id: string;
        data: BodyType<RejectPartnerInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof rejectPartnerApplication>>, TError, {
    id: string;
    data: BodyType<RejectPartnerInput>;
}, TContext>;
export type RejectPartnerApplicationMutationResult = NonNullable<Awaited<ReturnType<typeof rejectPartnerApplication>>>;
export type RejectPartnerApplicationMutationBody = BodyType<RejectPartnerInput>;
export type RejectPartnerApplicationMutationError = ErrorType<ErrorResponse>;
/**
* @summary Reject a partner application (admin only)
*/
export declare const useRejectPartnerApplication: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof rejectPartnerApplication>>, TError, {
        id: string;
        data: BodyType<RejectPartnerInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof rejectPartnerApplication>>, TError, {
    id: string;
    data: BodyType<RejectPartnerInput>;
}, TContext>;
export declare const getRequestPartnerApplicationInfoUrl: (id: string) => string;
/**
 * @summary Request more information from applicant (admin only)
 */
export declare const requestPartnerApplicationInfo: (id: string, requestPartnerInfoInput: RequestPartnerInfoInput, options?: RequestInit) => Promise<PartnerApplicationActionResponse>;
export declare const getRequestPartnerApplicationInfoMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof requestPartnerApplicationInfo>>, TError, {
        id: string;
        data: BodyType<RequestPartnerInfoInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof requestPartnerApplicationInfo>>, TError, {
    id: string;
    data: BodyType<RequestPartnerInfoInput>;
}, TContext>;
export type RequestPartnerApplicationInfoMutationResult = NonNullable<Awaited<ReturnType<typeof requestPartnerApplicationInfo>>>;
export type RequestPartnerApplicationInfoMutationBody = BodyType<RequestPartnerInfoInput>;
export type RequestPartnerApplicationInfoMutationError = ErrorType<ErrorResponse>;
/**
* @summary Request more information from applicant (admin only)
*/
export declare const useRequestPartnerApplicationInfo: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof requestPartnerApplicationInfo>>, TError, {
        id: string;
        data: BodyType<RequestPartnerInfoInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof requestPartnerApplicationInfo>>, TError, {
    id: string;
    data: BodyType<RequestPartnerInfoInput>;
}, TContext>;
export declare const getAddPartnerApplicationNoteUrl: (id: string) => string;
/**
 * @summary Add an internal note to a partner application (admin only)
 */
export declare const addPartnerApplicationNote: (id: string, addPartnerNoteInput: AddPartnerNoteInput, options?: RequestInit) => Promise<AdminPartnerNoteResponse>;
export declare const getAddPartnerApplicationNoteMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof addPartnerApplicationNote>>, TError, {
        id: string;
        data: BodyType<AddPartnerNoteInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof addPartnerApplicationNote>>, TError, {
    id: string;
    data: BodyType<AddPartnerNoteInput>;
}, TContext>;
export type AddPartnerApplicationNoteMutationResult = NonNullable<Awaited<ReturnType<typeof addPartnerApplicationNote>>>;
export type AddPartnerApplicationNoteMutationBody = BodyType<AddPartnerNoteInput>;
export type AddPartnerApplicationNoteMutationError = ErrorType<ErrorResponse>;
/**
* @summary Add an internal note to a partner application (admin only)
*/
export declare const useAddPartnerApplicationNote: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof addPartnerApplicationNote>>, TError, {
        id: string;
        data: BodyType<AddPartnerNoteInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof addPartnerApplicationNote>>, TError, {
    id: string;
    data: BodyType<AddPartnerNoteInput>;
}, TContext>;
export declare const getGetAdminRunningAnalyticsUrl: () => string;
/**
 * Returns aggregated running / workout statistics for the last 12 calendar weeks. All numbers are platform-level aggregates — no individual records are included. Falls back to deterministic demo seeds when fewer than 10 active runners are present in the database (DSGVO n≥10 rule); in that case `usesDemo` is `true`.
 * @summary Running analytics aggregated from real user data (admin only)
 */
export declare const getAdminRunningAnalytics: (options?: RequestInit) => Promise<AdminRunningAnalyticsResponse>;
export declare const getGetAdminRunningAnalyticsQueryKey: () => readonly ["/api/admin/running-analytics"];
export declare const getGetAdminRunningAnalyticsQueryOptions: <TData = Awaited<ReturnType<typeof getAdminRunningAnalytics>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminRunningAnalytics>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getAdminRunningAnalytics>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetAdminRunningAnalyticsQueryResult = NonNullable<Awaited<ReturnType<typeof getAdminRunningAnalytics>>>;
export type GetAdminRunningAnalyticsQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Running analytics aggregated from real user data (admin only)
 */
export declare function useGetAdminRunningAnalytics<TData = Awaited<ReturnType<typeof getAdminRunningAnalytics>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminRunningAnalytics>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetAdminKpisUrl: (params?: GetAdminKpisParams) => string;
/**
 * Returns the consolidated Kap. 17 KPI set (Daten/Score/Recommendation/ Safety) aggregated over a selectable window, computed exclusively from existing scores/recommendations/outcome-feedback/privacy-request data — no new raw data collection. Personal cohorts (by entitlement tier) are suppressed below the k-anonymity threshold (n≥10), same rule as `/admin/overview`.
 * @summary Core-Engine KPI dashboard (Kap. 17, admin only)
 */
export declare const getAdminKpis: (params?: GetAdminKpisParams, options?: RequestInit) => Promise<AdminKpisResponse>;
export declare const getGetAdminKpisQueryKey: (params?: GetAdminKpisParams) => readonly ["/api/admin/kpis", ...GetAdminKpisParams[]];
export declare const getGetAdminKpisQueryOptions: <TData = Awaited<ReturnType<typeof getAdminKpis>>, TError = ErrorType<ErrorResponse>>(params?: GetAdminKpisParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminKpis>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getAdminKpis>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetAdminKpisQueryResult = NonNullable<Awaited<ReturnType<typeof getAdminKpis>>>;
export type GetAdminKpisQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Core-Engine KPI dashboard (Kap. 17, admin only)
 */
export declare function useGetAdminKpis<TData = Awaited<ReturnType<typeof getAdminKpis>>, TError = ErrorType<ErrorResponse>>(params?: GetAdminKpisParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminKpis>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getSendWelcomeMailUrl: () => string;
/**
 * (Re)sends the transactional welcome email to the authenticated user's own verified address. The welcome email is normally sent automatically on first sign-in; this endpoint is a manual re-send.
 * @summary Send the welcome email to the current user
 */
export declare const sendWelcomeMail: (options?: RequestInit) => Promise<MailSendResult>;
export declare const getSendWelcomeMailMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof sendWelcomeMail>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof sendWelcomeMail>>, TError, void, TContext>;
export type SendWelcomeMailMutationResult = NonNullable<Awaited<ReturnType<typeof sendWelcomeMail>>>;
export type SendWelcomeMailMutationError = ErrorType<unknown>;
/**
* @summary Send the welcome email to the current user
*/
export declare const useSendWelcomeMail: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof sendWelcomeMail>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof sendWelcomeMail>>, TError, void, TContext>;
export declare const getRegisterPushTokenUrl: () => string;
/**
 * Registers (or re-registers) the Expo push token for the authenticated user's device. Tokens are unique per device install; re-registering the same token re-points it to the current user and re-enables it.
 * @summary Register a device push token
 */
export declare const registerPushToken: (pushTokenInput: PushTokenInput, options?: RequestInit) => Promise<PushToken>;
export declare const getRegisterPushTokenMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof registerPushToken>>, TError, {
        data: BodyType<PushTokenInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof registerPushToken>>, TError, {
    data: BodyType<PushTokenInput>;
}, TContext>;
export type RegisterPushTokenMutationResult = NonNullable<Awaited<ReturnType<typeof registerPushToken>>>;
export type RegisterPushTokenMutationBody = BodyType<PushTokenInput>;
export type RegisterPushTokenMutationError = ErrorType<ErrorResponse>;
/**
* @summary Register a device push token
*/
export declare const useRegisterPushToken: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof registerPushToken>>, TError, {
        data: BodyType<PushTokenInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof registerPushToken>>, TError, {
    data: BodyType<PushTokenInput>;
}, TContext>;
export declare const getGetBillingPlansUrl: () => string;
/**
 * Returns the available subscription tiers (Free + any Stripe products carrying a `tier` metadata key) with their prices, and the requesting user's current tier. Degrades gracefully to Free-only when Stripe is not yet connected.
 * @summary List subscription tiers
 */
export declare const getBillingPlans: (options?: RequestInit) => Promise<BillingPlansResponse>;
export declare const getGetBillingPlansQueryKey: () => readonly ["/api/billing/plans"];
export declare const getGetBillingPlansQueryOptions: <TData = Awaited<ReturnType<typeof getBillingPlans>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getBillingPlans>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getBillingPlans>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetBillingPlansQueryResult = NonNullable<Awaited<ReturnType<typeof getBillingPlans>>>;
export type GetBillingPlansQueryError = ErrorType<unknown>;
/**
 * @summary List subscription tiers
 */
export declare function useGetBillingPlans<TData = Awaited<ReturnType<typeof getBillingPlans>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getBillingPlans>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetBillingSubscriptionUrl: () => string;
/**
 * Returns the user's current entitlement tier, active subscription details (if any) and recent invoices, all derived from the synced Stripe data.
 * @summary Current subscription + invoices
 */
export declare const getBillingSubscription: (options?: RequestInit) => Promise<BillingSubscriptionResponse>;
export declare const getGetBillingSubscriptionQueryKey: () => readonly ["/api/billing/subscription"];
export declare const getGetBillingSubscriptionQueryOptions: <TData = Awaited<ReturnType<typeof getBillingSubscription>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getBillingSubscription>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getBillingSubscription>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetBillingSubscriptionQueryResult = NonNullable<Awaited<ReturnType<typeof getBillingSubscription>>>;
export type GetBillingSubscriptionQueryError = ErrorType<unknown>;
/**
 * @summary Current subscription + invoices
 */
export declare function useGetBillingSubscription<TData = Awaited<ReturnType<typeof getBillingSubscription>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getBillingSubscription>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateBillingCheckoutUrl: () => string;
/**
 * Creates (or reuses) a Stripe customer for the user and returns a hosted Stripe Checkout URL for the given price in subscription mode.
 * @summary Create a Stripe Checkout session
 */
export declare const createBillingCheckout: (checkoutRequest: CheckoutRequest, options?: RequestInit) => Promise<CheckoutResponse>;
export declare const getCreateBillingCheckoutMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createBillingCheckout>>, TError, {
        data: BodyType<CheckoutRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createBillingCheckout>>, TError, {
    data: BodyType<CheckoutRequest>;
}, TContext>;
export type CreateBillingCheckoutMutationResult = NonNullable<Awaited<ReturnType<typeof createBillingCheckout>>>;
export type CreateBillingCheckoutMutationBody = BodyType<CheckoutRequest>;
export type CreateBillingCheckoutMutationError = ErrorType<ErrorResponse>;
/**
* @summary Create a Stripe Checkout session
*/
export declare const useCreateBillingCheckout: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createBillingCheckout>>, TError, {
        data: BodyType<CheckoutRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createBillingCheckout>>, TError, {
    data: BodyType<CheckoutRequest>;
}, TContext>;
export declare const getListConsentsUrl: () => string;
/**
 * Returns the full consent catalogue (A–H) merged with the user's stored decisions. On first access the catalogue's defaults are seeded.
 * @summary List the current user's consents
 */
export declare const listConsents: (options?: RequestInit) => Promise<ConsentBlock[]>;
export declare const getListConsentsQueryKey: () => readonly ["/api/consents"];
export declare const getListConsentsQueryOptions: <TData = Awaited<ReturnType<typeof listConsents>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listConsents>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listConsents>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListConsentsQueryResult = NonNullable<Awaited<ReturnType<typeof listConsents>>>;
export type ListConsentsQueryError = ErrorType<ErrorResponse>;
/**
 * @summary List the current user's consents
 */
export declare function useListConsents<TData = Awaited<ReturnType<typeof listConsents>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listConsents>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getSendWeeklyReviewMailUrl: () => string;
/**
 * Sends the weekly review email to the authenticated user's own verified address. Detailed health values are only included when the user has granted the email health-details consent; otherwise a privacy-safe summary is sent that points back into the app.
 * @summary Send the weekly review email to the current user
 */
export declare const sendWeeklyReviewMail: (options?: RequestInit) => Promise<MailSendResult>;
export declare const getSendWeeklyReviewMailMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof sendWeeklyReviewMail>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof sendWeeklyReviewMail>>, TError, void, TContext>;
export type SendWeeklyReviewMailMutationResult = NonNullable<Awaited<ReturnType<typeof sendWeeklyReviewMail>>>;
export type SendWeeklyReviewMailMutationError = ErrorType<unknown>;
/**
* @summary Send the weekly review email to the current user
*/
export declare const useSendWeeklyReviewMail: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof sendWeeklyReviewMail>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof sendWeeklyReviewMail>>, TError, void, TContext>;
export declare const getUnregisterPushTokenUrl: () => string;
/**
 * Disables a previously registered push token (e.g. when the user withdraws consent or signs out). Idempotent.
 * @summary Unregister a device push token
 */
export declare const unregisterPushToken: (pushTokenRef: PushTokenRef, options?: RequestInit) => Promise<NotificationSendResult>;
export declare const getUnregisterPushTokenMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof unregisterPushToken>>, TError, {
        data: BodyType<PushTokenRef>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof unregisterPushToken>>, TError, {
    data: BodyType<PushTokenRef>;
}, TContext>;
export type UnregisterPushTokenMutationResult = NonNullable<Awaited<ReturnType<typeof unregisterPushToken>>>;
export type UnregisterPushTokenMutationBody = BodyType<PushTokenRef>;
export type UnregisterPushTokenMutationError = ErrorType<ErrorResponse>;
/**
* @summary Unregister a device push token
*/
export declare const useUnregisterPushToken: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof unregisterPushToken>>, TError, {
        data: BodyType<PushTokenRef>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof unregisterPushToken>>, TError, {
    data: BodyType<PushTokenRef>;
}, TContext>;
export declare const getSendTestNotificationUrl: () => string;
/**
 * Sends a test push notification to every enabled device of the authenticated user. Demonstrable trigger path for the notification service. Real delivery requires a native/EAS build.
 * @summary Send a test push to the current user
 */
export declare const sendTestNotification: (options?: RequestInit) => Promise<NotificationSendResult>;
export declare const getSendTestNotificationMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof sendTestNotification>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof sendTestNotification>>, TError, void, TContext>;
export type SendTestNotificationMutationResult = NonNullable<Awaited<ReturnType<typeof sendTestNotification>>>;
export type SendTestNotificationMutationError = ErrorType<ErrorResponse>;
/**
* @summary Send a test push to the current user
*/
export declare const useSendTestNotification: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof sendTestNotification>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof sendTestNotification>>, TError, void, TContext>;
export declare const getTriggerReminderUrl: () => string;
/**
 * Sends a daily reminder (check-in or daily plan) to the authenticated user's enabled devices. The same code path a scheduler would invoke.
 * @summary Trigger a reminder push to the current user
 */
export declare const triggerReminder: (reminderInput: ReminderInput, options?: RequestInit) => Promise<NotificationSendResult>;
export declare const getTriggerReminderMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof triggerReminder>>, TError, {
        data: BodyType<ReminderInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof triggerReminder>>, TError, {
    data: BodyType<ReminderInput>;
}, TContext>;
export type TriggerReminderMutationResult = NonNullable<Awaited<ReturnType<typeof triggerReminder>>>;
export type TriggerReminderMutationBody = BodyType<ReminderInput>;
export type TriggerReminderMutationError = ErrorType<ErrorResponse>;
/**
* @summary Trigger a reminder push to the current user
*/
export declare const useTriggerReminder: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof triggerReminder>>, TError, {
        data: BodyType<ReminderInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof triggerReminder>>, TError, {
    data: BodyType<ReminderInput>;
}, TContext>;
export declare const getGrantConsentUrl: () => string;
/**
 * @summary Grant a consent
 */
export declare const grantConsent: (consentMutationRequest: ConsentMutationRequest, options?: RequestInit) => Promise<ConsentBlock>;
export declare const getGrantConsentMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof grantConsent>>, TError, {
        data: BodyType<ConsentMutationRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof grantConsent>>, TError, {
    data: BodyType<ConsentMutationRequest>;
}, TContext>;
export type GrantConsentMutationResult = NonNullable<Awaited<ReturnType<typeof grantConsent>>>;
export type GrantConsentMutationBody = BodyType<ConsentMutationRequest>;
export type GrantConsentMutationError = ErrorType<ErrorResponse>;
/**
* @summary Grant a consent
*/
export declare const useGrantConsent: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof grantConsent>>, TError, {
        data: BodyType<ConsentMutationRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof grantConsent>>, TError, {
    data: BodyType<ConsentMutationRequest>;
}, TContext>;
export declare const getSyncBillingEntitlementUrl: () => string;
/**
 * Directly queries the Stripe API (not the webhook-synced local DB) to resolve the user's current subscription, updates the entitlement on the server, and returns the resulting tier. Call this right after the checkout browser session closes to eliminate the webhook race condition.
 * @summary Force-reconcile subscription from Stripe API
 */
export declare const syncBillingEntitlement: (options?: RequestInit) => Promise<BillingPlansResponse>;
export declare const getSyncBillingEntitlementMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof syncBillingEntitlement>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof syncBillingEntitlement>>, TError, void, TContext>;
export type SyncBillingEntitlementMutationResult = NonNullable<Awaited<ReturnType<typeof syncBillingEntitlement>>>;
export type SyncBillingEntitlementMutationError = ErrorType<ErrorResponse>;
/**
* @summary Force-reconcile subscription from Stripe API
*/
export declare const useSyncBillingEntitlement: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof syncBillingEntitlement>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof syncBillingEntitlement>>, TError, void, TContext>;
export declare const getCreateBillingPortalUrl: () => string;
/**
 * Returns a Stripe billing portal URL where the user can manage their subscription, payment methods, view invoices and request cancellation.
 * @summary Create a Stripe billing portal session
 */
export declare const createBillingPortal: (portalRequest?: PortalRequest, options?: RequestInit) => Promise<PortalResponse>;
export declare const getCreateBillingPortalMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createBillingPortal>>, TError, {
        data?: BodyType<PortalRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createBillingPortal>>, TError, {
    data?: BodyType<PortalRequest>;
}, TContext>;
export type CreateBillingPortalMutationResult = NonNullable<Awaited<ReturnType<typeof createBillingPortal>>>;
export type CreateBillingPortalMutationBody = BodyType<PortalRequest> | undefined;
export type CreateBillingPortalMutationError = ErrorType<ErrorResponse>;
/**
* @summary Create a Stripe billing portal session
*/
export declare const useCreateBillingPortal: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createBillingPortal>>, TError, {
        data?: BodyType<PortalRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createBillingPortal>>, TError, {
    data?: BodyType<PortalRequest>;
}, TContext>;
export declare const getCreateBillingSetupIntentUrl: () => string;
/**
 * Creates a Stripe SetupIntent for the authenticated user's customer and returns the clientSecret for off-session card capture via Stripe Elements.
 * @summary Create a Stripe SetupIntent
 */
export declare const createBillingSetupIntent: (options?: RequestInit) => Promise<SetupIntentResponse>;
export declare const getCreateBillingSetupIntentMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createBillingSetupIntent>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createBillingSetupIntent>>, TError, void, TContext>;
export type CreateBillingSetupIntentMutationResult = NonNullable<Awaited<ReturnType<typeof createBillingSetupIntent>>>;
export type CreateBillingSetupIntentMutationError = ErrorType<ErrorResponse>;
/**
* @summary Create a Stripe SetupIntent
*/
export declare const useCreateBillingSetupIntent: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createBillingSetupIntent>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createBillingSetupIntent>>, TError, void, TContext>;
export declare const getCreateBillingPaymentMethodUrl: () => string;
/**
 * Attaches a Stripe PaymentMethod to the customer, sets it as default, and mirrors brand + last4 to users.saved_payment_method.
 * @summary Save a payment method
 */
export declare const createBillingPaymentMethod: (savePaymentMethodRequest: SavePaymentMethodRequest, options?: RequestInit) => Promise<SavePaymentMethodResponse>;
export declare const getCreateBillingPaymentMethodMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createBillingPaymentMethod>>, TError, {
        data: BodyType<SavePaymentMethodRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createBillingPaymentMethod>>, TError, {
    data: BodyType<SavePaymentMethodRequest>;
}, TContext>;
export type CreateBillingPaymentMethodMutationResult = NonNullable<Awaited<ReturnType<typeof createBillingPaymentMethod>>>;
export type CreateBillingPaymentMethodMutationBody = BodyType<SavePaymentMethodRequest>;
export type CreateBillingPaymentMethodMutationError = ErrorType<ErrorResponse>;
/**
* @summary Save a payment method
*/
export declare const useCreateBillingPaymentMethod: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createBillingPaymentMethod>>, TError, {
        data: BodyType<SavePaymentMethodRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createBillingPaymentMethod>>, TError, {
    data: BodyType<SavePaymentMethodRequest>;
}, TContext>;
export declare const getUpdateBillingBillingAddressUrl: () => string;
/**
 * Saves a billing address to the Stripe customer and mirrors it to users.billing_address. Used to pre-fill Stripe Checkout and print on invoices.
 * @summary Save billing address
 */
export declare const updateBillingBillingAddress: (billingAddressRequest: BillingAddressRequest, options?: RequestInit) => Promise<BillingAddressResponse>;
export declare const getUpdateBillingBillingAddressMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateBillingBillingAddress>>, TError, {
        data: BodyType<BillingAddressRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateBillingBillingAddress>>, TError, {
    data: BodyType<BillingAddressRequest>;
}, TContext>;
export type UpdateBillingBillingAddressMutationResult = NonNullable<Awaited<ReturnType<typeof updateBillingBillingAddress>>>;
export type UpdateBillingBillingAddressMutationBody = BodyType<BillingAddressRequest>;
export type UpdateBillingBillingAddressMutationError = ErrorType<ErrorResponse>;
/**
* @summary Save billing address
*/
export declare const useUpdateBillingBillingAddress: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateBillingBillingAddress>>, TError, {
        data: BodyType<BillingAddressRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateBillingBillingAddress>>, TError, {
    data: BodyType<BillingAddressRequest>;
}, TContext>;
export declare const getRevokeConsentUrl: () => string;
/**
 * @summary Revoke a consent
 */
export declare const revokeConsent: (consentMutationRequest: ConsentMutationRequest, options?: RequestInit) => Promise<ConsentBlock>;
export declare const getRevokeConsentMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof revokeConsent>>, TError, {
        data: BodyType<ConsentMutationRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof revokeConsent>>, TError, {
    data: BodyType<ConsentMutationRequest>;
}, TContext>;
export type RevokeConsentMutationResult = NonNullable<Awaited<ReturnType<typeof revokeConsent>>>;
export type RevokeConsentMutationBody = BodyType<ConsentMutationRequest>;
export type RevokeConsentMutationError = ErrorType<ErrorResponse>;
/**
* @summary Revoke a consent
*/
export declare const useRevokeConsent: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof revokeConsent>>, TError, {
        data: BodyType<ConsentMutationRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof revokeConsent>>, TError, {
    data: BodyType<ConsentMutationRequest>;
}, TContext>;
export declare const getListPrivacyConnectionsUrl: () => string;
/**
 * Returns the supported health data sources merged with the user's real connection status (reflects the connections table).
 * @summary List data-source connections
 */
export declare const listPrivacyConnections: (options?: RequestInit) => Promise<PrivacyConnection[]>;
export declare const getListPrivacyConnectionsQueryKey: () => readonly ["/api/privacy/connections"];
export declare const getListPrivacyConnectionsQueryOptions: <TData = Awaited<ReturnType<typeof listPrivacyConnections>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listPrivacyConnections>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listPrivacyConnections>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListPrivacyConnectionsQueryResult = NonNullable<Awaited<ReturnType<typeof listPrivacyConnections>>>;
export type ListPrivacyConnectionsQueryError = ErrorType<ErrorResponse>;
/**
 * @summary List data-source connections
 */
export declare function useListPrivacyConnections<TData = Awaited<ReturnType<typeof listPrivacyConnections>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listPrivacyConnections>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListPrivacyAuditUrl: () => string;
/**
 * Transparent, append-only record of privacy-relevant actions.
 * @summary List the user's audit log
 */
export declare const listPrivacyAudit: (options?: RequestInit) => Promise<AuditLogEntry[]>;
export declare const getListPrivacyAuditQueryKey: () => readonly ["/api/privacy/audit"];
export declare const getListPrivacyAuditQueryOptions: <TData = Awaited<ReturnType<typeof listPrivacyAudit>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listPrivacyAudit>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listPrivacyAudit>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListPrivacyAuditQueryResult = NonNullable<Awaited<ReturnType<typeof listPrivacyAudit>>>;
export type ListPrivacyAuditQueryError = ErrorType<ErrorResponse>;
/**
 * @summary List the user's audit log
 */
export declare function useListPrivacyAudit<TData = Awaited<ReturnType<typeof listPrivacyAudit>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listPrivacyAudit>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getExportPrivacyDataUrl: (params?: ExportPrivacyDataParams) => string;
/**
 * Returns a structured export of every record stored for the user. The internal canonical model stays the source of truth; `format=fhir` additionally offers a FHIR-nahe Bundle for interoperability/export only (no FHIR server, no search API, no $everything operation).
 * @summary Export all of the user's data (GDPR data portability)
 */
export declare const exportPrivacyData: (params?: ExportPrivacyDataParams, options?: RequestInit) => Promise<PrivacyExport | FhirBundle>;
export declare const getExportPrivacyDataQueryKey: (params?: ExportPrivacyDataParams) => readonly ["/api/privacy/export", ...ExportPrivacyDataParams[]];
export declare const getExportPrivacyDataQueryOptions: <TData = Awaited<ReturnType<typeof exportPrivacyData>>, TError = ErrorType<ErrorResponse>>(params?: ExportPrivacyDataParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof exportPrivacyData>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof exportPrivacyData>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ExportPrivacyDataQueryResult = NonNullable<Awaited<ReturnType<typeof exportPrivacyData>>>;
export type ExportPrivacyDataQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Export all of the user's data (GDPR data portability)
 */
export declare function useExportPrivacyData<TData = Awaited<ReturnType<typeof exportPrivacyData>>, TError = ErrorType<ErrorResponse>>(params?: ExportPrivacyDataParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof exportPrivacyData>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getDeletePrivacyAccountUrl: () => string;
/**
 * Permanently deletes the authenticated user and cascades to all of their data. This cannot be undone.
 * @summary Delete the user's account and all associated data (GDPR erasure)
 */
export declare const deletePrivacyAccount: (options?: RequestInit) => Promise<void>;
export declare const getDeletePrivacyAccountMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deletePrivacyAccount>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deletePrivacyAccount>>, TError, void, TContext>;
export type DeletePrivacyAccountMutationResult = NonNullable<Awaited<ReturnType<typeof deletePrivacyAccount>>>;
export type DeletePrivacyAccountMutationError = ErrorType<ErrorResponse>;
/**
* @summary Delete the user's account and all associated data (GDPR erasure)
*/
export declare const useDeletePrivacyAccount: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deletePrivacyAccount>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deletePrivacyAccount>>, TError, void, TContext>;
export declare const getListHealthConnectionsUrl: () => string;
/**
 * @summary List the user's health data source connections
 */
export declare const listHealthConnections: (options?: RequestInit) => Promise<HealthConnection[]>;
export declare const getListHealthConnectionsQueryKey: () => readonly ["/api/health/connections"];
export declare const getListHealthConnectionsQueryOptions: <TData = Awaited<ReturnType<typeof listHealthConnections>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listHealthConnections>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listHealthConnections>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListHealthConnectionsQueryResult = NonNullable<Awaited<ReturnType<typeof listHealthConnections>>>;
export type ListHealthConnectionsQueryError = ErrorType<ErrorResponse>;
/**
 * @summary List the user's health data source connections
 */
export declare function useListHealthConnections<TData = Awaited<ReturnType<typeof listHealthConnections>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listHealthConnections>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getConnectHealthSourceUrl: () => string;
/**
 * @summary Connect (or update) a health data source
 */
export declare const connectHealthSource: (healthConnectInput: HealthConnectInput, options?: RequestInit) => Promise<HealthConnection>;
export declare const getConnectHealthSourceMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof connectHealthSource>>, TError, {
        data: BodyType<HealthConnectInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof connectHealthSource>>, TError, {
    data: BodyType<HealthConnectInput>;
}, TContext>;
export type ConnectHealthSourceMutationResult = NonNullable<Awaited<ReturnType<typeof connectHealthSource>>>;
export type ConnectHealthSourceMutationBody = BodyType<HealthConnectInput>;
export type ConnectHealthSourceMutationError = ErrorType<ErrorResponse>;
/**
* @summary Connect (or update) a health data source
*/
export declare const useConnectHealthSource: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof connectHealthSource>>, TError, {
        data: BodyType<HealthConnectInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof connectHealthSource>>, TError, {
    data: BodyType<HealthConnectInput>;
}, TContext>;
export declare const getDisconnectHealthSourceUrl: () => string;
/**
 * @summary Disconnect a health data source
 */
export declare const disconnectHealthSource: (healthDisconnectInput: HealthDisconnectInput, options?: RequestInit) => Promise<HealthConnection>;
export declare const getDisconnectHealthSourceMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof disconnectHealthSource>>, TError, {
        data: BodyType<HealthDisconnectInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof disconnectHealthSource>>, TError, {
    data: BodyType<HealthDisconnectInput>;
}, TContext>;
export type DisconnectHealthSourceMutationResult = NonNullable<Awaited<ReturnType<typeof disconnectHealthSource>>>;
export type DisconnectHealthSourceMutationBody = BodyType<HealthDisconnectInput>;
export type DisconnectHealthSourceMutationError = ErrorType<ErrorResponse>;
/**
* @summary Disconnect a health data source
*/
export declare const useDisconnectHealthSource: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof disconnectHealthSource>>, TError, {
        data: BodyType<HealthDisconnectInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof disconnectHealthSource>>, TError, {
    data: BodyType<HealthDisconnectInput>;
}, TContext>;
export declare const getImportHealthDataUrl: () => string;
/**
 * Accepts raw samples from a provider, persists them to raw_health_data, normalizes each into health_metrics, and re-aggregates the affected days into daily_health_summary. Consent-gated.
 * @summary Import raw health samples (stored, normalized, aggregated)
 */
export declare const importHealthData: (healthImportInput: HealthImportInput, options?: RequestInit) => Promise<HealthImportResult>;
export declare const getImportHealthDataMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof importHealthData>>, TError, {
        data: BodyType<HealthImportInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof importHealthData>>, TError, {
    data: BodyType<HealthImportInput>;
}, TContext>;
export type ImportHealthDataMutationResult = NonNullable<Awaited<ReturnType<typeof importHealthData>>>;
export type ImportHealthDataMutationBody = BodyType<HealthImportInput>;
export type ImportHealthDataMutationError = ErrorType<ErrorResponse>;
/**
* @summary Import raw health samples (stored, normalized, aggregated)
*/
export declare const useImportHealthData: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof importHealthData>>, TError, {
        data: BodyType<HealthImportInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof importHealthData>>, TError, {
    data: BodyType<HealthImportInput>;
}, TContext>;
export declare const getSyncHealthDataUrl: () => string;
/**
 * @summary Re-aggregate stored metrics into daily summaries and recompute scores
 */
export declare const syncHealthData: (healthSyncInput?: HealthSyncInput, options?: RequestInit) => Promise<HealthSyncResult>;
export declare const getSyncHealthDataMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof syncHealthData>>, TError, {
        data?: BodyType<HealthSyncInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof syncHealthData>>, TError, {
    data?: BodyType<HealthSyncInput>;
}, TContext>;
export type SyncHealthDataMutationResult = NonNullable<Awaited<ReturnType<typeof syncHealthData>>>;
export type SyncHealthDataMutationBody = BodyType<HealthSyncInput> | undefined;
export type SyncHealthDataMutationError = ErrorType<ErrorResponse>;
/**
* @summary Re-aggregate stored metrics into daily summaries and recompute scores
*/
export declare const useSyncHealthData: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof syncHealthData>>, TError, {
        data?: BodyType<HealthSyncInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof syncHealthData>>, TError, {
    data?: BodyType<HealthSyncInput>;
}, TContext>;
export declare const getDeleteHealthDataUrl: () => string;
/**
 * Permanently deletes the stored raw samples and normalized metrics for the given provider, then re-aggregates and recomputes the affected days. The connection row itself is kept (status reset) so the user can re-import.
 * @summary Delete all imported health data for a provider
 */
export declare const deleteHealthData: (healthDeleteInput: HealthDeleteInput, options?: RequestInit) => Promise<HealthDeleteResult>;
export declare const getDeleteHealthDataMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteHealthData>>, TError, {
        data: BodyType<HealthDeleteInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteHealthData>>, TError, {
    data: BodyType<HealthDeleteInput>;
}, TContext>;
export type DeleteHealthDataMutationResult = NonNullable<Awaited<ReturnType<typeof deleteHealthData>>>;
export type DeleteHealthDataMutationBody = BodyType<HealthDeleteInput>;
export type DeleteHealthDataMutationError = ErrorType<ErrorResponse>;
/**
* @summary Delete all imported health data for a provider
*/
export declare const useDeleteHealthData: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteHealthData>>, TError, {
        data: BodyType<HealthDeleteInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteHealthData>>, TError, {
    data: BodyType<HealthDeleteInput>;
}, TContext>;
export declare const getGetHealthImportSummaryUrl: () => string;
/**
 * For each provider the user has imported data from, returns the number of normalized samples, the time span they cover, and a per-metric-type breakdown (count, latest value, latest timestamp). Lets the user see exactly which metrics were captured and when. Consent-gated.
 * @summary Per-provider summary of imported health metrics
 */
export declare const getHealthImportSummary: (options?: RequestInit) => Promise<HealthImportSummary[]>;
export declare const getGetHealthImportSummaryQueryKey: () => readonly ["/api/health/import-summary"];
export declare const getGetHealthImportSummaryQueryOptions: <TData = Awaited<ReturnType<typeof getHealthImportSummary>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getHealthImportSummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getHealthImportSummary>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetHealthImportSummaryQueryResult = NonNullable<Awaited<ReturnType<typeof getHealthImportSummary>>>;
export type GetHealthImportSummaryQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Per-provider summary of imported health metrics
 */
export declare function useGetHealthImportSummary<TData = Awaited<ReturnType<typeof getHealthImportSummary>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getHealthImportSummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListHealthMetricsUrl: (params?: ListHealthMetricsParams) => string;
/**
 * @summary List normalized health metrics
 */
export declare const listHealthMetrics: (params?: ListHealthMetricsParams, options?: RequestInit) => Promise<HealthMetric[]>;
export declare const getListHealthMetricsQueryKey: (params?: ListHealthMetricsParams) => readonly ["/api/health/metrics", ...ListHealthMetricsParams[]];
export declare const getListHealthMetricsQueryOptions: <TData = Awaited<ReturnType<typeof listHealthMetrics>>, TError = ErrorType<ErrorResponse>>(params?: ListHealthMetricsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listHealthMetrics>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listHealthMetrics>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListHealthMetricsQueryResult = NonNullable<Awaited<ReturnType<typeof listHealthMetrics>>>;
export type ListHealthMetricsQueryError = ErrorType<ErrorResponse>;
/**
 * @summary List normalized health metrics
 */
export declare function useListHealthMetrics<TData = Awaited<ReturnType<typeof listHealthMetrics>>, TError = ErrorType<ErrorResponse>>(params?: ListHealthMetricsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listHealthMetrics>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetHealthSummaryTodayUrl: () => string;
/**
 * @summary Today's aggregated daily health summary
 */
export declare const getHealthSummaryToday: (options?: RequestInit) => Promise<DailyHealthSummary>;
export declare const getGetHealthSummaryTodayQueryKey: () => readonly ["/api/health/summary/today"];
export declare const getGetHealthSummaryTodayQueryOptions: <TData = Awaited<ReturnType<typeof getHealthSummaryToday>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getHealthSummaryToday>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getHealthSummaryToday>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetHealthSummaryTodayQueryResult = NonNullable<Awaited<ReturnType<typeof getHealthSummaryToday>>>;
export type GetHealthSummaryTodayQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Today's aggregated daily health summary
 */
export declare function useGetHealthSummaryToday<TData = Awaited<ReturnType<typeof getHealthSummaryToday>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getHealthSummaryToday>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetHealthSummaryByDateUrl: (date: string) => string;
/**
 * @summary Aggregated daily health summary for a date
 */
export declare const getHealthSummaryByDate: (date: string, options?: RequestInit) => Promise<DailyHealthSummary>;
export declare const getGetHealthSummaryByDateQueryKey: (date: string) => readonly [`/api/health/summary/${string}`];
export declare const getGetHealthSummaryByDateQueryOptions: <TData = Awaited<ReturnType<typeof getHealthSummaryByDate>>, TError = ErrorType<ErrorResponse>>(date: string, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getHealthSummaryByDate>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getHealthSummaryByDate>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetHealthSummaryByDateQueryResult = NonNullable<Awaited<ReturnType<typeof getHealthSummaryByDate>>>;
export type GetHealthSummaryByDateQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Aggregated daily health summary for a date
 */
export declare function useGetHealthSummaryByDate<TData = Awaited<ReturnType<typeof getHealthSummaryByDate>>, TError = ErrorType<ErrorResponse>>(date: string, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getHealthSummaryByDate>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetWearableOAuthUrlUrl: (params: GetWearableOAuthUrlParams) => string;
/**
 * Returns the authorization URL the app should open in a browser so the user can grant access. In demo mode (provider credentials not configured) returns a demo-connect URL that immediately creates a seeded connection.
 * @summary Get the OAuth authorization URL for a third-party wearable provider
 */
export declare const getWearableOAuthUrl: (params: GetWearableOAuthUrlParams, options?: RequestInit) => Promise<WearableOAuthUrl>;
export declare const getGetWearableOAuthUrlQueryKey: (params?: GetWearableOAuthUrlParams) => readonly ["/api/health/oauth/url", ...GetWearableOAuthUrlParams[]];
export declare const getGetWearableOAuthUrlQueryOptions: <TData = Awaited<ReturnType<typeof getWearableOAuthUrl>>, TError = ErrorType<ErrorResponse>>(params: GetWearableOAuthUrlParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getWearableOAuthUrl>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getWearableOAuthUrl>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetWearableOAuthUrlQueryResult = NonNullable<Awaited<ReturnType<typeof getWearableOAuthUrl>>>;
export type GetWearableOAuthUrlQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Get the OAuth authorization URL for a third-party wearable provider
 */
export declare function useGetWearableOAuthUrl<TData = Awaited<ReturnType<typeof getWearableOAuthUrl>>, TError = ErrorType<ErrorResponse>>(params: GetWearableOAuthUrlParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getWearableOAuthUrl>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getSyncWearableDataUrl: () => string;
/**
 * Uses the stored access token for the given provider to fetch recent health data and run it through the existing import pipeline. If the token is expired and a refresh token is present, refreshes automatically.
 * @summary Pull fresh data from a connected wearable using stored OAuth token
 */
export declare const syncWearableData: (wearableSyncInput: WearableSyncInput, options?: RequestInit) => Promise<WearableSyncResult>;
export declare const getSyncWearableDataMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof syncWearableData>>, TError, {
        data: BodyType<WearableSyncInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof syncWearableData>>, TError, {
    data: BodyType<WearableSyncInput>;
}, TContext>;
export type SyncWearableDataMutationResult = NonNullable<Awaited<ReturnType<typeof syncWearableData>>>;
export type SyncWearableDataMutationBody = BodyType<WearableSyncInput>;
export type SyncWearableDataMutationError = ErrorType<ErrorResponse>;
/**
* @summary Pull fresh data from a connected wearable using stored OAuth token
*/
export declare const useSyncWearableData: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof syncWearableData>>, TError, {
        data: BodyType<WearableSyncInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof syncWearableData>>, TError, {
    data: BodyType<WearableSyncInput>;
}, TContext>;
export declare const getGetScoreTodayUrl: () => string;
/**
 * @summary Today's Biological Score
 */
export declare const getScoreToday: (options?: RequestInit) => Promise<Score>;
export declare const getGetScoreTodayQueryKey: () => readonly ["/api/scores/today"];
export declare const getGetScoreTodayQueryOptions: <TData = Awaited<ReturnType<typeof getScoreToday>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getScoreToday>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getScoreToday>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetScoreTodayQueryResult = NonNullable<Awaited<ReturnType<typeof getScoreToday>>>;
export type GetScoreTodayQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Today's Biological Score
 */
export declare function useGetScoreToday<TData = Awaited<ReturnType<typeof getScoreToday>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getScoreToday>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListScoreHistoryUrl: (params?: ListScoreHistoryParams) => string;
/**
 * @summary Biological Score trend series
 */
export declare const listScoreHistory: (params?: ListScoreHistoryParams, options?: RequestInit) => Promise<ScorePoint[]>;
export declare const getListScoreHistoryQueryKey: (params?: ListScoreHistoryParams) => readonly ["/api/scores/history", ...ListScoreHistoryParams[]];
export declare const getListScoreHistoryQueryOptions: <TData = Awaited<ReturnType<typeof listScoreHistory>>, TError = ErrorType<ErrorResponse>>(params?: ListScoreHistoryParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listScoreHistory>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listScoreHistory>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListScoreHistoryQueryResult = NonNullable<Awaited<ReturnType<typeof listScoreHistory>>>;
export type ListScoreHistoryQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Biological Score trend series
 */
export declare function useListScoreHistory<TData = Awaited<ReturnType<typeof listScoreHistory>>, TError = ErrorType<ErrorResponse>>(params?: ListScoreHistoryParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listScoreHistory>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetScoreExplanationUrl: (params?: GetScoreExplanationParams) => string;
/**
 * @summary Deterministic explanation of the latest score
 */
export declare const getScoreExplanation: (params?: GetScoreExplanationParams, options?: RequestInit) => Promise<ScoreExplanation>;
export declare const getGetScoreExplanationQueryKey: (params?: GetScoreExplanationParams) => readonly ["/api/scores/explanation", ...GetScoreExplanationParams[]];
export declare const getGetScoreExplanationQueryOptions: <TData = Awaited<ReturnType<typeof getScoreExplanation>>, TError = ErrorType<ErrorResponse>>(params?: GetScoreExplanationParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getScoreExplanation>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getScoreExplanation>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetScoreExplanationQueryResult = NonNullable<Awaited<ReturnType<typeof getScoreExplanation>>>;
export type GetScoreExplanationQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Deterministic explanation of the latest score
 */
export declare function useGetScoreExplanation<TData = Awaited<ReturnType<typeof getScoreExplanation>>, TError = ErrorType<ErrorResponse>>(params?: GetScoreExplanationParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getScoreExplanation>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetScoreModelChangesUrl: () => string;
/**
 * @summary Whether a model/policy update recently changed how the score is computed
 */
export declare const getScoreModelChanges: (options?: RequestInit) => Promise<ScoreModelChange>;
export declare const getGetScoreModelChangesQueryKey: () => readonly ["/api/scores/model-changes"];
export declare const getGetScoreModelChangesQueryOptions: <TData = Awaited<ReturnType<typeof getScoreModelChanges>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getScoreModelChanges>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getScoreModelChanges>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetScoreModelChangesQueryResult = NonNullable<Awaited<ReturnType<typeof getScoreModelChanges>>>;
export type GetScoreModelChangesQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Whether a model/policy update recently changed how the score is computed
 */
export declare function useGetScoreModelChanges<TData = Awaited<ReturnType<typeof getScoreModelChanges>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getScoreModelChanges>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getRecomputeScoresUrl: () => string;
/**
 * @summary Recompute scores from daily summaries
 */
export declare const recomputeScores: (scoreRecomputeInput?: ScoreRecomputeInput, options?: RequestInit) => Promise<Score[]>;
export declare const getRecomputeScoresMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof recomputeScores>>, TError, {
        data?: BodyType<ScoreRecomputeInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof recomputeScores>>, TError, {
    data?: BodyType<ScoreRecomputeInput>;
}, TContext>;
export type RecomputeScoresMutationResult = NonNullable<Awaited<ReturnType<typeof recomputeScores>>>;
export type RecomputeScoresMutationBody = BodyType<ScoreRecomputeInput> | undefined;
export type RecomputeScoresMutationError = ErrorType<ErrorResponse>;
/**
* @summary Recompute scores from daily summaries
*/
export declare const useRecomputeScores: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof recomputeScores>>, TError, {
        data?: BodyType<ScoreRecomputeInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof recomputeScores>>, TError, {
    data?: BodyType<ScoreRecomputeInput>;
}, TContext>;
export declare const getListWrappedUrl: () => string;
/**
 * @summary List the user's available Wrapped snapshots (newest first)
 */
export declare const listWrapped: (options?: RequestInit) => Promise<WrappedSummary[]>;
export declare const getListWrappedQueryKey: () => readonly ["/api/wrapped"];
export declare const getListWrappedQueryOptions: <TData = Awaited<ReturnType<typeof listWrapped>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listWrapped>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listWrapped>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListWrappedQueryResult = NonNullable<Awaited<ReturnType<typeof listWrapped>>>;
export type ListWrappedQueryError = ErrorType<ErrorResponse>;
/**
 * @summary List the user's available Wrapped snapshots (newest first)
 */
export declare function useListWrapped<TData = Awaited<ReturnType<typeof listWrapped>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listWrapped>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetWrappedCurrentUrl: (params?: GetWrappedCurrentParams) => string;
/**
 * @summary Build (and persist) the current period's Wrapped
 */
export declare const getWrappedCurrent: (params?: GetWrappedCurrentParams, options?: RequestInit) => Promise<WrappedData>;
export declare const getGetWrappedCurrentQueryKey: (params?: GetWrappedCurrentParams) => readonly ["/api/wrapped/current", ...GetWrappedCurrentParams[]];
export declare const getGetWrappedCurrentQueryOptions: <TData = Awaited<ReturnType<typeof getWrappedCurrent>>, TError = ErrorType<ErrorResponse>>(params?: GetWrappedCurrentParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getWrappedCurrent>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getWrappedCurrent>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetWrappedCurrentQueryResult = NonNullable<Awaited<ReturnType<typeof getWrappedCurrent>>>;
export type GetWrappedCurrentQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Build (and persist) the current period's Wrapped
 */
export declare function useGetWrappedCurrent<TData = Awaited<ReturnType<typeof getWrappedCurrent>>, TError = ErrorType<ErrorResponse>>(params?: GetWrappedCurrentParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getWrappedCurrent>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetWrappedByPeriodUrl: (periodKey: string) => string;
/**
 * @summary Fetch a persisted Wrapped snapshot by period key
 */
export declare const getWrappedByPeriod: (periodKey: string, options?: RequestInit) => Promise<WrappedData>;
export declare const getGetWrappedByPeriodQueryKey: (periodKey: string) => readonly [`/api/wrapped/${string}`];
export declare const getGetWrappedByPeriodQueryOptions: <TData = Awaited<ReturnType<typeof getWrappedByPeriod>>, TError = ErrorType<ErrorResponse>>(periodKey: string, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getWrappedByPeriod>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getWrappedByPeriod>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetWrappedByPeriodQueryResult = NonNullable<Awaited<ReturnType<typeof getWrappedByPeriod>>>;
export type GetWrappedByPeriodQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Fetch a persisted Wrapped snapshot by period key
 */
export declare function useGetWrappedByPeriod<TData = Awaited<ReturnType<typeof getWrappedByPeriod>>, TError = ErrorType<ErrorResponse>>(periodKey: string, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getWrappedByPeriod>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListRecommendationsTodayUrl: (params?: ListRecommendationsTodayParams) => string;
/**
 * @summary Today's personalized recommendations
 */
export declare const listRecommendationsToday: (params?: ListRecommendationsTodayParams, options?: RequestInit) => Promise<Recommendation[]>;
export declare const getListRecommendationsTodayQueryKey: (params?: ListRecommendationsTodayParams) => readonly ["/api/recommendations/today", ...ListRecommendationsTodayParams[]];
export declare const getListRecommendationsTodayQueryOptions: <TData = Awaited<ReturnType<typeof listRecommendationsToday>>, TError = ErrorType<ErrorResponse>>(params?: ListRecommendationsTodayParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listRecommendationsToday>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listRecommendationsToday>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListRecommendationsTodayQueryResult = NonNullable<Awaited<ReturnType<typeof listRecommendationsToday>>>;
export type ListRecommendationsTodayQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Today's personalized recommendations
 */
export declare function useListRecommendationsToday<TData = Awaited<ReturnType<typeof listRecommendationsToday>>, TError = ErrorType<ErrorResponse>>(params?: ListRecommendationsTodayParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listRecommendationsToday>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGenerateRecommendationsUrl: () => string;
/**
 * @summary Generate and persist recommendations from the current score
 */
export declare const generateRecommendations: (recommendationGenerateInput?: RecommendationGenerateInput, options?: RequestInit) => Promise<Recommendation[]>;
export declare const getGenerateRecommendationsMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof generateRecommendations>>, TError, {
        data?: BodyType<RecommendationGenerateInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof generateRecommendations>>, TError, {
    data?: BodyType<RecommendationGenerateInput>;
}, TContext>;
export type GenerateRecommendationsMutationResult = NonNullable<Awaited<ReturnType<typeof generateRecommendations>>>;
export type GenerateRecommendationsMutationBody = BodyType<RecommendationGenerateInput> | undefined;
export type GenerateRecommendationsMutationError = ErrorType<ErrorResponse>;
/**
* @summary Generate and persist recommendations from the current score
*/
export declare const useGenerateRecommendations: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof generateRecommendations>>, TError, {
        data?: BodyType<RecommendationGenerateInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof generateRecommendations>>, TError, {
    data?: BodyType<RecommendationGenerateInput>;
}, TContext>;
export declare const getCompleteRecommendationUrl: (id: string) => string;
/**
 * @summary Mark a recommendation as completed
 */
export declare const completeRecommendation: (id: string, options?: RequestInit) => Promise<Recommendation>;
export declare const getCompleteRecommendationMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof completeRecommendation>>, TError, {
        id: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof completeRecommendation>>, TError, {
    id: string;
}, TContext>;
export type CompleteRecommendationMutationResult = NonNullable<Awaited<ReturnType<typeof completeRecommendation>>>;
export type CompleteRecommendationMutationError = ErrorType<ErrorResponse>;
/**
* @summary Mark a recommendation as completed
*/
export declare const useCompleteRecommendation: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof completeRecommendation>>, TError, {
        id: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof completeRecommendation>>, TError, {
    id: string;
}, TContext>;
export declare const getGetOutcomeFeedbackUrl: (id: string) => string;
/**
 * @summary Structured outcome-feedback for one recommendation (Kap. 12)
 */
export declare const getOutcomeFeedback: (id: string, options?: RequestInit) => Promise<OutcomeFeedback>;
export declare const getGetOutcomeFeedbackQueryKey: (id: string) => readonly [`/api/recommendations/${string}/feedback`];
export declare const getGetOutcomeFeedbackQueryOptions: <TData = Awaited<ReturnType<typeof getOutcomeFeedback>>, TError = ErrorType<ErrorResponse>>(id: string, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getOutcomeFeedback>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getOutcomeFeedback>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetOutcomeFeedbackQueryResult = NonNullable<Awaited<ReturnType<typeof getOutcomeFeedback>>>;
export type GetOutcomeFeedbackQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Structured outcome-feedback for one recommendation (Kap. 12)
 */
export declare function useGetOutcomeFeedback<TData = Awaited<ReturnType<typeof getOutcomeFeedback>>, TError = ErrorType<ErrorResponse>>(id: string, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getOutcomeFeedback>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getSubmitOutcomeFeedbackUrl: (id: string) => string;
/**
 * @summary Submit adherence / subjective-effect / safety feedback for a recommendation (Kap. 12)
 */
export declare const submitOutcomeFeedback: (id: string, submitOutcomeFeedbackInput: SubmitOutcomeFeedbackInput, options?: RequestInit) => Promise<OutcomeFeedback>;
export declare const getSubmitOutcomeFeedbackMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof submitOutcomeFeedback>>, TError, {
        id: string;
        data: BodyType<SubmitOutcomeFeedbackInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof submitOutcomeFeedback>>, TError, {
    id: string;
    data: BodyType<SubmitOutcomeFeedbackInput>;
}, TContext>;
export type SubmitOutcomeFeedbackMutationResult = NonNullable<Awaited<ReturnType<typeof submitOutcomeFeedback>>>;
export type SubmitOutcomeFeedbackMutationBody = BodyType<SubmitOutcomeFeedbackInput>;
export type SubmitOutcomeFeedbackMutationError = ErrorType<ErrorResponse>;
/**
* @summary Submit adherence / subjective-effect / safety feedback for a recommendation (Kap. 12)
*/
export declare const useSubmitOutcomeFeedback: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof submitOutcomeFeedback>>, TError, {
        id: string;
        data: BodyType<SubmitOutcomeFeedbackInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof submitOutcomeFeedback>>, TError, {
    id: string;
    data: BodyType<SubmitOutcomeFeedbackInput>;
}, TContext>;
export declare const getGetCoachSummaryUrl: () => string;
/**
 * Returns a personalized AI Coach daily summary. Requires the Athlete or Longevity entitlement tier. Free users receive HTTP 402 and should be redirected to the membership screen.
 * @summary Premium AI Coach daily summary (Athlete+)
 */
export declare const getCoachSummary: (options?: RequestInit) => Promise<CoachSummaryResponse>;
export declare const getGetCoachSummaryQueryKey: () => readonly ["/api/coach/summary"];
export declare const getGetCoachSummaryQueryOptions: <TData = Awaited<ReturnType<typeof getCoachSummary>>, TError = ErrorType<UpgradeRequiredResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getCoachSummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getCoachSummary>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetCoachSummaryQueryResult = NonNullable<Awaited<ReturnType<typeof getCoachSummary>>>;
export type GetCoachSummaryQueryError = ErrorType<UpgradeRequiredResponse>;
/**
 * @summary Premium AI Coach daily summary (Athlete+)
 */
export declare function useGetCoachSummary<TData = Awaited<ReturnType<typeof getCoachSummary>>, TError = ErrorType<UpgradeRequiredResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getCoachSummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetPillarProtocolUrl: (key: "recover" | "move" | "fuel" | "mind") => string;
/**
 * Returns the full "Protokoll heute" detail (headline, steps, avoid) for the requested pillar. Requires the Athlete or Longevity entitlement tier. Free users receive HTTP 402.
 * @summary Premium pillar protocol steps (Athlete+)
 */
export declare const getPillarProtocol: (key: "recover" | "move" | "fuel" | "mind", options?: RequestInit) => Promise<PillarProtocolResponse>;
export declare const getGetPillarProtocolQueryKey: (key: "recover" | "move" | "fuel" | "mind") => readonly ["/api/pillar/recover/protocol" | "/api/pillar/move/protocol" | "/api/pillar/fuel/protocol" | "/api/pillar/mind/protocol"];
export declare const getGetPillarProtocolQueryOptions: <TData = Awaited<ReturnType<typeof getPillarProtocol>>, TError = ErrorType<ErrorResponse | UpgradeRequiredResponse>>(key: "recover" | "move" | "fuel" | "mind", options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPillarProtocol>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getPillarProtocol>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetPillarProtocolQueryResult = NonNullable<Awaited<ReturnType<typeof getPillarProtocol>>>;
export type GetPillarProtocolQueryError = ErrorType<ErrorResponse | UpgradeRequiredResponse>;
/**
 * @summary Premium pillar protocol steps (Athlete+)
 */
export declare function useGetPillarProtocol<TData = Awaited<ReturnType<typeof getPillarProtocol>>, TError = ErrorType<ErrorResponse | UpgradeRequiredResponse>>(key: 'recover' | 'move' | 'fuel' | 'mind', options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPillarProtocol>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getSendCoachMessageUrl: () => string;
/**
 * Streams the Coach's answer as text/event-stream. Each `data:` frame is a JSON object: `{ "content": "<delta>" }` for text chunks, optionally `{ "safetyOverride": "<text>" }` when the post-generation safety check replaces the answer, `{ "error": "<code>" }` on failure, and a final `{ "done": true }`. Consent-gated (ai_processing) and guardrailed before and after the model.
 * @summary Stream an AI Coach answer (Server-Sent Events)
 */
export declare const sendCoachMessage: (coachMessageInput: CoachMessageInput, options?: RequestInit) => Promise<string>;
export declare const getSendCoachMessageMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof sendCoachMessage>>, TError, {
        data: BodyType<CoachMessageInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof sendCoachMessage>>, TError, {
    data: BodyType<CoachMessageInput>;
}, TContext>;
export type SendCoachMessageMutationResult = NonNullable<Awaited<ReturnType<typeof sendCoachMessage>>>;
export type SendCoachMessageMutationBody = BodyType<CoachMessageInput>;
export type SendCoachMessageMutationError = ErrorType<ErrorResponse>;
/**
* @summary Stream an AI Coach answer (Server-Sent Events)
*/
export declare const useSendCoachMessage: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof sendCoachMessage>>, TError, {
        data: BodyType<CoachMessageInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof sendCoachMessage>>, TError, {
    data: BodyType<CoachMessageInput>;
}, TContext>;
export declare const getGetCoachDailyPlanUrl: () => string;
/**
 * @summary Generate the AI Coach daily plan narrative
 */
export declare const getCoachDailyPlan: (coachPlanInput: CoachPlanInput, options?: RequestInit) => Promise<CoachTextResponse>;
export declare const getGetCoachDailyPlanMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof getCoachDailyPlan>>, TError, {
        data: BodyType<CoachPlanInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof getCoachDailyPlan>>, TError, {
    data: BodyType<CoachPlanInput>;
}, TContext>;
export type GetCoachDailyPlanMutationResult = NonNullable<Awaited<ReturnType<typeof getCoachDailyPlan>>>;
export type GetCoachDailyPlanMutationBody = BodyType<CoachPlanInput>;
export type GetCoachDailyPlanMutationError = ErrorType<ErrorResponse>;
/**
* @summary Generate the AI Coach daily plan narrative
*/
export declare const useGetCoachDailyPlan: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof getCoachDailyPlan>>, TError, {
        data: BodyType<CoachPlanInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof getCoachDailyPlan>>, TError, {
    data: BodyType<CoachPlanInput>;
}, TContext>;
export declare const getGetCoachCheckInUrl: () => string;
/**
 * @summary Generate the AI Coach check-in reflection
 */
export declare const getCoachCheckIn: (coachPlanInput: CoachPlanInput, options?: RequestInit) => Promise<CoachTextResponse>;
export declare const getGetCoachCheckInMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof getCoachCheckIn>>, TError, {
        data: BodyType<CoachPlanInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof getCoachCheckIn>>, TError, {
    data: BodyType<CoachPlanInput>;
}, TContext>;
export type GetCoachCheckInMutationResult = NonNullable<Awaited<ReturnType<typeof getCoachCheckIn>>>;
export type GetCoachCheckInMutationBody = BodyType<CoachPlanInput>;
export type GetCoachCheckInMutationError = ErrorType<ErrorResponse>;
/**
* @summary Generate the AI Coach check-in reflection
*/
export declare const useGetCoachCheckIn: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof getCoachCheckIn>>, TError, {
        data: BodyType<CoachPlanInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof getCoachCheckIn>>, TError, {
    data: BodyType<CoachPlanInput>;
}, TContext>;
export declare const getGetCoachWeeklyReviewUrl: () => string;
/**
 * @summary Generate the AI Coach weekly review narrative
 */
export declare const getCoachWeeklyReview: (coachPlanInput: CoachPlanInput, options?: RequestInit) => Promise<CoachTextResponse>;
export declare const getGetCoachWeeklyReviewMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof getCoachWeeklyReview>>, TError, {
        data: BodyType<CoachPlanInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof getCoachWeeklyReview>>, TError, {
    data: BodyType<CoachPlanInput>;
}, TContext>;
export type GetCoachWeeklyReviewMutationResult = NonNullable<Awaited<ReturnType<typeof getCoachWeeklyReview>>>;
export type GetCoachWeeklyReviewMutationBody = BodyType<CoachPlanInput>;
export type GetCoachWeeklyReviewMutationError = ErrorType<ErrorResponse>;
/**
* @summary Generate the AI Coach weekly review narrative
*/
export declare const useGetCoachWeeklyReview: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof getCoachWeeklyReview>>, TError, {
        data: BodyType<CoachPlanInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof getCoachWeeklyReview>>, TError, {
    data: BodyType<CoachPlanInput>;
}, TContext>;
export declare const getGetPublicObjectUrl: (filePath: string) => string;
/**
 * @summary Serve a public asset from PUBLIC_OBJECT_SEARCH_PATHS
 */
export declare const getPublicObject: (filePath: string, options?: RequestInit) => Promise<Blob>;
export declare const getGetPublicObjectQueryKey: (filePath: string) => readonly [`/api/storage/public-objects/${string}`];
export declare const getGetPublicObjectQueryOptions: <TData = Awaited<ReturnType<typeof getPublicObject>>, TError = ErrorType<ErrorResponse>>(filePath: string, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPublicObject>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getPublicObject>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetPublicObjectQueryResult = NonNullable<Awaited<ReturnType<typeof getPublicObject>>>;
export type GetPublicObjectQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Serve a public asset from PUBLIC_OBJECT_SEARCH_PATHS
 */
export declare function useGetPublicObject<TData = Awaited<ReturnType<typeof getPublicObject>>, TError = ErrorType<ErrorResponse>>(filePath: string, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPublicObject>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetStorageObjectUrl: (objectPath: string) => string;
/**
 * @summary Serve an object entity from PRIVATE_OBJECT_DIR
 */
export declare const getStorageObject: (objectPath: string, options?: RequestInit) => Promise<Blob>;
export declare const getGetStorageObjectQueryKey: (objectPath: string) => readonly [`/api/storage/objects/${string}`];
export declare const getGetStorageObjectQueryOptions: <TData = Awaited<ReturnType<typeof getStorageObject>>, TError = ErrorType<ErrorResponse>>(objectPath: string, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getStorageObject>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getStorageObject>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetStorageObjectQueryResult = NonNullable<Awaited<ReturnType<typeof getStorageObject>>>;
export type GetStorageObjectQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Serve an object entity from PRIVATE_OBJECT_DIR
 */
export declare function useGetStorageObject<TData = Awaited<ReturnType<typeof getStorageObject>>, TError = ErrorType<ErrorResponse>>(objectPath: string, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getStorageObject>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetArticleTodayUrl: () => string;
/**
 * @summary Get today's published article
 */
export declare const getArticleToday: (options?: RequestInit) => Promise<ArticleFull>;
export declare const getGetArticleTodayQueryKey: () => readonly ["/api/articles/today"];
export declare const getGetArticleTodayQueryOptions: <TData = Awaited<ReturnType<typeof getArticleToday>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getArticleToday>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getArticleToday>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetArticleTodayQueryResult = NonNullable<Awaited<ReturnType<typeof getArticleToday>>>;
export type GetArticleTodayQueryError = ErrorType<unknown>;
/**
 * @summary Get today's published article
 */
export declare function useGetArticleToday<TData = Awaited<ReturnType<typeof getArticleToday>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getArticleToday>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListArticlesUrl: (params?: ListArticlesParams) => string;
/**
 * @summary Archive — paginated, filterable article list
 */
export declare const listArticles: (params?: ListArticlesParams, options?: RequestInit) => Promise<ListArticles200>;
export declare const getListArticlesQueryKey: (params?: ListArticlesParams) => readonly ["/api/articles", ...ListArticlesParams[]];
export declare const getListArticlesQueryOptions: <TData = Awaited<ReturnType<typeof listArticles>>, TError = ErrorType<unknown>>(params?: ListArticlesParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listArticles>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listArticles>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListArticlesQueryResult = NonNullable<Awaited<ReturnType<typeof listArticles>>>;
export type ListArticlesQueryError = ErrorType<unknown>;
/**
 * @summary Archive — paginated, filterable article list
 */
export declare function useListArticles<TData = Awaited<ReturnType<typeof listArticles>>, TError = ErrorType<unknown>>(params?: ListArticlesParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listArticles>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetArticleUrl: (id: string) => string;
/**
 * @summary Single article by id
 */
export declare const getArticle: (id: string, options?: RequestInit) => Promise<ArticleFull>;
export declare const getGetArticleQueryKey: (id: string) => readonly [`/api/articles/${string}`];
export declare const getGetArticleQueryOptions: <TData = Awaited<ReturnType<typeof getArticle>>, TError = ErrorType<void>>(id: string, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getArticle>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getArticle>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetArticleQueryResult = NonNullable<Awaited<ReturnType<typeof getArticle>>>;
export type GetArticleQueryError = ErrorType<void>;
/**
 * @summary Single article by id
 */
export declare function useGetArticle<TData = Awaited<ReturnType<typeof getArticle>>, TError = ErrorType<void>>(id: string, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getArticle>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getMarkArticleReadUrl: (id: string) => string;
/**
 * @summary Mark article started/completed, submit quiz answer
 */
export declare const markArticleRead: (id: string, markArticleReadBody: MarkArticleReadBody, options?: RequestInit) => Promise<MarkArticleRead200>;
export declare const getMarkArticleReadMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof markArticleRead>>, TError, {
        id: string;
        data: BodyType<MarkArticleReadBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof markArticleRead>>, TError, {
    id: string;
    data: BodyType<MarkArticleReadBody>;
}, TContext>;
export type MarkArticleReadMutationResult = NonNullable<Awaited<ReturnType<typeof markArticleRead>>>;
export type MarkArticleReadMutationBody = BodyType<MarkArticleReadBody>;
export type MarkArticleReadMutationError = ErrorType<unknown>;
/**
* @summary Mark article started/completed, submit quiz answer
*/
export declare const useMarkArticleRead: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof markArticleRead>>, TError, {
        id: string;
        data: BodyType<MarkArticleReadBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof markArticleRead>>, TError, {
    id: string;
    data: BodyType<MarkArticleReadBody>;
}, TContext>;
export declare const getSaveArticleUrl: (id: string) => string;
/**
 * @summary Bookmark article
 */
export declare const saveArticle: (id: string, options?: RequestInit) => Promise<void>;
export declare const getSaveArticleMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof saveArticle>>, TError, {
        id: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof saveArticle>>, TError, {
    id: string;
}, TContext>;
export type SaveArticleMutationResult = NonNullable<Awaited<ReturnType<typeof saveArticle>>>;
export type SaveArticleMutationError = ErrorType<unknown>;
/**
* @summary Bookmark article
*/
export declare const useSaveArticle: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof saveArticle>>, TError, {
        id: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof saveArticle>>, TError, {
    id: string;
}, TContext>;
export declare const getUnsaveArticleUrl: (id: string) => string;
/**
 * @summary Remove bookmark
 */
export declare const unsaveArticle: (id: string, options?: RequestInit) => Promise<void>;
export declare const getUnsaveArticleMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof unsaveArticle>>, TError, {
        id: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof unsaveArticle>>, TError, {
    id: string;
}, TContext>;
export type UnsaveArticleMutationResult = NonNullable<Awaited<ReturnType<typeof unsaveArticle>>>;
export type UnsaveArticleMutationError = ErrorType<unknown>;
/**
* @summary Remove bookmark
*/
export declare const useUnsaveArticle: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof unsaveArticle>>, TError, {
        id: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof unsaveArticle>>, TError, {
    id: string;
}, TContext>;
export declare const getGenerateArticleTodayUrl: () => string;
/**
 * @summary Trigger daily AI article generation (API-key guarded cron)
 */
export declare const generateArticleToday: (generateArticleTodayBody?: GenerateArticleTodayBody, options?: RequestInit) => Promise<void>;
export declare const getGenerateArticleTodayMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof generateArticleToday>>, TError, {
        data?: BodyType<GenerateArticleTodayBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof generateArticleToday>>, TError, {
    data?: BodyType<GenerateArticleTodayBody>;
}, TContext>;
export type GenerateArticleTodayMutationResult = NonNullable<Awaited<ReturnType<typeof generateArticleToday>>>;
export type GenerateArticleTodayMutationBody = BodyType<GenerateArticleTodayBody> | undefined;
export type GenerateArticleTodayMutationError = ErrorType<void>;
/**
* @summary Trigger daily AI article generation (API-key guarded cron)
*/
export declare const useGenerateArticleToday: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof generateArticleToday>>, TError, {
        data?: BodyType<GenerateArticleTodayBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof generateArticleToday>>, TError, {
    data?: BodyType<GenerateArticleTodayBody>;
}, TContext>;
export declare const getAdminListArticlesUrl: (params?: AdminListArticlesParams) => string;
/**
 * @summary Admin — paginated article list with read/save stats
 */
export declare const adminListArticles: (params?: AdminListArticlesParams, options?: RequestInit) => Promise<void>;
export declare const getAdminListArticlesQueryKey: (params?: AdminListArticlesParams) => readonly ["/api/admin/articles", ...AdminListArticlesParams[]];
export declare const getAdminListArticlesQueryOptions: <TData = Awaited<ReturnType<typeof adminListArticles>>, TError = ErrorType<unknown>>(params?: AdminListArticlesParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof adminListArticles>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof adminListArticles>>, TError, TData> & {
    queryKey: QueryKey;
};
export type AdminListArticlesQueryResult = NonNullable<Awaited<ReturnType<typeof adminListArticles>>>;
export type AdminListArticlesQueryError = ErrorType<unknown>;
/**
 * @summary Admin — paginated article list with read/save stats
 */
export declare function useAdminListArticles<TData = Awaited<ReturnType<typeof adminListArticles>>, TError = ErrorType<unknown>>(params?: AdminListArticlesParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof adminListArticles>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getAdminUpdateArticleUrl: (id: string) => string;
/**
 * @summary Admin — update article title/body/status
 */
export declare const adminUpdateArticle: (id: string, adminUpdateArticleBody?: AdminUpdateArticleBody, options?: RequestInit) => Promise<void>;
export declare const getAdminUpdateArticleMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof adminUpdateArticle>>, TError, {
        id: string;
        data?: BodyType<AdminUpdateArticleBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof adminUpdateArticle>>, TError, {
    id: string;
    data?: BodyType<AdminUpdateArticleBody>;
}, TContext>;
export type AdminUpdateArticleMutationResult = NonNullable<Awaited<ReturnType<typeof adminUpdateArticle>>>;
export type AdminUpdateArticleMutationBody = BodyType<AdminUpdateArticleBody> | undefined;
export type AdminUpdateArticleMutationError = ErrorType<unknown>;
/**
* @summary Admin — update article title/body/status
*/
export declare const useAdminUpdateArticle: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof adminUpdateArticle>>, TError, {
        id: string;
        data?: BodyType<AdminUpdateArticleBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof adminUpdateArticle>>, TError, {
    id: string;
    data?: BodyType<AdminUpdateArticleBody>;
}, TContext>;
export declare const getGetAdminArticleSettingsUrl: () => string;
/**
 * @summary Admin — get topic priority/exclusion config
 */
export declare const getAdminArticleSettings: (options?: RequestInit) => Promise<void>;
export declare const getGetAdminArticleSettingsQueryKey: () => readonly ["/api/admin/article-settings"];
export declare const getGetAdminArticleSettingsQueryOptions: <TData = Awaited<ReturnType<typeof getAdminArticleSettings>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminArticleSettings>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getAdminArticleSettings>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetAdminArticleSettingsQueryResult = NonNullable<Awaited<ReturnType<typeof getAdminArticleSettings>>>;
export type GetAdminArticleSettingsQueryError = ErrorType<unknown>;
/**
 * @summary Admin — get topic priority/exclusion config
 */
export declare function useGetAdminArticleSettings<TData = Awaited<ReturnType<typeof getAdminArticleSettings>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminArticleSettings>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpdateAdminArticleSettingsUrl: () => string;
/**
 * @summary Admin — update topic priority/exclusion config
 */
export declare const updateAdminArticleSettings: (updateAdminArticleSettingsBody?: UpdateAdminArticleSettingsBody, options?: RequestInit) => Promise<void>;
export declare const getUpdateAdminArticleSettingsMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAdminArticleSettings>>, TError, {
        data?: BodyType<UpdateAdminArticleSettingsBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateAdminArticleSettings>>, TError, {
    data?: BodyType<UpdateAdminArticleSettingsBody>;
}, TContext>;
export type UpdateAdminArticleSettingsMutationResult = NonNullable<Awaited<ReturnType<typeof updateAdminArticleSettings>>>;
export type UpdateAdminArticleSettingsMutationBody = BodyType<UpdateAdminArticleSettingsBody> | undefined;
export type UpdateAdminArticleSettingsMutationError = ErrorType<unknown>;
/**
* @summary Admin — update topic priority/exclusion config
*/
export declare const useUpdateAdminArticleSettings: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAdminArticleSettings>>, TError, {
        data?: BodyType<UpdateAdminArticleSettingsBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateAdminArticleSettings>>, TError, {
    data?: BodyType<UpdateAdminArticleSettingsBody>;
}, TContext>;
export declare const getAdminGenerateArticleUrl: () => string;
/**
 * @summary Admin — trigger daily AI article generation (admin-auth protected)
 */
export declare const adminGenerateArticle: (adminGenerateArticleBody?: AdminGenerateArticleBody, options?: RequestInit) => Promise<void>;
export declare const getAdminGenerateArticleMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof adminGenerateArticle>>, TError, {
        data?: BodyType<AdminGenerateArticleBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof adminGenerateArticle>>, TError, {
    data?: BodyType<AdminGenerateArticleBody>;
}, TContext>;
export type AdminGenerateArticleMutationResult = NonNullable<Awaited<ReturnType<typeof adminGenerateArticle>>>;
export type AdminGenerateArticleMutationBody = BodyType<AdminGenerateArticleBody> | undefined;
export type AdminGenerateArticleMutationError = ErrorType<void>;
/**
* @summary Admin — trigger daily AI article generation (admin-auth protected)
*/
export declare const useAdminGenerateArticle: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof adminGenerateArticle>>, TError, {
        data?: BodyType<AdminGenerateArticleBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof adminGenerateArticle>>, TError, {
    data?: BodyType<AdminGenerateArticleBody>;
}, TContext>;
export declare const getGetConnectPartnerSlotsUrl: (id: string) => string;
/**
 * Returns bookable time slots derived from the partner's profileAvailability JSON. Only works for partners in the partner_applications table. For demo partners, returns an empty list (app falls back to hardcoded sessions).
 * @summary Get available time slots for a partner
 */
export declare const getConnectPartnerSlots: (id: string, options?: RequestInit) => Promise<ConnectSlotsResponse>;
export declare const getGetConnectPartnerSlotsQueryKey: (id: string) => readonly [`/api/connect/partners/${string}/slots`];
export declare const getGetConnectPartnerSlotsQueryOptions: <TData = Awaited<ReturnType<typeof getConnectPartnerSlots>>, TError = ErrorType<ErrorResponse>>(id: string, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getConnectPartnerSlots>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getConnectPartnerSlots>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetConnectPartnerSlotsQueryResult = NonNullable<Awaited<ReturnType<typeof getConnectPartnerSlots>>>;
export type GetConnectPartnerSlotsQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Get available time slots for a partner
 */
export declare function useGetConnectPartnerSlots<TData = Awaited<ReturnType<typeof getConnectPartnerSlots>>, TError = ErrorType<ErrorResponse>>(id: string, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getConnectPartnerSlots>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetConnectBookingsUrl: () => string;
/**
 * Returns all bookings for the authenticated user, sorted by session date descending.
 * @summary List the user's bookings
 */
export declare const getConnectBookings: (options?: RequestInit) => Promise<ConnectBookingsResponse>;
export declare const getGetConnectBookingsQueryKey: () => readonly ["/api/connect/bookings"];
export declare const getGetConnectBookingsQueryOptions: <TData = Awaited<ReturnType<typeof getConnectBookings>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getConnectBookings>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getConnectBookings>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetConnectBookingsQueryResult = NonNullable<Awaited<ReturnType<typeof getConnectBookings>>>;
export type GetConnectBookingsQueryError = ErrorType<ErrorResponse>;
/**
 * @summary List the user's bookings
 */
export declare function useGetConnectBookings<TData = Awaited<ReturnType<typeof getConnectBookings>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getConnectBookings>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateConnectBookingUrl: () => string;
/**
 * Creates a new booking for the authenticated user. Returns the booking with a server-generated confirmation code. For demo partners the booking is stored with the provided partner ID as-is.
 * @summary Create a booking
 */
export declare const createConnectBooking: (createConnectBookingInput: CreateConnectBookingInput, options?: RequestInit) => Promise<ConnectBooking>;
export declare const getCreateConnectBookingMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createConnectBooking>>, TError, {
        data: BodyType<CreateConnectBookingInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createConnectBooking>>, TError, {
    data: BodyType<CreateConnectBookingInput>;
}, TContext>;
export type CreateConnectBookingMutationResult = NonNullable<Awaited<ReturnType<typeof createConnectBooking>>>;
export type CreateConnectBookingMutationBody = BodyType<CreateConnectBookingInput>;
export type CreateConnectBookingMutationError = ErrorType<ErrorResponse>;
/**
* @summary Create a booking
*/
export declare const useCreateConnectBooking: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createConnectBooking>>, TError, {
        data: BodyType<CreateConnectBookingInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createConnectBooking>>, TError, {
    data: BodyType<CreateConnectBookingInput>;
}, TContext>;
export declare const getCancelConnectBookingUrl: (id: string) => string;
/**
 * Sets the booking status to "cancelled". Only the booking owner can cancel their own booking. Completed bookings cannot be cancelled.
 * @summary Cancel a booking
 */
export declare const cancelConnectBooking: (id: string, options?: RequestInit) => Promise<ConnectBooking>;
export declare const getCancelConnectBookingMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof cancelConnectBooking>>, TError, {
        id: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof cancelConnectBooking>>, TError, {
    id: string;
}, TContext>;
export type CancelConnectBookingMutationResult = NonNullable<Awaited<ReturnType<typeof cancelConnectBooking>>>;
export type CancelConnectBookingMutationError = ErrorType<ErrorResponse>;
/**
* @summary Cancel a booking
*/
export declare const useCancelConnectBooking: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof cancelConnectBooking>>, TError, {
        id: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof cancelConnectBooking>>, TError, {
    id: string;
}, TContext>;
export declare const getGetPartnerBookingsUrl: () => string;
/**
 * Returns bookings for the authenticated partner's location, sorted by session date. Requires an approved partner application.
 * @summary List incoming bookings for the authenticated partner
 */
export declare const getPartnerBookings: (options?: RequestInit) => Promise<PartnerBookingsResponse>;
export declare const getGetPartnerBookingsQueryKey: () => readonly ["/api/partner/bookings"];
export declare const getGetPartnerBookingsQueryOptions: <TData = Awaited<ReturnType<typeof getPartnerBookings>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPartnerBookings>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getPartnerBookings>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetPartnerBookingsQueryResult = NonNullable<Awaited<ReturnType<typeof getPartnerBookings>>>;
export type GetPartnerBookingsQueryError = ErrorType<ErrorResponse>;
/**
 * @summary List incoming bookings for the authenticated partner
 */
export declare function useGetPartnerBookings<TData = Awaited<ReturnType<typeof getPartnerBookings>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPartnerBookings>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpdatePartnerBookingStatusUrl: (id: string) => string;
/**
 * Updates the status of a booking that belongs to the authenticated partner. Allowed transitions: pending → confirmed, pending → cancelled.
 * @summary Confirm or reject a booking
 */
export declare const updatePartnerBookingStatus: (id: string, partnerBookingStatusInput: PartnerBookingStatusInput, options?: RequestInit) => Promise<ConnectBooking>;
export declare const getUpdatePartnerBookingStatusMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updatePartnerBookingStatus>>, TError, {
        id: string;
        data: BodyType<PartnerBookingStatusInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updatePartnerBookingStatus>>, TError, {
    id: string;
    data: BodyType<PartnerBookingStatusInput>;
}, TContext>;
export type UpdatePartnerBookingStatusMutationResult = NonNullable<Awaited<ReturnType<typeof updatePartnerBookingStatus>>>;
export type UpdatePartnerBookingStatusMutationBody = BodyType<PartnerBookingStatusInput>;
export type UpdatePartnerBookingStatusMutationError = ErrorType<ErrorResponse>;
/**
* @summary Confirm or reject a booking
*/
export declare const useUpdatePartnerBookingStatus: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updatePartnerBookingStatus>>, TError, {
        id: string;
        data: BodyType<PartnerBookingStatusInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updatePartnerBookingStatus>>, TError, {
    id: string;
    data: BodyType<PartnerBookingStatusInput>;
}, TContext>;
export declare const getGetCommunityFeedUrl: (params?: GetCommunityFeedParams) => string;
/**
 * Returns community posts for one of the Connect feed scopes (friends, for-you, creators, challenges), ranked deterministically (relationship, health relevance, quality, freshness, safety) within each scope. Hidden posts are excluded.
 * @summary Paginated, ranked Connect feed
 */
export declare const getCommunityFeed: (params?: GetCommunityFeedParams, options?: RequestInit) => Promise<CommunityFeedResponse>;
export declare const getGetCommunityFeedQueryKey: (params?: GetCommunityFeedParams) => readonly ["/api/community/feed", ...GetCommunityFeedParams[]];
export declare const getGetCommunityFeedQueryOptions: <TData = Awaited<ReturnType<typeof getCommunityFeed>>, TError = ErrorType<void>>(params?: GetCommunityFeedParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getCommunityFeed>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getCommunityFeed>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetCommunityFeedQueryResult = NonNullable<Awaited<ReturnType<typeof getCommunityFeed>>>;
export type GetCommunityFeedQueryError = ErrorType<void>;
/**
 * @summary Paginated, ranked Connect feed
 */
export declare function useGetCommunityFeed<TData = Awaited<ReturnType<typeof getCommunityFeed>>, TError = ErrorType<void>>(params?: GetCommunityFeedParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getCommunityFeed>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateCommunityPostUrl: () => string;
/**
 * @summary Create a community post
 */
export declare const createCommunityPost: (createCommunityPostInput: CreateCommunityPostInput, options?: RequestInit) => Promise<CommunityPostItem>;
export declare const getCreateCommunityPostMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createCommunityPost>>, TError, {
        data: BodyType<CreateCommunityPostInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createCommunityPost>>, TError, {
    data: BodyType<CreateCommunityPostInput>;
}, TContext>;
export type CreateCommunityPostMutationResult = NonNullable<Awaited<ReturnType<typeof createCommunityPost>>>;
export type CreateCommunityPostMutationBody = BodyType<CreateCommunityPostInput>;
export type CreateCommunityPostMutationError = ErrorType<void>;
/**
* @summary Create a community post
*/
export declare const useCreateCommunityPost: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createCommunityPost>>, TError, {
        data: BodyType<CreateCommunityPostInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createCommunityPost>>, TError, {
    data: BodyType<CreateCommunityPostInput>;
}, TContext>;
export declare const getDeleteCommunityPostUrl: (id: string) => string;
/**
 * @summary Delete own community post
 */
export declare const deleteCommunityPost: (id: string, options?: RequestInit) => Promise<void>;
export declare const getDeleteCommunityPostMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteCommunityPost>>, TError, {
        id: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteCommunityPost>>, TError, {
    id: string;
}, TContext>;
export type DeleteCommunityPostMutationResult = NonNullable<Awaited<ReturnType<typeof deleteCommunityPost>>>;
export type DeleteCommunityPostMutationError = ErrorType<void>;
/**
* @summary Delete own community post
*/
export declare const useDeleteCommunityPost: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteCommunityPost>>, TError, {
        id: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteCommunityPost>>, TError, {
    id: string;
}, TContext>;
export declare const getToggleCommunityReactionUrl: (id: string) => string;
/**
 * @summary Toggle a reaction on a post (like/unlike)
 */
export declare const toggleCommunityReaction: (id: string, toggleCommunityReactionBody: ToggleCommunityReactionBody, options?: RequestInit) => Promise<ToggleCommunityReaction200>;
export declare const getToggleCommunityReactionMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof toggleCommunityReaction>>, TError, {
        id: string;
        data: BodyType<ToggleCommunityReactionBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof toggleCommunityReaction>>, TError, {
    id: string;
    data: BodyType<ToggleCommunityReactionBody>;
}, TContext>;
export type ToggleCommunityReactionMutationResult = NonNullable<Awaited<ReturnType<typeof toggleCommunityReaction>>>;
export type ToggleCommunityReactionMutationBody = BodyType<ToggleCommunityReactionBody>;
export type ToggleCommunityReactionMutationError = ErrorType<void>;
/**
* @summary Toggle a reaction on a post (like/unlike)
*/
export declare const useToggleCommunityReaction: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof toggleCommunityReaction>>, TError, {
        id: string;
        data: BodyType<ToggleCommunityReactionBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof toggleCommunityReaction>>, TError, {
    id: string;
    data: BodyType<ToggleCommunityReactionBody>;
}, TContext>;
export declare const getAddCommunityCommentUrl: (id: string) => string;
/**
 * @summary Add a comment to a post
 */
export declare const addCommunityComment: (id: string, addCommunityCommentBody: AddCommunityCommentBody, options?: RequestInit) => Promise<CommunityCommentItem>;
export declare const getAddCommunityCommentMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof addCommunityComment>>, TError, {
        id: string;
        data: BodyType<AddCommunityCommentBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof addCommunityComment>>, TError, {
    id: string;
    data: BodyType<AddCommunityCommentBody>;
}, TContext>;
export type AddCommunityCommentMutationResult = NonNullable<Awaited<ReturnType<typeof addCommunityComment>>>;
export type AddCommunityCommentMutationBody = BodyType<AddCommunityCommentBody>;
export type AddCommunityCommentMutationError = ErrorType<void>;
/**
* @summary Add a comment to a post
*/
export declare const useAddCommunityComment: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof addCommunityComment>>, TError, {
        id: string;
        data: BodyType<AddCommunityCommentBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof addCommunityComment>>, TError, {
    id: string;
    data: BodyType<AddCommunityCommentBody>;
}, TContext>;
export declare const getFollowUserUrl: (userId: string) => string;
/**
 * @summary Follow a user
 */
export declare const followUser: (userId: string, options?: RequestInit) => Promise<void>;
export declare const getFollowUserMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof followUser>>, TError, {
        userId: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof followUser>>, TError, {
    userId: string;
}, TContext>;
export type FollowUserMutationResult = NonNullable<Awaited<ReturnType<typeof followUser>>>;
export type FollowUserMutationError = ErrorType<void>;
/**
* @summary Follow a user
*/
export declare const useFollowUser: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof followUser>>, TError, {
        userId: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof followUser>>, TError, {
    userId: string;
}, TContext>;
export declare const getUnfollowUserUrl: (userId: string) => string;
/**
 * @summary Unfollow a user
 */
export declare const unfollowUser: (userId: string, options?: RequestInit) => Promise<void>;
export declare const getUnfollowUserMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof unfollowUser>>, TError, {
        userId: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof unfollowUser>>, TError, {
    userId: string;
}, TContext>;
export type UnfollowUserMutationResult = NonNullable<Awaited<ReturnType<typeof unfollowUser>>>;
export type UnfollowUserMutationError = ErrorType<unknown>;
/**
* @summary Unfollow a user
*/
export declare const useUnfollowUser: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof unfollowUser>>, TError, {
        userId: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof unfollowUser>>, TError, {
    userId: string;
}, TContext>;
export declare const getReportCommunityPostUrl: (id: string) => string;
/**
 * @summary Report a post (hides it server-side for all users after threshold)
 */
export declare const reportCommunityPost: (id: string, reportCommunityPostBody: ReportCommunityPostBody, options?: RequestInit) => Promise<void>;
export declare const getReportCommunityPostMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof reportCommunityPost>>, TError, {
        id: string;
        data: BodyType<ReportCommunityPostBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof reportCommunityPost>>, TError, {
    id: string;
    data: BodyType<ReportCommunityPostBody>;
}, TContext>;
export type ReportCommunityPostMutationResult = NonNullable<Awaited<ReturnType<typeof reportCommunityPost>>>;
export type ReportCommunityPostMutationBody = BodyType<ReportCommunityPostBody>;
export type ReportCommunityPostMutationError = ErrorType<void>;
/**
* @summary Report a post (hides it server-side for all users after threshold)
*/
export declare const useReportCommunityPost: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof reportCommunityPost>>, TError, {
        id: string;
        data: BodyType<ReportCommunityPostBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof reportCommunityPost>>, TError, {
    id: string;
    data: BodyType<ReportCommunityPostBody>;
}, TContext>;
export declare const getSearchConnectUsersUrl: (params: SearchConnectUsersParams) => string;
/**
 * @summary Search users by username (Connect friend search)
 */
export declare const searchConnectUsers: (params: SearchConnectUsersParams, options?: RequestInit) => Promise<SearchConnectUsers200>;
export declare const getSearchConnectUsersQueryKey: (params?: SearchConnectUsersParams) => readonly ["/api/community/users/search", ...SearchConnectUsersParams[]];
export declare const getSearchConnectUsersQueryOptions: <TData = Awaited<ReturnType<typeof searchConnectUsers>>, TError = ErrorType<void>>(params: SearchConnectUsersParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof searchConnectUsers>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof searchConnectUsers>>, TError, TData> & {
    queryKey: QueryKey;
};
export type SearchConnectUsersQueryResult = NonNullable<Awaited<ReturnType<typeof searchConnectUsers>>>;
export type SearchConnectUsersQueryError = ErrorType<void>;
/**
 * @summary Search users by username (Connect friend search)
 */
export declare function useSearchConnectUsers<TData = Awaited<ReturnType<typeof searchConnectUsers>>, TError = ErrorType<void>>(params: SearchConnectUsersParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof searchConnectUsers>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListConnectFriendsUrl: () => string;
/**
 * @summary List accepted friends of the current user
 */
export declare const listConnectFriends: (options?: RequestInit) => Promise<ListConnectFriends200>;
export declare const getListConnectFriendsQueryKey: () => readonly ["/api/community/friends"];
export declare const getListConnectFriendsQueryOptions: <TData = Awaited<ReturnType<typeof listConnectFriends>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listConnectFriends>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listConnectFriends>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListConnectFriendsQueryResult = NonNullable<Awaited<ReturnType<typeof listConnectFriends>>>;
export type ListConnectFriendsQueryError = ErrorType<void>;
/**
 * @summary List accepted friends of the current user
 */
export declare function useListConnectFriends<TData = Awaited<ReturnType<typeof listConnectFriends>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listConnectFriends>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListConnectFriendRequestsUrl: () => string;
/**
 * @summary List pending incoming and outgoing friend requests
 */
export declare const listConnectFriendRequests: (options?: RequestInit) => Promise<ConnectFriendRequestsResponse>;
export declare const getListConnectFriendRequestsQueryKey: () => readonly ["/api/community/friends/requests"];
export declare const getListConnectFriendRequestsQueryOptions: <TData = Awaited<ReturnType<typeof listConnectFriendRequests>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listConnectFriendRequests>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listConnectFriendRequests>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListConnectFriendRequestsQueryResult = NonNullable<Awaited<ReturnType<typeof listConnectFriendRequests>>>;
export type ListConnectFriendRequestsQueryError = ErrorType<void>;
/**
 * @summary List pending incoming and outgoing friend requests
 */
export declare function useListConnectFriendRequests<TData = Awaited<ReturnType<typeof listConnectFriendRequests>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listConnectFriendRequests>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getSendConnectFriendRequestUrl: (userId: string) => string;
/**
 * @summary Send (or re-send) a friend request
 */
export declare const sendConnectFriendRequest: (userId: string, options?: RequestInit) => Promise<ConnectFriendship>;
export declare const getSendConnectFriendRequestMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof sendConnectFriendRequest>>, TError, {
        userId: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof sendConnectFriendRequest>>, TError, {
    userId: string;
}, TContext>;
export type SendConnectFriendRequestMutationResult = NonNullable<Awaited<ReturnType<typeof sendConnectFriendRequest>>>;
export type SendConnectFriendRequestMutationError = ErrorType<ErrorResponse>;
/**
* @summary Send (or re-send) a friend request
*/
export declare const useSendConnectFriendRequest: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof sendConnectFriendRequest>>, TError, {
        userId: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof sendConnectFriendRequest>>, TError, {
    userId: string;
}, TContext>;
export declare const getRemoveConnectFriendshipUrl: (userId: string) => string;
/**
 * @summary Remove a friend, or cancel/decline a pending request
 */
export declare const removeConnectFriendship: (userId: string, options?: RequestInit) => Promise<void>;
export declare const getRemoveConnectFriendshipMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof removeConnectFriendship>>, TError, {
        userId: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof removeConnectFriendship>>, TError, {
    userId: string;
}, TContext>;
export type RemoveConnectFriendshipMutationResult = NonNullable<Awaited<ReturnType<typeof removeConnectFriendship>>>;
export type RemoveConnectFriendshipMutationError = ErrorType<unknown>;
/**
* @summary Remove a friend, or cancel/decline a pending request
*/
export declare const useRemoveConnectFriendship: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof removeConnectFriendship>>, TError, {
        userId: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof removeConnectFriendship>>, TError, {
    userId: string;
}, TContext>;
export declare const getAcceptConnectFriendRequestUrl: (userId: string) => string;
/**
 * @summary Accept an incoming friend request
 */
export declare const acceptConnectFriendRequest: (userId: string, options?: RequestInit) => Promise<ConnectFriendship>;
export declare const getAcceptConnectFriendRequestMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof acceptConnectFriendRequest>>, TError, {
        userId: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof acceptConnectFriendRequest>>, TError, {
    userId: string;
}, TContext>;
export type AcceptConnectFriendRequestMutationResult = NonNullable<Awaited<ReturnType<typeof acceptConnectFriendRequest>>>;
export type AcceptConnectFriendRequestMutationError = ErrorType<void>;
/**
* @summary Accept an incoming friend request
*/
export declare const useAcceptConnectFriendRequest: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof acceptConnectFriendRequest>>, TError, {
        userId: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof acceptConnectFriendRequest>>, TError, {
    userId: string;
}, TContext>;
export declare const getBlockConnectUserUrl: (userId: string) => string;
/**
 * @summary Block a user (removes any friendship both ways)
 */
export declare const blockConnectUser: (userId: string, options?: RequestInit) => Promise<void>;
export declare const getBlockConnectUserMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof blockConnectUser>>, TError, {
        userId: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof blockConnectUser>>, TError, {
    userId: string;
}, TContext>;
export type BlockConnectUserMutationResult = NonNullable<Awaited<ReturnType<typeof blockConnectUser>>>;
export type BlockConnectUserMutationError = ErrorType<unknown>;
/**
* @summary Block a user (removes any friendship both ways)
*/
export declare const useBlockConnectUser: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof blockConnectUser>>, TError, {
        userId: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof blockConnectUser>>, TError, {
    userId: string;
}, TContext>;
export declare const getUnblockConnectUserUrl: (userId: string) => string;
/**
 * @summary Unblock a user
 */
export declare const unblockConnectUser: (userId: string, options?: RequestInit) => Promise<void>;
export declare const getUnblockConnectUserMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof unblockConnectUser>>, TError, {
        userId: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof unblockConnectUser>>, TError, {
    userId: string;
}, TContext>;
export type UnblockConnectUserMutationResult = NonNullable<Awaited<ReturnType<typeof unblockConnectUser>>>;
export type UnblockConnectUserMutationError = ErrorType<unknown>;
/**
* @summary Unblock a user
*/
export declare const useUnblockConnectUser: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof unblockConnectUser>>, TError, {
        userId: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof unblockConnectUser>>, TError, {
    userId: string;
}, TContext>;
export declare const getSaveConnectPostUrl: (id: string) => string;
/**
 * @summary Save (bookmark) a post
 */
export declare const saveConnectPost: (id: string, options?: RequestInit) => Promise<void>;
export declare const getSaveConnectPostMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof saveConnectPost>>, TError, {
        id: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof saveConnectPost>>, TError, {
    id: string;
}, TContext>;
export type SaveConnectPostMutationResult = NonNullable<Awaited<ReturnType<typeof saveConnectPost>>>;
export type SaveConnectPostMutationError = ErrorType<void>;
/**
* @summary Save (bookmark) a post
*/
export declare const useSaveConnectPost: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof saveConnectPost>>, TError, {
        id: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof saveConnectPost>>, TError, {
    id: string;
}, TContext>;
export declare const getUnsaveConnectPostUrl: (id: string) => string;
/**
 * @summary Un-save a post
 */
export declare const unsaveConnectPost: (id: string, options?: RequestInit) => Promise<void>;
export declare const getUnsaveConnectPostMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof unsaveConnectPost>>, TError, {
        id: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof unsaveConnectPost>>, TError, {
    id: string;
}, TContext>;
export type UnsaveConnectPostMutationResult = NonNullable<Awaited<ReturnType<typeof unsaveConnectPost>>>;
export type UnsaveConnectPostMutationError = ErrorType<unknown>;
/**
* @summary Un-save a post
*/
export declare const useUnsaveConnectPost: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof unsaveConnectPost>>, TError, {
        id: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof unsaveConnectPost>>, TError, {
    id: string;
}, TContext>;
export declare const getListSavedConnectPostsUrl: () => string;
/**
 * @summary List the current user's saved posts
 */
export declare const listSavedConnectPosts: (options?: RequestInit) => Promise<ListSavedConnectPosts200>;
export declare const getListSavedConnectPostsQueryKey: () => readonly ["/api/community/saved"];
export declare const getListSavedConnectPostsQueryOptions: <TData = Awaited<ReturnType<typeof listSavedConnectPosts>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listSavedConnectPosts>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listSavedConnectPosts>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListSavedConnectPostsQueryResult = NonNullable<Awaited<ReturnType<typeof listSavedConnectPosts>>>;
export type ListSavedConnectPostsQueryError = ErrorType<void>;
/**
 * @summary List the current user's saved posts
 */
export declare function useListSavedConnectPosts<TData = Awaited<ReturnType<typeof listSavedConnectPosts>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listSavedConnectPosts>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListConnectChallengesUrl: () => string;
/**
 * @summary List active/upcoming Connect challenges
 */
export declare const listConnectChallenges: (options?: RequestInit) => Promise<ListConnectChallenges200>;
export declare const getListConnectChallengesQueryKey: () => readonly ["/api/community/challenges"];
export declare const getListConnectChallengesQueryOptions: <TData = Awaited<ReturnType<typeof listConnectChallenges>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listConnectChallenges>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listConnectChallenges>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListConnectChallengesQueryResult = NonNullable<Awaited<ReturnType<typeof listConnectChallenges>>>;
export type ListConnectChallengesQueryError = ErrorType<void>;
/**
 * @summary List active/upcoming Connect challenges
 */
export declare function useListConnectChallenges<TData = Awaited<ReturnType<typeof listConnectChallenges>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listConnectChallenges>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getJoinConnectChallengeUrl: (id: string) => string;
/**
 * @summary Join a challenge
 */
export declare const joinConnectChallenge: (id: string, options?: RequestInit) => Promise<void>;
export declare const getJoinConnectChallengeMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof joinConnectChallenge>>, TError, {
        id: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof joinConnectChallenge>>, TError, {
    id: string;
}, TContext>;
export type JoinConnectChallengeMutationResult = NonNullable<Awaited<ReturnType<typeof joinConnectChallenge>>>;
export type JoinConnectChallengeMutationError = ErrorType<void>;
/**
* @summary Join a challenge
*/
export declare const useJoinConnectChallenge: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof joinConnectChallenge>>, TError, {
        id: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof joinConnectChallenge>>, TError, {
    id: string;
}, TContext>;
export declare const getListConnectStoriesUrl: () => string;
/**
 * @summary List active (non-expired) stories from friends and the current user
 */
export declare const listConnectStories: (options?: RequestInit) => Promise<ListConnectStories200>;
export declare const getListConnectStoriesQueryKey: () => readonly ["/api/community/stories"];
export declare const getListConnectStoriesQueryOptions: <TData = Awaited<ReturnType<typeof listConnectStories>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listConnectStories>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listConnectStories>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListConnectStoriesQueryResult = NonNullable<Awaited<ReturnType<typeof listConnectStories>>>;
export type ListConnectStoriesQueryError = ErrorType<void>;
/**
 * @summary List active (non-expired) stories from friends and the current user
 */
export declare function useListConnectStories<TData = Awaited<ReturnType<typeof listConnectStories>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listConnectStories>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateConnectStoryUrl: () => string;
/**
 * @summary Create a story (auto-expires after 24h)
 */
export declare const createConnectStory: (createConnectStoryInput: CreateConnectStoryInput, options?: RequestInit) => Promise<ConnectStoryItem>;
export declare const getCreateConnectStoryMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createConnectStory>>, TError, {
        data: BodyType<CreateConnectStoryInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createConnectStory>>, TError, {
    data: BodyType<CreateConnectStoryInput>;
}, TContext>;
export type CreateConnectStoryMutationResult = NonNullable<Awaited<ReturnType<typeof createConnectStory>>>;
export type CreateConnectStoryMutationBody = BodyType<CreateConnectStoryInput>;
export type CreateConnectStoryMutationError = ErrorType<void>;
/**
* @summary Create a story (auto-expires after 24h)
*/
export declare const useCreateConnectStory: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createConnectStory>>, TError, {
        data: BodyType<CreateConnectStoryInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createConnectStory>>, TError, {
    data: BodyType<CreateConnectStoryInput>;
}, TContext>;
export declare const getListConnectNotificationsUrl: () => string;
/**
 * @summary List the current user's Connect notifications
 */
export declare const listConnectNotifications: (options?: RequestInit) => Promise<ListConnectNotifications200>;
export declare const getListConnectNotificationsQueryKey: () => readonly ["/api/community/notifications"];
export declare const getListConnectNotificationsQueryOptions: <TData = Awaited<ReturnType<typeof listConnectNotifications>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listConnectNotifications>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listConnectNotifications>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListConnectNotificationsQueryResult = NonNullable<Awaited<ReturnType<typeof listConnectNotifications>>>;
export type ListConnectNotificationsQueryError = ErrorType<void>;
/**
 * @summary List the current user's Connect notifications
 */
export declare function useListConnectNotifications<TData = Awaited<ReturnType<typeof listConnectNotifications>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listConnectNotifications>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getMarkConnectNotificationReadUrl: (id: string) => string;
/**
 * @summary Mark a notification as read
 */
export declare const markConnectNotificationRead: (id: string, options?: RequestInit) => Promise<void>;
export declare const getMarkConnectNotificationReadMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof markConnectNotificationRead>>, TError, {
        id: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof markConnectNotificationRead>>, TError, {
    id: string;
}, TContext>;
export type MarkConnectNotificationReadMutationResult = NonNullable<Awaited<ReturnType<typeof markConnectNotificationRead>>>;
export type MarkConnectNotificationReadMutationError = ErrorType<void>;
/**
* @summary Mark a notification as read
*/
export declare const useMarkConnectNotificationRead: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof markConnectNotificationRead>>, TError, {
        id: string;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof markConnectNotificationRead>>, TError, {
    id: string;
}, TContext>;
export declare const getSubmitConnectVerificationApplicationUrl: () => string;
/**
 * Does NOT grant verification directly — an admin must review and approve it before `users.isVerified` is ever set. See /admin/connect/verification-applications.
 * @summary Submit (or resubmit) a Connect verification application
 */
export declare const submitConnectVerificationApplication: (submitConnectVerificationApplicationInput: SubmitConnectVerificationApplicationInput, options?: RequestInit) => Promise<ConnectVerificationApplicationItem>;
export declare const getSubmitConnectVerificationApplicationMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof submitConnectVerificationApplication>>, TError, {
        data: BodyType<SubmitConnectVerificationApplicationInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof submitConnectVerificationApplication>>, TError, {
    data: BodyType<SubmitConnectVerificationApplicationInput>;
}, TContext>;
export type SubmitConnectVerificationApplicationMutationResult = NonNullable<Awaited<ReturnType<typeof submitConnectVerificationApplication>>>;
export type SubmitConnectVerificationApplicationMutationBody = BodyType<SubmitConnectVerificationApplicationInput>;
export type SubmitConnectVerificationApplicationMutationError = ErrorType<void>;
/**
* @summary Submit (or resubmit) a Connect verification application
*/
export declare const useSubmitConnectVerificationApplication: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof submitConnectVerificationApplication>>, TError, {
        data: BodyType<SubmitConnectVerificationApplicationInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof submitConnectVerificationApplication>>, TError, {
    data: BodyType<SubmitConnectVerificationApplicationInput>;
}, TContext>;
export declare const getGetConnectVerificationStatusUrl: () => string;
/**
 * @summary Get the current user's latest verification application status
 */
export declare const getConnectVerificationStatus: (options?: RequestInit) => Promise<GetConnectVerificationStatus200>;
export declare const getGetConnectVerificationStatusQueryKey: () => readonly ["/api/community/verification/status"];
export declare const getGetConnectVerificationStatusQueryOptions: <TData = Awaited<ReturnType<typeof getConnectVerificationStatus>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getConnectVerificationStatus>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getConnectVerificationStatus>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetConnectVerificationStatusQueryResult = NonNullable<Awaited<ReturnType<typeof getConnectVerificationStatus>>>;
export type GetConnectVerificationStatusQueryError = ErrorType<void>;
/**
 * @summary Get the current user's latest verification application status
 */
export declare function useGetConnectVerificationStatus<TData = Awaited<ReturnType<typeof getConnectVerificationStatus>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getConnectVerificationStatus>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getSetConnectPublicPostingUrl: () => string;
/**
 * Only takes effect while `users.isVerified` is true; the flag is stored regardless but is never sufficient on its own to unlock public/followers visibility (see hard rule on CreateCommunityPostInput.visibility).
 * @summary Toggle whether verified public/followers posting is enabled
 */
export declare const setConnectPublicPosting: (setConnectPublicPostingBody: SetConnectPublicPostingBody, options?: RequestInit) => Promise<SetConnectPublicPosting200>;
export declare const getSetConnectPublicPostingMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof setConnectPublicPosting>>, TError, {
        data: BodyType<SetConnectPublicPostingBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof setConnectPublicPosting>>, TError, {
    data: BodyType<SetConnectPublicPostingBody>;
}, TContext>;
export type SetConnectPublicPostingMutationResult = NonNullable<Awaited<ReturnType<typeof setConnectPublicPosting>>>;
export type SetConnectPublicPostingMutationBody = BodyType<SetConnectPublicPostingBody>;
export type SetConnectPublicPostingMutationError = ErrorType<void>;
/**
* @summary Toggle whether verified public/followers posting is enabled
*/
export declare const useSetConnectPublicPosting: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof setConnectPublicPosting>>, TError, {
        data: BodyType<SetConnectPublicPostingBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof setConnectPublicPosting>>, TError, {
    data: BodyType<SetConnectPublicPostingBody>;
}, TContext>;
export declare const getListConnectVerificationApplicationsUrl: (params?: ListConnectVerificationApplicationsParams) => string;
/**
 * @summary List Connect verification applications (admin only)
 */
export declare const listConnectVerificationApplications: (params?: ListConnectVerificationApplicationsParams, options?: RequestInit) => Promise<ConnectVerificationApplicationItem[]>;
export declare const getListConnectVerificationApplicationsQueryKey: (params?: ListConnectVerificationApplicationsParams) => readonly ["/api/admin/connect/verification-applications", ...ListConnectVerificationApplicationsParams[]];
export declare const getListConnectVerificationApplicationsQueryOptions: <TData = Awaited<ReturnType<typeof listConnectVerificationApplications>>, TError = ErrorType<ErrorResponse>>(params?: ListConnectVerificationApplicationsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listConnectVerificationApplications>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listConnectVerificationApplications>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListConnectVerificationApplicationsQueryResult = NonNullable<Awaited<ReturnType<typeof listConnectVerificationApplications>>>;
export type ListConnectVerificationApplicationsQueryError = ErrorType<ErrorResponse>;
/**
 * @summary List Connect verification applications (admin only)
 */
export declare function useListConnectVerificationApplications<TData = Awaited<ReturnType<typeof listConnectVerificationApplications>>, TError = ErrorType<ErrorResponse>>(params?: ListConnectVerificationApplicationsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listConnectVerificationApplications>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getSetConnectUserVerificationUrl: (userId: string) => string;
/**
 * @summary Directly grant or revoke a user's Connect verification (admin only)
 */
export declare const setConnectUserVerification: (userId: string, setConnectUserVerificationBody: SetConnectUserVerificationBody, options?: RequestInit) => Promise<SetConnectUserVerification200>;
export declare const getSetConnectUserVerificationMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof setConnectUserVerification>>, TError, {
        userId: string;
        data: BodyType<SetConnectUserVerificationBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof setConnectUserVerification>>, TError, {
    userId: string;
    data: BodyType<SetConnectUserVerificationBody>;
}, TContext>;
export type SetConnectUserVerificationMutationResult = NonNullable<Awaited<ReturnType<typeof setConnectUserVerification>>>;
export type SetConnectUserVerificationMutationBody = BodyType<SetConnectUserVerificationBody>;
export type SetConnectUserVerificationMutationError = ErrorType<ErrorResponse>;
/**
* @summary Directly grant or revoke a user's Connect verification (admin only)
*/
export declare const useSetConnectUserVerification: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof setConnectUserVerification>>, TError, {
        userId: string;
        data: BodyType<SetConnectUserVerificationBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof setConnectUserVerification>>, TError, {
    userId: string;
    data: BodyType<SetConnectUserVerificationBody>;
}, TContext>;
export declare const getSetConnectUserPublicPostingUrl: (userId: string) => string;
/**
 * @summary Admin toggle for a user's public-posting flag (admin only)
 */
export declare const setConnectUserPublicPosting: (userId: string, setConnectUserPublicPostingBody: SetConnectUserPublicPostingBody, options?: RequestInit) => Promise<SetConnectUserPublicPosting200>;
export declare const getSetConnectUserPublicPostingMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof setConnectUserPublicPosting>>, TError, {
        userId: string;
        data: BodyType<SetConnectUserPublicPostingBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof setConnectUserPublicPosting>>, TError, {
    userId: string;
    data: BodyType<SetConnectUserPublicPostingBody>;
}, TContext>;
export type SetConnectUserPublicPostingMutationResult = NonNullable<Awaited<ReturnType<typeof setConnectUserPublicPosting>>>;
export type SetConnectUserPublicPostingMutationBody = BodyType<SetConnectUserPublicPostingBody>;
export type SetConnectUserPublicPostingMutationError = ErrorType<ErrorResponse>;
/**
* @summary Admin toggle for a user's public-posting flag (admin only)
*/
export declare const useSetConnectUserPublicPosting: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof setConnectUserPublicPosting>>, TError, {
        userId: string;
        data: BodyType<SetConnectUserPublicPostingBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof setConnectUserPublicPosting>>, TError, {
    userId: string;
    data: BodyType<SetConnectUserPublicPostingBody>;
}, TContext>;
export declare const getListConnectReportsUrl: (params?: ListConnectReportsParams) => string;
/**
 * @summary List Connect content reports (admin only)
 */
export declare const listConnectReports: (params?: ListConnectReportsParams, options?: RequestInit) => Promise<ConnectReportItem[]>;
export declare const getListConnectReportsQueryKey: (params?: ListConnectReportsParams) => readonly ["/api/admin/connect/reports", ...ListConnectReportsParams[]];
export declare const getListConnectReportsQueryOptions: <TData = Awaited<ReturnType<typeof listConnectReports>>, TError = ErrorType<ErrorResponse>>(params?: ListConnectReportsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listConnectReports>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listConnectReports>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListConnectReportsQueryResult = NonNullable<Awaited<ReturnType<typeof listConnectReports>>>;
export type ListConnectReportsQueryError = ErrorType<ErrorResponse>;
/**
 * @summary List Connect content reports (admin only)
 */
export declare function useListConnectReports<TData = Awaited<ReturnType<typeof listConnectReports>>, TError = ErrorType<ErrorResponse>>(params?: ListConnectReportsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listConnectReports>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getResolveConnectReportUrl: (id: string) => string;
/**
 * The resolution action always applies to the reported post's AUTHOR — never to the reporter or to any userId in the request body.
 * @summary Resolve a Connect content report (admin only)
 */
export declare const resolveConnectReport: (id: string, resolveConnectReportBody: ResolveConnectReportBody, options?: RequestInit) => Promise<ConnectReportItem>;
export declare const getResolveConnectReportMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof resolveConnectReport>>, TError, {
        id: string;
        data: BodyType<ResolveConnectReportBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof resolveConnectReport>>, TError, {
    id: string;
    data: BodyType<ResolveConnectReportBody>;
}, TContext>;
export type ResolveConnectReportMutationResult = NonNullable<Awaited<ReturnType<typeof resolveConnectReport>>>;
export type ResolveConnectReportMutationBody = BodyType<ResolveConnectReportBody>;
export type ResolveConnectReportMutationError = ErrorType<ErrorResponse>;
/**
* @summary Resolve a Connect content report (admin only)
*/
export declare const useResolveConnectReport: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof resolveConnectReport>>, TError, {
        id: string;
        data: BodyType<ResolveConnectReportBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof resolveConnectReport>>, TError, {
    id: string;
    data: BodyType<ResolveConnectReportBody>;
}, TContext>;
export declare const getReviewConnectVerificationApplicationUrl: (id: string) => string;
/**
 * The only server code path allowed to set `users.isVerified = true`.
 * @summary Approve or reject a verification application (admin only)
 */
export declare const reviewConnectVerificationApplication: (id: string, reviewConnectVerificationApplicationInput: ReviewConnectVerificationApplicationInput, options?: RequestInit) => Promise<ConnectVerificationApplicationItem>;
export declare const getReviewConnectVerificationApplicationMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof reviewConnectVerificationApplication>>, TError, {
        id: string;
        data: BodyType<ReviewConnectVerificationApplicationInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof reviewConnectVerificationApplication>>, TError, {
    id: string;
    data: BodyType<ReviewConnectVerificationApplicationInput>;
}, TContext>;
export type ReviewConnectVerificationApplicationMutationResult = NonNullable<Awaited<ReturnType<typeof reviewConnectVerificationApplication>>>;
export type ReviewConnectVerificationApplicationMutationBody = BodyType<ReviewConnectVerificationApplicationInput>;
export type ReviewConnectVerificationApplicationMutationError = ErrorType<ErrorResponse>;
/**
* @summary Approve or reject a verification application (admin only)
*/
export declare const useReviewConnectVerificationApplication: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof reviewConnectVerificationApplication>>, TError, {
        id: string;
        data: BodyType<ReviewConnectVerificationApplicationInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof reviewConnectVerificationApplication>>, TError, {
    id: string;
    data: BodyType<ReviewConnectVerificationApplicationInput>;
}, TContext>;
export declare const getListShopProductsUrl: (params?: ListShopProductsParams) => string;
/**
 * Returns active products from the database, optionally filtered by pillar.
 * @summary List active shop products
 */
export declare const listShopProducts: (params?: ListShopProductsParams, options?: RequestInit) => Promise<ListShopProducts200>;
export declare const getListShopProductsQueryKey: (params?: ListShopProductsParams) => readonly ["/api/shop/products", ...ListShopProductsParams[]];
export declare const getListShopProductsQueryOptions: <TData = Awaited<ReturnType<typeof listShopProducts>>, TError = ErrorType<ErrorResponse>>(params?: ListShopProductsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listShopProducts>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listShopProducts>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListShopProductsQueryResult = NonNullable<Awaited<ReturnType<typeof listShopProducts>>>;
export type ListShopProductsQueryError = ErrorType<ErrorResponse>;
/**
 * @summary List active shop products
 */
export declare function useListShopProducts<TData = Awaited<ReturnType<typeof listShopProducts>>, TError = ErrorType<ErrorResponse>>(params?: ListShopProductsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listShopProducts>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateShopOrderUrl: () => string;
/**
 * Records a confirmed order in the database and returns the order ID and confirmation code.
 * @summary Create a shop order
 */
export declare const createShopOrder: (createShopOrderInput: CreateShopOrderInput, options?: RequestInit) => Promise<ShopOrderResponse>;
export declare const getCreateShopOrderMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createShopOrder>>, TError, {
        data: BodyType<CreateShopOrderInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createShopOrder>>, TError, {
    data: BodyType<CreateShopOrderInput>;
}, TContext>;
export type CreateShopOrderMutationResult = NonNullable<Awaited<ReturnType<typeof createShopOrder>>>;
export type CreateShopOrderMutationBody = BodyType<CreateShopOrderInput>;
export type CreateShopOrderMutationError = ErrorType<ErrorResponse>;
/**
* @summary Create a shop order
*/
export declare const useCreateShopOrder: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createShopOrder>>, TError, {
        data: BodyType<CreateShopOrderInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createShopOrder>>, TError, {
    data: BodyType<CreateShopOrderInput>;
}, TContext>;
export declare const getListAdminShopOrdersUrl: (params?: ListAdminShopOrdersParams) => string;
/**
 * @summary Admin — list all orders with optional filters
 */
export declare const listAdminShopOrders: (params?: ListAdminShopOrdersParams, options?: RequestInit) => Promise<ListAdminShopOrders200>;
export declare const getListAdminShopOrdersQueryKey: (params?: ListAdminShopOrdersParams) => readonly ["/api/admin/shop/orders", ...ListAdminShopOrdersParams[]];
export declare const getListAdminShopOrdersQueryOptions: <TData = Awaited<ReturnType<typeof listAdminShopOrders>>, TError = ErrorType<ErrorResponse>>(params?: ListAdminShopOrdersParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminShopOrders>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listAdminShopOrders>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListAdminShopOrdersQueryResult = NonNullable<Awaited<ReturnType<typeof listAdminShopOrders>>>;
export type ListAdminShopOrdersQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Admin — list all orders with optional filters
 */
export declare function useListAdminShopOrders<TData = Awaited<ReturnType<typeof listAdminShopOrders>>, TError = ErrorType<ErrorResponse>>(params?: ListAdminShopOrdersParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminShopOrders>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListAdminShopProductsUrl: (params?: ListAdminShopProductsParams) => string;
/**
 * @summary Admin — list all shop products (including inactive)
 */
export declare const listAdminShopProducts: (params?: ListAdminShopProductsParams, options?: RequestInit) => Promise<ListAdminShopProducts200>;
export declare const getListAdminShopProductsQueryKey: (params?: ListAdminShopProductsParams) => readonly ["/api/admin/shop/products", ...ListAdminShopProductsParams[]];
export declare const getListAdminShopProductsQueryOptions: <TData = Awaited<ReturnType<typeof listAdminShopProducts>>, TError = ErrorType<ErrorResponse>>(params?: ListAdminShopProductsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminShopProducts>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listAdminShopProducts>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListAdminShopProductsQueryResult = NonNullable<Awaited<ReturnType<typeof listAdminShopProducts>>>;
export type ListAdminShopProductsQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Admin — list all shop products (including inactive)
 */
export declare function useListAdminShopProducts<TData = Awaited<ReturnType<typeof listAdminShopProducts>>, TError = ErrorType<ErrorResponse>>(params?: ListAdminShopProductsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminShopProducts>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateAdminShopProductUrl: () => string;
/**
 * @summary Admin — create a new shop product
 */
export declare const createAdminShopProduct: (upsertShopProductInput: UpsertShopProductInput, options?: RequestInit) => Promise<ShopProductItem>;
export declare const getCreateAdminShopProductMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createAdminShopProduct>>, TError, {
        data: BodyType<UpsertShopProductInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createAdminShopProduct>>, TError, {
    data: BodyType<UpsertShopProductInput>;
}, TContext>;
export type CreateAdminShopProductMutationResult = NonNullable<Awaited<ReturnType<typeof createAdminShopProduct>>>;
export type CreateAdminShopProductMutationBody = BodyType<UpsertShopProductInput>;
export type CreateAdminShopProductMutationError = ErrorType<ErrorResponse>;
/**
* @summary Admin — create a new shop product
*/
export declare const useCreateAdminShopProduct: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createAdminShopProduct>>, TError, {
        data: BodyType<UpsertShopProductInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createAdminShopProduct>>, TError, {
    data: BodyType<UpsertShopProductInput>;
}, TContext>;
export declare const getUpdateAdminShopProductUrl: (id: string) => string;
/**
 * @summary Admin — update an existing shop product
 */
export declare const updateAdminShopProduct: (id: string, upsertShopProductInput: UpsertShopProductInput, options?: RequestInit) => Promise<ShopProductItem>;
export declare const getUpdateAdminShopProductMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAdminShopProduct>>, TError, {
        id: string;
        data: BodyType<UpsertShopProductInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateAdminShopProduct>>, TError, {
    id: string;
    data: BodyType<UpsertShopProductInput>;
}, TContext>;
export type UpdateAdminShopProductMutationResult = NonNullable<Awaited<ReturnType<typeof updateAdminShopProduct>>>;
export type UpdateAdminShopProductMutationBody = BodyType<UpsertShopProductInput>;
export type UpdateAdminShopProductMutationError = ErrorType<ErrorResponse>;
/**
* @summary Admin — update an existing shop product
*/
export declare const useUpdateAdminShopProduct: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAdminShopProduct>>, TError, {
        id: string;
        data: BodyType<UpsertShopProductInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateAdminShopProduct>>, TError, {
    id: string;
    data: BodyType<UpsertShopProductInput>;
}, TContext>;
export {};
//# sourceMappingURL=api.d.ts.map