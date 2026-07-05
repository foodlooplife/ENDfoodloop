export * from "./generated/api";
export type * from "./generated/types";
// Resolve TS2308 ambiguities: orval generates `{operationId}Body` Zod schema names
// that collide with same-named TypeScript interfaces in ./generated/types.
// Explicitly re-exporting from api (the value side) settles the ambiguity.
export { AdminGenerateArticleBody } from "./generated/api";
export { AdminUpdateArticleBody } from "./generated/api";
export { GenerateArticleTodayBody } from "./generated/api";
export { MarkArticleReadBody } from "./generated/api";
export { UpdateAdminArticleSettingsBody } from "./generated/api";
export { AddCommunityCommentBody } from "./generated/api";
export { ReportCommunityPostBody } from "./generated/api";
export { ToggleCommunityReactionBody } from "./generated/api";
export { SetConnectPublicPostingBody } from "./generated/api";
export { SetConnectUserVerificationBody } from "./generated/api";
export { SetConnectUserPublicPostingBody } from "./generated/api";
export { ResolveConnectReportBody } from "./generated/api";
