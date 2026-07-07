import {
  createClient,
  createConfig
} from "./chunk-Q5QGVPKF.js";

// revenuecat-sdk/client.gen.ts
var client = createClient(createConfig({ baseUrl: "https://api.revenuecat.com/v2" }));

// revenuecat-sdk/transformers.gen.ts
var overviewMetricSchemaResponseTransformer = (data) => {
  if (data.last_updated_at_iso8601) {
    data.last_updated_at_iso8601 = new Date(data.last_updated_at_iso8601);
  }
  return data;
};
var overviewMetricsSchemaResponseTransformer = (data) => {
  data.metrics = data.metrics.map((item) => overviewMetricSchemaResponseTransformer(item));
  return data;
};
var getOverviewMetricsResponseTransformer = async (data) => {
  data = overviewMetricsSchemaResponseTransformer(data);
  return data;
};

// revenuecat-sdk/sdk.gen.ts
var listPaywalls = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/paywalls",
  ...options
});
var createPaywall = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/paywalls",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var deletePaywall = (options) => (options.client ?? client).delete({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/paywalls/{paywall_id}",
  ...options
});
var getPaywall = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/paywalls/{paywall_id}",
  ...options
});
var listAppPublicApiKeys = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/apps/{app_id}/public_api_keys",
  ...options
});
var listProjects = (options) => (options?.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects",
  ...options
});
var createProject = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var listApps = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/apps",
  ...options
});
var createApp = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/apps",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var deleteApp = (options) => (options.client ?? client).delete({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/apps/{app_id}",
  ...options
});
var getApp = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/apps/{app_id}",
  ...options
});
var updateApp = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/apps/{app_id}",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var getAppStorekitConfig = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/apps/{app_id}/store_kit_config",
  ...options
});
var listAuditLogs = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/audit_logs",
  ...options
});
var listCollaborators = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/collaborators",
  ...options
});
var listCustomers = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/customers",
  ...options
});
var createCustomer = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/customers",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var deleteCustomer = (options) => (options.client ?? client).delete({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/customers/{customer_id}",
  ...options
});
var getCustomer = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/customers/{customer_id}",
  ...options
});
var transferCustomerData = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/customers/{customer_id}/actions/transfer",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var grantCustomerEntitlement = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/customers/{customer_id}/actions/grant_entitlement",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var revokeCustomerGrantedEntitlement = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/customers/{customer_id}/actions/revoke_granted_entitlement",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var assignCustomerOffering = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/customers/{customer_id}/actions/assign_offering",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var listWebhookIntegrations = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/integrations/webhooks",
  ...options
});
var createWebhookIntegration = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/integrations/webhooks",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var deleteWebhookIntegration = (options) => (options.client ?? client).delete({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/integrations/webhooks/{webhook_integration_id}",
  ...options
});
var getWebhookIntegration = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/integrations/webhooks/{webhook_integration_id}",
  ...options
});
var updateWebhookIntegration = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/integrations/webhooks/{webhook_integration_id}",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var deleteProduct = (options) => (options.client ?? client).delete({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/products/{product_id}",
  ...options
});
var getProduct = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/products/{product_id}",
  ...options
});
var updateProduct = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/products/{product_id}",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var archiveProduct = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/products/{product_id}/actions/archive",
  ...options
});
var unarchiveProduct = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/products/{product_id}/actions/unarchive",
  ...options
});
var createProductInStore = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/products/{product_id}/create_in_store",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var listProducts = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/products",
  ...options
});
var createProduct = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/products",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var listVirtualCurrencies = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/virtual_currencies",
  ...options
});
var createVirtualCurrency = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/virtual_currencies",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var deleteVirtualCurrency = (options) => (options.client ?? client).delete({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/virtual_currencies/{virtual_currency_code}",
  ...options
});
var getVirtualCurrency = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/virtual_currencies/{virtual_currency_code}",
  ...options
});
var updateVirtualCurrency = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/virtual_currencies/{virtual_currency_code}",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var archiveVirtualCurrency = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/virtual_currencies/{virtual_currency_code}/actions/archive",
  ...options
});
var unarchiveVirtualCurrency = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/virtual_currencies/{virtual_currency_code}/actions/unarchive",
  ...options
});
var deleteEntitlement = (options) => (options.client ?? client).delete({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/entitlements/{entitlement_id}",
  ...options
});
var getEntitlement = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/entitlements/{entitlement_id}",
  ...options
});
var updateEntitlement = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/entitlements/{entitlement_id}",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var listEntitlements = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/entitlements",
  ...options
});
var createEntitlement = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/entitlements",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var getProductsFromEntitlement = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/entitlements/{entitlement_id}/products",
  ...options
});
var archiveEntitlement = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/entitlements/{entitlement_id}/actions/archive",
  ...options
});
var unarchiveEntitlement = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/entitlements/{entitlement_id}/actions/unarchive",
  ...options
});
var attachProductsToEntitlement = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/entitlements/{entitlement_id}/actions/attach_products",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var detachProductsFromEntitlement = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/entitlements/{entitlement_id}/actions/detach_products",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var deleteOffering = (options) => (options.client ?? client).delete({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/offerings/{offering_id}",
  ...options
});
var getOffering = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/offerings/{offering_id}",
  ...options
});
var updateOffering = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/offerings/{offering_id}",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var archiveOffering = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/offerings/{offering_id}/actions/archive",
  ...options
});
var unarchiveOffering = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/offerings/{offering_id}/actions/unarchive",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var listOfferings = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/offerings",
  ...options
});
var createOffering = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/offerings",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var deletePackageFromOffering = (options) => (options.client ?? client).delete({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/packages/{package_id}",
  ...options
});
var getPackage = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/packages/{package_id}",
  ...options
});
var updatePackage = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/packages/{package_id}",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var listPackages = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/offerings/{offering_id}/packages",
  ...options
});
var createPackages = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/offerings/{offering_id}/packages",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var getProductsFromPackage = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/packages/{package_id}/products",
  ...options
});
var attachProductsToPackage = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/packages/{package_id}/actions/attach_products",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var detachProductsFromPackage = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/packages/{package_id}/actions/detach_products",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var getSubscription = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/subscriptions/{subscription_id}",
  ...options
});
var getPlayStoreOrAppStoreSubscriptionTransactions = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/subscriptions/{subscription_id}/transactions",
  ...options
});
var refundPlayStoreSubscriptionTransaction = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/subscriptions/{subscription_id}/transactions/{transaction_id}/actions/refund",
  ...options
});
var listSubscriptionEntitlements = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/subscriptions/{subscription_id}/entitlements",
  ...options
});
var cancelSubscription = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/subscriptions/{subscription_id}/actions/cancel",
  ...options
});
var refundSubscription = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/subscriptions/{subscription_id}/actions/refund",
  ...options
});
var getAuthorizedSubscriptionManagementUrl = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/subscriptions/{subscription_id}/authenticated_management_url",
  ...options
});
var listSubscriptions = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/customers/{customer_id}/subscriptions",
  ...options
});
var getPurchase = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/purchases/{purchase_id}",
  ...options
});
var listPurchaseEntitlements = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/purchases/{purchase_id}/entitlements",
  ...options
});
var refundPurchase = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/purchases/{purchase_id}/actions/refund",
  ...options
});
var listPurchases = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/customers/{customer_id}/purchases",
  ...options
});
var listCustomerActiveEntitlements = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/customers/{customer_id}/active_entitlements",
  ...options
});
var listCustomerAliases = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/customers/{customer_id}/aliases",
  ...options
});
var listVirtualCurrenciesBalances = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/customers/{customer_id}/virtual_currencies",
  ...options
});
var createVirtualCurrenciesTransaction = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/customers/{customer_id}/virtual_currencies/transactions",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var updateVirtualCurrenciesBalance = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/customers/{customer_id}/virtual_currencies/update_balance",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var listCustomerAttributes = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/customers/{customer_id}/attributes",
  ...options
});
var setCustomerAttributes = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/customers/{customer_id}/attributes",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var listCustomerInvoices = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/customers/{customer_id}/invoices",
  ...options
});
var getInvoice = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/customers/{customer_id}/invoices/{invoice_id}/file",
  ...options
});
var getOverviewMetrics = (options) => (options.client ?? client).get({
  responseTransformer: getOverviewMetricsResponseTransformer,
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/metrics/overview",
  ...options
});
var getChartData = (options) => (options.client ?? client).get({
  querySerializer: { parameters: { aggregate: { array: { explode: false } } } },
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/charts/{chart_name}",
  ...options
});
var getChartOptions = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/charts/{chart_name}/options",
  ...options
});
var searchSubscriptions = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/subscriptions",
  ...options
});
var searchPurchases = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/purchases",
  ...options
});
var getProductStoreState = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/products/{product_id}/store_state",
  ...options
});
var setProductStoreState = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/products/{product_id}/store_state",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var getProductStoreStateOperation = (options) => (options.client ?? client).get({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/products/{product_id}/store_state/{operation_id}",
  ...options
});
var uploadProductStoreStateScreenshot = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/products/{product_id}/store_state/screenshot_upload",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});
var equalizeSubscriptionPrices = (options) => (options.client ?? client).post({
  security: [{ scheme: "bearer", type: "http" }],
  url: "/projects/{project_id}/products/{product_id}/store_state/actions/equalize_subscription_prices",
  ...options,
  headers: {
    "Content-Type": "application/json",
    ...options.headers
  }
});

// revenuecat-sdk/types.gen.ts
var Country = {
  NULL: null,
  AF: "AF",
  AL: "AL",
  DZ: "DZ",
  AS: "AS",
  AD: "AD",
  AO: "AO",
  AI: "AI",
  AQ: "AQ",
  AG: "AG",
  AR: "AR",
  AM: "AM",
  AW: "AW",
  AU: "AU",
  AT: "AT",
  AZ: "AZ",
  BS: "BS",
  BH: "BH",
  BD: "BD",
  BB: "BB",
  BY: "BY",
  BE: "BE",
  BZ: "BZ",
  BJ: "BJ",
  BM: "BM",
  BT: "BT",
  BO: "BO",
  BQ: "BQ",
  BA: "BA",
  BW: "BW",
  BV: "BV",
  BR: "BR",
  IO: "IO",
  BN: "BN",
  BG: "BG",
  BF: "BF",
  BI: "BI",
  CV: "CV",
  KH: "KH",
  CM: "CM",
  CA: "CA",
  KY: "KY",
  CF: "CF",
  TD: "TD",
  CL: "CL",
  CN: "CN",
  CX: "CX",
  CC: "CC",
  CO: "CO",
  KM: "KM",
  CD: "CD",
  CG: "CG",
  CK: "CK",
  CR: "CR",
  HR: "HR",
  CU: "CU",
  CW: "CW",
  CY: "CY",
  CZ: "CZ",
  CI: "CI",
  DK: "DK",
  DJ: "DJ",
  DM: "DM",
  DO: "DO",
  EC: "EC",
  EG: "EG",
  SV: "SV",
  GQ: "GQ",
  ER: "ER",
  EE: "EE",
  SZ: "SZ",
  ET: "ET",
  FK: "FK",
  FO: "FO",
  FJ: "FJ",
  FI: "FI",
  FR: "FR",
  GF: "GF",
  PF: "PF",
  TF: "TF",
  GA: "GA",
  GM: "GM",
  GE: "GE",
  DE: "DE",
  GH: "GH",
  GI: "GI",
  GR: "GR",
  GL: "GL",
  GD: "GD",
  GP: "GP",
  GU: "GU",
  GT: "GT",
  GG: "GG",
  GN: "GN",
  GW: "GW",
  GY: "GY",
  HT: "HT",
  HM: "HM",
  VA: "VA",
  HN: "HN",
  HK: "HK",
  HU: "HU",
  IS: "IS",
  IN: "IN",
  ID: "ID",
  IR: "IR",
  IQ: "IQ",
  IE: "IE",
  IM: "IM",
  IL: "IL",
  IT: "IT",
  JM: "JM",
  JP: "JP",
  JE: "JE",
  JO: "JO",
  KZ: "KZ",
  KE: "KE",
  KI: "KI",
  KP: "KP",
  KR: "KR",
  KW: "KW",
  KG: "KG",
  LA: "LA",
  LV: "LV",
  LB: "LB",
  LS: "LS",
  LR: "LR",
  LY: "LY",
  LI: "LI",
  LT: "LT",
  LU: "LU",
  MO: "MO",
  MG: "MG",
  MW: "MW",
  MY: "MY",
  MV: "MV",
  ML: "ML",
  MT: "MT",
  MH: "MH",
  MQ: "MQ",
  MR: "MR",
  MU: "MU",
  YT: "YT",
  MX: "MX",
  FM: "FM",
  MD: "MD",
  MC: "MC",
  MN: "MN",
  ME: "ME",
  MS: "MS",
  MA: "MA",
  MZ: "MZ",
  MM: "MM",
  NA: "NA",
  NR: "NR",
  NP: "NP",
  NL: "NL",
  NC: "NC",
  NZ: "NZ",
  NI: "NI",
  NE: "NE",
  NG: "NG",
  NU: "NU",
  NF: "NF",
  MP: "MP",
  NO: "NO",
  OM: "OM",
  PK: "PK",
  PW: "PW",
  PS: "PS",
  PA: "PA",
  PG: "PG",
  PY: "PY",
  PE: "PE",
  PH: "PH",
  PN: "PN",
  PL: "PL",
  PT: "PT",
  PR: "PR",
  QA: "QA",
  MK: "MK",
  RO: "RO",
  RU: "RU",
  RW: "RW",
  RE: "RE",
  BL: "BL",
  SH: "SH",
  KN: "KN",
  LC: "LC",
  MF: "MF",
  PM: "PM",
  VC: "VC",
  WS: "WS",
  SM: "SM",
  ST: "ST",
  SA: "SA",
  SN: "SN",
  RS: "RS",
  SC: "SC",
  SL: "SL",
  SG: "SG",
  SX: "SX",
  SK: "SK",
  SI: "SI",
  SB: "SB",
  SO: "SO",
  ZA: "ZA",
  GS: "GS",
  SS: "SS",
  ES: "ES",
  LK: "LK",
  SD: "SD",
  SR: "SR",
  SJ: "SJ",
  SE: "SE",
  CH: "CH",
  SY: "SY",
  TW: "TW",
  TJ: "TJ",
  TZ: "TZ",
  TH: "TH",
  TL: "TL",
  TG: "TG",
  TK: "TK",
  TO: "TO",
  TT: "TT",
  TN: "TN",
  TR: "TR",
  TM: "TM",
  TC: "TC",
  TV: "TV",
  UG: "UG",
  UA: "UA",
  AE: "AE",
  GB: "GB",
  UM: "UM",
  US: "US",
  UY: "UY",
  UZ: "UZ",
  VU: "VU",
  VE: "VE",
  VN: "VN",
  VG: "VG",
  VI: "VI",
  WF: "WF",
  EH: "EH",
  YE: "YE",
  ZM: "ZM",
  ZW: "ZW",
  AX: "AX"
};
var Currency = {
  AED: "AED",
  AFN: "AFN",
  ALL: "ALL",
  AMD: "AMD",
  ANG: "ANG",
  AOA: "AOA",
  ARS: "ARS",
  AUD: "AUD",
  AWG: "AWG",
  AZN: "AZN",
  BAM: "BAM",
  BBD: "BBD",
  BDT: "BDT",
  BGN: "BGN",
  BHD: "BHD",
  BIF: "BIF",
  BMD: "BMD",
  BND: "BND",
  BOB: "BOB",
  BRL: "BRL",
  BSD: "BSD",
  BTC: "BTC",
  BTN: "BTN",
  BWP: "BWP",
  BYN: "BYN",
  BZD: "BZD",
  CAD: "CAD",
  CDF: "CDF",
  CHF: "CHF",
  CLF: "CLF",
  CLP: "CLP",
  CNH: "CNH",
  CNY: "CNY",
  COP: "COP",
  CRC: "CRC",
  CUC: "CUC",
  CUP: "CUP",
  CVE: "CVE",
  CZK: "CZK",
  DJF: "DJF",
  DKK: "DKK",
  DOP: "DOP",
  DZD: "DZD",
  EGP: "EGP",
  ERN: "ERN",
  ETB: "ETB",
  EUR: "EUR",
  FJD: "FJD",
  FKP: "FKP",
  GBP: "GBP",
  GEL: "GEL",
  GGP: "GGP",
  GHS: "GHS",
  GIP: "GIP",
  GMD: "GMD",
  GNF: "GNF",
  GTQ: "GTQ",
  GYD: "GYD",
  HKD: "HKD",
  HNL: "HNL",
  HRK: "HRK",
  HTG: "HTG",
  HUF: "HUF",
  IDR: "IDR",
  ILS: "ILS",
  IMP: "IMP",
  INR: "INR",
  IQD: "IQD",
  IRR: "IRR",
  ISK: "ISK",
  JEP: "JEP",
  JMD: "JMD",
  JOD: "JOD",
  JPY: "JPY",
  KES: "KES",
  KGS: "KGS",
  KHR: "KHR",
  KMF: "KMF",
  KPW: "KPW",
  KRW: "KRW",
  KWD: "KWD",
  KYD: "KYD",
  KZT: "KZT",
  LAK: "LAK",
  LBP: "LBP",
  LKR: "LKR",
  LRD: "LRD",
  LSL: "LSL",
  LYD: "LYD",
  MAD: "MAD",
  MDL: "MDL",
  MGA: "MGA",
  MKD: "MKD",
  MMK: "MMK",
  MNT: "MNT",
  MOP: "MOP",
  MRU: "MRU",
  MUR: "MUR",
  MVR: "MVR",
  MWK: "MWK",
  MXN: "MXN",
  MYR: "MYR",
  MZN: "MZN",
  NAD: "NAD",
  NGN: "NGN",
  NIO: "NIO",
  NOK: "NOK",
  NPR: "NPR",
  NZD: "NZD",
  OMR: "OMR",
  PAB: "PAB",
  PEN: "PEN",
  PGK: "PGK",
  PHP: "PHP",
  PKR: "PKR",
  PLN: "PLN",
  PYG: "PYG",
  QAR: "QAR",
  RON: "RON",
  RSD: "RSD",
  RUB: "RUB",
  RWF: "RWF",
  SAR: "SAR",
  SBD: "SBD",
  SCR: "SCR",
  SDG: "SDG",
  SEK: "SEK",
  SGD: "SGD",
  SHP: "SHP",
  SLL: "SLL",
  SOS: "SOS",
  SRD: "SRD",
  SSP: "SSP",
  STD: "STD",
  STN: "STN",
  SVC: "SVC",
  SYP: "SYP",
  SZL: "SZL",
  THB: "THB",
  TJS: "TJS",
  TMT: "TMT",
  TND: "TND",
  TOP: "TOP",
  TRY: "TRY",
  TTD: "TTD",
  TWD: "TWD",
  TZS: "TZS",
  UAH: "UAH",
  UGX: "UGX",
  USD: "USD",
  UYU: "UYU",
  UZS: "UZS",
  VEF: "VEF",
  VES: "VES",
  VND: "VND",
  VUV: "VUV",
  WST: "WST",
  XAF: "XAF",
  XAG: "XAG",
  XAU: "XAU",
  XCD: "XCD",
  XDR: "XDR",
  XOF: "XOF",
  XPD: "XPD",
  XPF: "XPF",
  XPT: "XPT",
  YER: "YER",
  ZAR: "ZAR",
  ZMW: "ZMW",
  ZWL: "ZWL"
};
var CustomerAttributeReservedName = {
  $AD: "$ad",
  $AD_GROUP: "$adGroup",
  $ADJUST_ID: "$adjustId",
  $AIRBRIDGE_DEVICE_ID: "$airbridgeDeviceId",
  $AIRSHIP_CHANNEL_ID: "$airshipChannelId",
  $AMAZON_AD_ID: "$amazonAdId",
  $AMPLITUDE_DEVICE_ID: "$amplitudeDeviceId",
  $AMPLITUDE_USER_ID: "$amplitudeUserId",
  $APPLE_REFUND_HANDLING_PREFERENCE: "$appleRefundHandlingPreference",
  $APPLE_ADS_AD_GROUP_ID: "$appleAdsAdGroupId",
  $APPLE_ADS_CAMPAIGN_ID: "$appleAdsCampaignId",
  $APPLE_ADS_KEYWORD_ID: "$appleAdsKeywordId",
  $APNS_TOKENS: "$apnsTokens",
  $APPSFLYER_ID: "$appsflyerId",
  $APPSFLYER_SHARING_FILTER: "$appsflyerSharingFilter",
  $ATT_CONSENT_STATUS: "$attConsentStatus",
  $BRANCH_ID: "$branchId",
  $BRAZE_ALIAS_LABEL: "$brazeAliasLabel",
  $BRAZE_ALIAS_NAME: "$brazeAliasName",
  $CAMPAIGN: "$campaign",
  $CLEVERTAP_ID: "$clevertapId",
  $CREATIVE: "$creative",
  $CUSTOMERIO_ID: "$customerioId",
  $DISPLAY_NAME: "$displayName",
  $EMAIL: "$email",
  $FB_ANON_ID: "$fbAnonId",
  $FCM_TOKENS: "$fcmTokens",
  $FIREBASE_APP_INSTANCE_ID: "$firebaseAppInstanceId",
  $GPS_AD_ID: "$gpsAdId",
  $IDFA: "$idfa",
  $IDFV: "$idfv",
  $IP: "$ip",
  $ITERABLE_CAMPAIGN_ID: "$iterableCampaignId",
  $ITERABLE_TEMPLATE_ID: "$iterableTemplateId",
  $ITERABLE_USER_ID: "$iterableUserId",
  $KEYWORD: "$keyword",
  $KOCHAVA_DEVICE_ID: "$kochavaDeviceId",
  $MEDIA_SOURCE: "$mediaSource",
  $MIXPANEL_DISTINCT_ID: "$mixpanelDistinctId",
  $MPARTICLE_ID: "$mparticleId",
  $ONESIGNAL_ID: "$onesignalId",
  $ONESIGNAL_USER_ID: "$onesignalUserId",
  $PHONE_NUMBER: "$phoneNumber",
  $POSTHOG_USER_ID: "$posthogUserId",
  $TELEMETRY_DECK_USER_ID: "$telemetryDeckUserId",
  $TELEMETRY_DECK_APP_ID: "$telemetryDeckAppId",
  TELEMETRY_DECK_USER_ID: "telemetry_deck_user_id",
  TELEMETRY_DECK_APP_ID: "telemetry_deck_app_id",
  $SEGMENT_ID: "$segmentId",
  $SOLAR_ENGINE_DISTINCT_ID: "$solarEngineDistinctId",
  $SOLAR_ENGINE_ACCOUNT_ID: "$solarEngineAccountId",
  $SOLAR_ENGINE_VISITOR_ID: "$solarEngineVisitorId",
  $TENJIN_ID: "$tenjinId",
  $DEVICE_VERSION: "$deviceVersion"
};
var Duration = {
  P1W: "P1W",
  P1M: "P1M",
  P2M: "P2M",
  P3M: "P3M",
  P6M: "P6M",
  P1Y: "P1Y"
};
var EligibilityCriteria = {
  ALL: "all",
  GOOGLE_SDK_LT_6: "google_sdk_lt_6",
  GOOGLE_SDK_GE_6: "google_sdk_ge_6"
};
var Environment = { PRODUCTION: "production", SANDBOX: "sandbox" };
var Ownership = { PURCHASED: "purchased", FAMILY_SHARED: "family_shared" };
var ProductType = {
  SUBSCRIPTION: "subscription",
  ONE_TIME: "one_time",
  CONSUMABLE: "consumable",
  NON_CONSUMABLE: "non_consumable",
  NON_RENEWING_SUBSCRIPTION: "non_renewing_subscription"
};
var RcBillingCurrency = {
  USD: "USD",
  EUR: "EUR",
  JPY: "JPY",
  GBP: "GBP",
  AUD: "AUD",
  CAD: "CAD",
  BRL: "BRL",
  KRW: "KRW",
  CNY: "CNY",
  MXN: "MXN",
  SEK: "SEK",
  PLN: "PLN",
  MYR: "MYR",
  PHP: "PHP",
  CHF: "CHF",
  SAR: "SAR",
  TWD: "TWD",
  NOK: "NOK",
  DKK: "DKK",
  THB: "THB",
  NZD: "NZD",
  SGD: "SGD",
  HKD: "HKD",
  CZK: "CZK",
  AED: "AED",
  CLP: "CLP",
  COP: "COP",
  CRC: "CRC",
  GEL: "GEL",
  HUF: "HUF",
  IDR: "IDR",
  ILS: "ILS",
  IQD: "IQD",
  JOD: "JOD",
  KES: "KES",
  KZT: "KZT",
  MAD: "MAD",
  PEN: "PEN",
  QAR: "QAR",
  RON: "RON",
  RSD: "RSD",
  TZS: "TZS",
  VND: "VND",
  ZAR: "ZAR",
  TRY: "TRY",
  UAH: "UAH"
};
var WebhookEventType = {
  INITIAL_PURCHASE: "initial_purchase",
  RENEWAL: "renewal",
  PRODUCT_CHANGE: "product_change",
  CANCELLATION: "cancellation",
  BILLING_ISSUE: "billing_issue",
  NON_RENEWING_PURCHASE: "non_renewing_purchase",
  UNCANCELLATION: "uncancellation",
  TRANSFER: "transfer",
  SUBSCRIPTION_PAUSED: "subscription_paused",
  EXPIRATION: "expiration",
  SUBSCRIPTION_EXTENDED: "subscription_extended",
  INVOICE_ISSUANCE: "invoice_issuance",
  TEMPORARY_ENTITLEMENT_GRANT: "temporary_entitlement_grant",
  REFUND_REVERSED: "refund_reversed",
  VIRTUAL_CURRENCY_TRANSACTION: "virtual_currency_transaction"
};
export {
  Country,
  Currency,
  CustomerAttributeReservedName,
  Duration,
  EligibilityCriteria,
  Environment,
  Ownership,
  ProductType,
  RcBillingCurrency,
  WebhookEventType,
  archiveEntitlement,
  archiveOffering,
  archiveProduct,
  archiveVirtualCurrency,
  assignCustomerOffering,
  attachProductsToEntitlement,
  attachProductsToPackage,
  cancelSubscription,
  createApp,
  createCustomer,
  createEntitlement,
  createOffering,
  createPackages,
  createPaywall,
  createProduct,
  createProductInStore,
  createProject,
  createVirtualCurrenciesTransaction,
  createVirtualCurrency,
  createWebhookIntegration,
  deleteApp,
  deleteCustomer,
  deleteEntitlement,
  deleteOffering,
  deletePackageFromOffering,
  deletePaywall,
  deleteProduct,
  deleteVirtualCurrency,
  deleteWebhookIntegration,
  detachProductsFromEntitlement,
  detachProductsFromPackage,
  equalizeSubscriptionPrices,
  getApp,
  getAppStorekitConfig,
  getAuthorizedSubscriptionManagementUrl,
  getChartData,
  getChartOptions,
  getCustomer,
  getEntitlement,
  getInvoice,
  getOffering,
  getOverviewMetrics,
  getPackage,
  getPaywall,
  getPlayStoreOrAppStoreSubscriptionTransactions,
  getProduct,
  getProductStoreState,
  getProductStoreStateOperation,
  getProductsFromEntitlement,
  getProductsFromPackage,
  getPurchase,
  getSubscription,
  getVirtualCurrency,
  getWebhookIntegration,
  grantCustomerEntitlement,
  listAppPublicApiKeys,
  listApps,
  listAuditLogs,
  listCollaborators,
  listCustomerActiveEntitlements,
  listCustomerAliases,
  listCustomerAttributes,
  listCustomerInvoices,
  listCustomers,
  listEntitlements,
  listOfferings,
  listPackages,
  listPaywalls,
  listProducts,
  listProjects,
  listPurchaseEntitlements,
  listPurchases,
  listSubscriptionEntitlements,
  listSubscriptions,
  listVirtualCurrencies,
  listVirtualCurrenciesBalances,
  listWebhookIntegrations,
  refundPlayStoreSubscriptionTransaction,
  refundPurchase,
  refundSubscription,
  revokeCustomerGrantedEntitlement,
  searchPurchases,
  searchSubscriptions,
  setCustomerAttributes,
  setProductStoreState,
  transferCustomerData,
  unarchiveEntitlement,
  unarchiveOffering,
  unarchiveProduct,
  unarchiveVirtualCurrency,
  updateApp,
  updateEntitlement,
  updateOffering,
  updatePackage,
  updateProduct,
  updateVirtualCurrenciesBalance,
  updateVirtualCurrency,
  updateWebhookIntegration,
  uploadProductStoreStateScreenshot
};
