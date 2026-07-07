import { T as TDataShape, O as Options$1, C as Client, R as RequestResult } from './types.gen-DM1z6LPn.cjs';

type ClientOptions = {
    baseUrl: 'https://api.revenuecat.com/v2' | (string & {});
};
type AmazonApp = {
    /**
     * Amazon type details
     */
    amazon?: {
        /**
         * The package name of the app
         */
        package_name: string;
    };
};
type AmazonAppCreate = {
    /**
     * The name of the app
     */
    name: string;
    /**
     * The platform of the app.
     * Mac App Store is disabled by default. See [Legacy Mac Apps](https://www.revenuecat.com/docs/legacy-mac-apps) for more details.
     *
     */
    type: 'amazon';
    /**
     * Amazon type details. Should only be used when type is amazon.
     */
    amazon: {
        /**
         * The package name of the app
         */
        package_name: string;
        /**
         * Your Amazon Developer Identity Shared Key
         */
        shared_secret?: string;
    };
};
type App = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'app';
    /**
     * The id of the app
     */
    id: string;
    /**
     * The name of the app
     */
    name: string;
    /**
     * The date when the app was created in ms since epoch
     */
    created_at: number;
    /**
     * The platform of the app
     */
    type: 'amazon' | 'app_store' | 'mac_app_store' | 'play_store' | 'stripe' | 'rc_billing' | 'roku' | 'paddle' | 'test_store';
    /**
     * The id of the project
     */
    project_id: string;
} & AmazonApp & AppStoreApp & MacAppStoreApp & PlayStoreApp & StripeApp & RcBillingApp & RokuApp & PaddleApp;
type AppCreate = ({
    type: 'amazon';
} & AmazonAppCreate) | ({
    type: 'app_store';
} & AppStoreAppCreate) | ({
    type: 'mac_app_store';
} & MacAppStoreAppCreate) | ({
    type: 'play_store';
} & PlayStoreAppCreate) | ({
    type: 'stripe';
} & StripeAppCreate) | ({
    type: 'rc_billing';
} & RcBillingAppCreate) | ({
    type: 'roku';
} & RokuAppCreate) | ({
    type: 'paddle';
} & PaddleAppCreate);
type AppStoreApp = {
    /**
     * App Store type details
     */
    app_store?: {
        /**
         * The bundle ID of the app
         */
        bundle_id: string;
        /**
         * Whether App Store Connect API key credentials are configured.
         */
        app_store_connect_api_key_configured: boolean;
        /**
         * Whether In-App Purchase subscription key credentials are configured.
         */
        subscription_key_configured: boolean;
    };
};
type AppStoreAppCreate = {
    /**
     * The name of the app
     */
    name: string;
    /**
     * The platform of the app.
     * Mac App Store is disabled by default. See [Legacy Mac Apps](https://www.revenuecat.com/docs/legacy-mac-apps) for more details.
     *
     */
    type: 'app_store';
    /**
     * App Store type details. Should only be used when type is app_store.
     */
    app_store: {
        /**
         * The bundle ID of the app
         */
        bundle_id: string;
        /**
         * The shared secret of the app
         */
        shared_secret?: string;
        /**
         * PKCS /#8 In App Key downloaded from App Store Connect in PEM format. Copy the contents
         * of the file in this field. See instructions on how to get it in:
         * https://www.revenuecat.com/docs/in-app-purchase-key-configuration
         *
         */
        subscription_private_key?: string;
        /**
         * In App Key id. The ID of the downloaded in app key. You can get it from App Store Connect
         */
        subscription_key_id?: string;
        /**
         * The key Issuer id. See instructions on how to obtain this in: https://www.revenuecat.com/docs/in-app-purchase-key-configuration#3-providing-the-issuer-id-to-revenuecat
         */
        subscription_key_issuer?: string;
        /**
         * App Store Connect API Key downloaded from App Store Connect in PEM format. Copy the contents
         * of the file in this field. This is optional and used for advanced features like product imports.
         *
         */
        app_store_connect_api_key?: string;
        /**
         * App Store Connect API Key ID. The ID of the downloaded API key. You can get it from App Store Connect.
         */
        app_store_connect_api_key_id?: string;
        /**
         * App Store Connect API Key Issuer ID.
         */
        app_store_connect_api_key_issuer?: string;
        /**
         * Your vendor number from App Store Connect. Required for some features like financial reports.
         */
        app_store_connect_vendor_number?: string;
    };
};
type AuditLog = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'audit_log';
    id: string;
    /**
     * ID of the project to which the audit log belongs.
     */
    project_id: string;
    /**
     * Action that was performed.
     */
    action_type: string;
    /**
     * Type of the target on which the action was performed.
     */
    target_type: string;
    /**
     * Identifier of the action target.
     */
    target_identifier: string;
    /**
     * Type of actor that performed the action.
     */
    actor_type: 'user' | 'system' | 'api_key';
    /**
     * Identifier of the actor that performed the action.
     */
    actor_identifier: string;
    /**
     * Timestamp when the action occurred, in milliseconds since epoch.
     */
    occurred_at: number;
    /**
     * Additional metadata associated with the audit log.
     */
    additional_data: {
        [key: string]: unknown;
    };
};
type AuthenticatedManagementUrl = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'authenticated_management_url';
    /**
     * A secure, single-use URL that provides temporary access to the customer portal for a specific customer. This URL can only be used once and expires after use.
     */
    management_url: string;
};
/**
 * Chart data response containing time-series data and metadata
 */
type ChartData = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'chart_data';
    /**
     * Category the chart belongs to
     */
    category: string;
    /**
     * Type of chart visualization
     */
    display_type: string;
    /**
     * Human-readable name of the chart
     */
    display_name: string;
    /**
     * Description of what the chart shows
     */
    description: string;
    /**
     * Link to documentation for this chart
     */
    documentation_link?: string | null;
    /**
     * Timestamp when the chart data was last computed (ms since epoch)
     */
    last_computed_at?: number | null;
    /**
     * Start date of the data range (ms since epoch)
     */
    start_date?: number | null;
    /**
     * End date of the data range (ms since epoch)
     */
    end_date?: number | null;
    /**
     * Currency used for monetary values
     */
    yaxis_currency?: string;
    /**
     * Whether filtering is allowed for this chart
     */
    filtering_allowed?: boolean;
    /**
     * Whether segmentation is allowed for this chart
     */
    segmenting_allowed?: boolean;
    /**
     * Time resolution of the data points
     */
    resolution: 'day' | 'week' | 'month' | 'quarter' | 'year';
    /**
     * Chart data points. Structure varies by chart type - can be arrays of numbers or objects with timestamps and values. Returned as an empty array when aggregate operations are requested.
     */
    values: Array<Array<number | null> | {
        [key: string]: unknown;
    }>;
    /**
     * Summary statistics for the chart data
     */
    summary?: {
        [key: string]: unknown;
    } | null;
    /**
     * Y-axis configuration including unit
     */
    yaxis: string;
    /**
     * Segment information when data is segmented
     */
    segments?: Array<{
        id?: string;
        display_name?: string;
    }> | null;
    /**
     * Maximum number of segments returned
     */
    segments_limit?: number | null;
    /**
     * Measure definitions for the chart (v3 charts)
     */
    measures?: Array<{
        [key: string]: unknown;
    }> | null;
    /**
     * Currently selected values for user-configurable selectors (keyed by selector name)
     */
    user_selectors?: {
        [key: string]: string;
    } | null;
    /**
     * Parameters that were provided but not supported
     */
    unsupported_params?: {
        filters?: Array<string>;
        segment?: string | null;
    } | null;
};
/**
 * A filter option for a chart
 */
type ChartFilterOption = {
    /**
     * Unique identifier for the filter
     */
    id: string;
    /**
     * Human-readable name for the filter
     */
    display_name: string;
    /**
     * Group name for organizing filter options
     */
    group_display_name?: string | null;
    /**
     * Available values for this filter
     */
    options: Array<{
        /**
         * Unique identifier for the option value
         */
        id: string;
        /**
         * Human-readable name for the option value
         */
        display_name: string;
        [key: string]: unknown | string;
    }>;
};
/**
 * Available options for filtering and segmenting a chart
 */
type ChartOptions = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'chart_options';
    /**
     * Available time resolutions for the chart
     */
    resolutions: Array<{
        /**
         * Resolution ID to use in requests
         */
        id: string;
        /**
         * Human-readable name
         */
        display_name: string;
    }>;
    /**
     * Available segmentation options
     */
    segments: Array<ChartSegmentOption>;
    /**
     * Available filter options
     */
    filters: Array<ChartFilterOption>;
    /**
     * User-configurable selectors for the chart (keyed by selector name)
     */
    user_selectors?: {
        [key: string]: {
            /**
             * Default value for the selector
             */
            default?: string;
            /**
             * Human-readable name
             */
            display_name?: string;
            options?: Array<{
                id: string;
                display_name: string;
            }>;
        };
    } | null;
};
/**
 * A segmentation option for a chart
 */
type ChartSegmentOption = {
    /**
     * Unique identifier for the segment option
     */
    id: string;
    /**
     * Human-readable name for the segment option
     */
    display_name: string;
    /**
     * Group name for organizing segment options
     */
    group_display_name?: string | null;
};
type Collaborator = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'collaborator';
    /**
     * The id of the collaborator
     */
    id: string;
    /**
     * The name of the collaborator
     */
    name?: string | null;
    /**
     * The email address of the collaborator
     */
    email: string;
    /**
     * The role of the collaborator
     */
    role: string;
    /**
     * The date when the collaborator accepted the invitation in ms since epoch
     */
    accepted_at: number | null;
    /**
     * Whether the collaborator has 2FA enabled
     */
    has_mfa: boolean;
};
/**
 * The country that the object is associated with, in ISO alpha 2 code
 */
declare const Country: {
    readonly NULL: null;
    readonly AF: "AF";
    readonly AL: "AL";
    readonly DZ: "DZ";
    readonly AS: "AS";
    readonly AD: "AD";
    readonly AO: "AO";
    readonly AI: "AI";
    readonly AQ: "AQ";
    readonly AG: "AG";
    readonly AR: "AR";
    readonly AM: "AM";
    readonly AW: "AW";
    readonly AU: "AU";
    readonly AT: "AT";
    readonly AZ: "AZ";
    readonly BS: "BS";
    readonly BH: "BH";
    readonly BD: "BD";
    readonly BB: "BB";
    readonly BY: "BY";
    readonly BE: "BE";
    readonly BZ: "BZ";
    readonly BJ: "BJ";
    readonly BM: "BM";
    readonly BT: "BT";
    readonly BO: "BO";
    readonly BQ: "BQ";
    readonly BA: "BA";
    readonly BW: "BW";
    readonly BV: "BV";
    readonly BR: "BR";
    readonly IO: "IO";
    readonly BN: "BN";
    readonly BG: "BG";
    readonly BF: "BF";
    readonly BI: "BI";
    readonly CV: "CV";
    readonly KH: "KH";
    readonly CM: "CM";
    readonly CA: "CA";
    readonly KY: "KY";
    readonly CF: "CF";
    readonly TD: "TD";
    readonly CL: "CL";
    readonly CN: "CN";
    readonly CX: "CX";
    readonly CC: "CC";
    readonly CO: "CO";
    readonly KM: "KM";
    readonly CD: "CD";
    readonly CG: "CG";
    readonly CK: "CK";
    readonly CR: "CR";
    readonly HR: "HR";
    readonly CU: "CU";
    readonly CW: "CW";
    readonly CY: "CY";
    readonly CZ: "CZ";
    readonly CI: "CI";
    readonly DK: "DK";
    readonly DJ: "DJ";
    readonly DM: "DM";
    readonly DO: "DO";
    readonly EC: "EC";
    readonly EG: "EG";
    readonly SV: "SV";
    readonly GQ: "GQ";
    readonly ER: "ER";
    readonly EE: "EE";
    readonly SZ: "SZ";
    readonly ET: "ET";
    readonly FK: "FK";
    readonly FO: "FO";
    readonly FJ: "FJ";
    readonly FI: "FI";
    readonly FR: "FR";
    readonly GF: "GF";
    readonly PF: "PF";
    readonly TF: "TF";
    readonly GA: "GA";
    readonly GM: "GM";
    readonly GE: "GE";
    readonly DE: "DE";
    readonly GH: "GH";
    readonly GI: "GI";
    readonly GR: "GR";
    readonly GL: "GL";
    readonly GD: "GD";
    readonly GP: "GP";
    readonly GU: "GU";
    readonly GT: "GT";
    readonly GG: "GG";
    readonly GN: "GN";
    readonly GW: "GW";
    readonly GY: "GY";
    readonly HT: "HT";
    readonly HM: "HM";
    readonly VA: "VA";
    readonly HN: "HN";
    readonly HK: "HK";
    readonly HU: "HU";
    readonly IS: "IS";
    readonly IN: "IN";
    readonly ID: "ID";
    readonly IR: "IR";
    readonly IQ: "IQ";
    readonly IE: "IE";
    readonly IM: "IM";
    readonly IL: "IL";
    readonly IT: "IT";
    readonly JM: "JM";
    readonly JP: "JP";
    readonly JE: "JE";
    readonly JO: "JO";
    readonly KZ: "KZ";
    readonly KE: "KE";
    readonly KI: "KI";
    readonly KP: "KP";
    readonly KR: "KR";
    readonly KW: "KW";
    readonly KG: "KG";
    readonly LA: "LA";
    readonly LV: "LV";
    readonly LB: "LB";
    readonly LS: "LS";
    readonly LR: "LR";
    readonly LY: "LY";
    readonly LI: "LI";
    readonly LT: "LT";
    readonly LU: "LU";
    readonly MO: "MO";
    readonly MG: "MG";
    readonly MW: "MW";
    readonly MY: "MY";
    readonly MV: "MV";
    readonly ML: "ML";
    readonly MT: "MT";
    readonly MH: "MH";
    readonly MQ: "MQ";
    readonly MR: "MR";
    readonly MU: "MU";
    readonly YT: "YT";
    readonly MX: "MX";
    readonly FM: "FM";
    readonly MD: "MD";
    readonly MC: "MC";
    readonly MN: "MN";
    readonly ME: "ME";
    readonly MS: "MS";
    readonly MA: "MA";
    readonly MZ: "MZ";
    readonly MM: "MM";
    readonly NA: "NA";
    readonly NR: "NR";
    readonly NP: "NP";
    readonly NL: "NL";
    readonly NC: "NC";
    readonly NZ: "NZ";
    readonly NI: "NI";
    readonly NE: "NE";
    readonly NG: "NG";
    readonly NU: "NU";
    readonly NF: "NF";
    readonly MP: "MP";
    readonly NO: "NO";
    readonly OM: "OM";
    readonly PK: "PK";
    readonly PW: "PW";
    readonly PS: "PS";
    readonly PA: "PA";
    readonly PG: "PG";
    readonly PY: "PY";
    readonly PE: "PE";
    readonly PH: "PH";
    readonly PN: "PN";
    readonly PL: "PL";
    readonly PT: "PT";
    readonly PR: "PR";
    readonly QA: "QA";
    readonly MK: "MK";
    readonly RO: "RO";
    readonly RU: "RU";
    readonly RW: "RW";
    readonly RE: "RE";
    readonly BL: "BL";
    readonly SH: "SH";
    readonly KN: "KN";
    readonly LC: "LC";
    readonly MF: "MF";
    readonly PM: "PM";
    readonly VC: "VC";
    readonly WS: "WS";
    readonly SM: "SM";
    readonly ST: "ST";
    readonly SA: "SA";
    readonly SN: "SN";
    readonly RS: "RS";
    readonly SC: "SC";
    readonly SL: "SL";
    readonly SG: "SG";
    readonly SX: "SX";
    readonly SK: "SK";
    readonly SI: "SI";
    readonly SB: "SB";
    readonly SO: "SO";
    readonly ZA: "ZA";
    readonly GS: "GS";
    readonly SS: "SS";
    readonly ES: "ES";
    readonly LK: "LK";
    readonly SD: "SD";
    readonly SR: "SR";
    readonly SJ: "SJ";
    readonly SE: "SE";
    readonly CH: "CH";
    readonly SY: "SY";
    readonly TW: "TW";
    readonly TJ: "TJ";
    readonly TZ: "TZ";
    readonly TH: "TH";
    readonly TL: "TL";
    readonly TG: "TG";
    readonly TK: "TK";
    readonly TO: "TO";
    readonly TT: "TT";
    readonly TN: "TN";
    readonly TR: "TR";
    readonly TM: "TM";
    readonly TC: "TC";
    readonly TV: "TV";
    readonly UG: "UG";
    readonly UA: "UA";
    readonly AE: "AE";
    readonly GB: "GB";
    readonly UM: "UM";
    readonly US: "US";
    readonly UY: "UY";
    readonly UZ: "UZ";
    readonly VU: "VU";
    readonly VE: "VE";
    readonly VN: "VN";
    readonly VG: "VG";
    readonly VI: "VI";
    readonly WF: "WF";
    readonly EH: "EH";
    readonly YE: "YE";
    readonly ZM: "ZM";
    readonly ZW: "ZW";
    readonly AX: "AX";
};
/**
 * The country that the object is associated with, in ISO alpha 2 code
 */
type Country = typeof Country[keyof typeof Country];
/**
 * In-app purchase products do not require any additional information
 */
type CreateAppStoreConnectInAppPurchaseInput = {
    [key: string]: never;
};
type CreateAppStoreConnectSubscriptionInput = {
    /**
     * The subscription duration period
     */
    duration: 'ONE_WEEK' | 'ONE_MONTH' | 'TWO_MONTHS' | 'THREE_MONTHS' | 'SIX_MONTHS' | 'ONE_YEAR';
    /**
     * The name of the subscription group
     */
    subscription_group_name: string;
    /**
     * The ID of the subscription group (optional)
     */
    subscription_group_id?: string | null;
};
type CreateWebhookIntegrationInput = {
    /**
     * The display name of the webhook integration
     */
    name: string;
    /**
     * The URL RevenueCat will send webhook notifications to
     */
    url: string;
    /**
     * Optional authorization header that will be sent with webhook notifications
     */
    authorization_header?: string | null;
    /**
     * The environment the webhook integration is configured for
     */
    environment?: 'production' | 'sandbox' | null;
    /**
     * Event types that will trigger the webhook
     */
    event_types?: Array<WebhookEventType> | null;
    /**
     * The ID of the app the webhook integration is scoped to
     */
    app_id?: string | null;
};
/**
 * ISO 4217 currency code
 */
declare const Currency: {
    readonly AED: "AED";
    readonly AFN: "AFN";
    readonly ALL: "ALL";
    readonly AMD: "AMD";
    readonly ANG: "ANG";
    readonly AOA: "AOA";
    readonly ARS: "ARS";
    readonly AUD: "AUD";
    readonly AWG: "AWG";
    readonly AZN: "AZN";
    readonly BAM: "BAM";
    readonly BBD: "BBD";
    readonly BDT: "BDT";
    readonly BGN: "BGN";
    readonly BHD: "BHD";
    readonly BIF: "BIF";
    readonly BMD: "BMD";
    readonly BND: "BND";
    readonly BOB: "BOB";
    readonly BRL: "BRL";
    readonly BSD: "BSD";
    readonly BTC: "BTC";
    readonly BTN: "BTN";
    readonly BWP: "BWP";
    readonly BYN: "BYN";
    readonly BZD: "BZD";
    readonly CAD: "CAD";
    readonly CDF: "CDF";
    readonly CHF: "CHF";
    readonly CLF: "CLF";
    readonly CLP: "CLP";
    readonly CNH: "CNH";
    readonly CNY: "CNY";
    readonly COP: "COP";
    readonly CRC: "CRC";
    readonly CUC: "CUC";
    readonly CUP: "CUP";
    readonly CVE: "CVE";
    readonly CZK: "CZK";
    readonly DJF: "DJF";
    readonly DKK: "DKK";
    readonly DOP: "DOP";
    readonly DZD: "DZD";
    readonly EGP: "EGP";
    readonly ERN: "ERN";
    readonly ETB: "ETB";
    readonly EUR: "EUR";
    readonly FJD: "FJD";
    readonly FKP: "FKP";
    readonly GBP: "GBP";
    readonly GEL: "GEL";
    readonly GGP: "GGP";
    readonly GHS: "GHS";
    readonly GIP: "GIP";
    readonly GMD: "GMD";
    readonly GNF: "GNF";
    readonly GTQ: "GTQ";
    readonly GYD: "GYD";
    readonly HKD: "HKD";
    readonly HNL: "HNL";
    readonly HRK: "HRK";
    readonly HTG: "HTG";
    readonly HUF: "HUF";
    readonly IDR: "IDR";
    readonly ILS: "ILS";
    readonly IMP: "IMP";
    readonly INR: "INR";
    readonly IQD: "IQD";
    readonly IRR: "IRR";
    readonly ISK: "ISK";
    readonly JEP: "JEP";
    readonly JMD: "JMD";
    readonly JOD: "JOD";
    readonly JPY: "JPY";
    readonly KES: "KES";
    readonly KGS: "KGS";
    readonly KHR: "KHR";
    readonly KMF: "KMF";
    readonly KPW: "KPW";
    readonly KRW: "KRW";
    readonly KWD: "KWD";
    readonly KYD: "KYD";
    readonly KZT: "KZT";
    readonly LAK: "LAK";
    readonly LBP: "LBP";
    readonly LKR: "LKR";
    readonly LRD: "LRD";
    readonly LSL: "LSL";
    readonly LYD: "LYD";
    readonly MAD: "MAD";
    readonly MDL: "MDL";
    readonly MGA: "MGA";
    readonly MKD: "MKD";
    readonly MMK: "MMK";
    readonly MNT: "MNT";
    readonly MOP: "MOP";
    readonly MRU: "MRU";
    readonly MUR: "MUR";
    readonly MVR: "MVR";
    readonly MWK: "MWK";
    readonly MXN: "MXN";
    readonly MYR: "MYR";
    readonly MZN: "MZN";
    readonly NAD: "NAD";
    readonly NGN: "NGN";
    readonly NIO: "NIO";
    readonly NOK: "NOK";
    readonly NPR: "NPR";
    readonly NZD: "NZD";
    readonly OMR: "OMR";
    readonly PAB: "PAB";
    readonly PEN: "PEN";
    readonly PGK: "PGK";
    readonly PHP: "PHP";
    readonly PKR: "PKR";
    readonly PLN: "PLN";
    readonly PYG: "PYG";
    readonly QAR: "QAR";
    readonly RON: "RON";
    readonly RSD: "RSD";
    readonly RUB: "RUB";
    readonly RWF: "RWF";
    readonly SAR: "SAR";
    readonly SBD: "SBD";
    readonly SCR: "SCR";
    readonly SDG: "SDG";
    readonly SEK: "SEK";
    readonly SGD: "SGD";
    readonly SHP: "SHP";
    readonly SLL: "SLL";
    readonly SOS: "SOS";
    readonly SRD: "SRD";
    readonly SSP: "SSP";
    readonly STD: "STD";
    readonly STN: "STN";
    readonly SVC: "SVC";
    readonly SYP: "SYP";
    readonly SZL: "SZL";
    readonly THB: "THB";
    readonly TJS: "TJS";
    readonly TMT: "TMT";
    readonly TND: "TND";
    readonly TOP: "TOP";
    readonly TRY: "TRY";
    readonly TTD: "TTD";
    readonly TWD: "TWD";
    readonly TZS: "TZS";
    readonly UAH: "UAH";
    readonly UGX: "UGX";
    readonly USD: "USD";
    readonly UYU: "UYU";
    readonly UZS: "UZS";
    readonly VEF: "VEF";
    readonly VES: "VES";
    readonly VND: "VND";
    readonly VUV: "VUV";
    readonly WST: "WST";
    readonly XAF: "XAF";
    readonly XAG: "XAG";
    readonly XAU: "XAU";
    readonly XCD: "XCD";
    readonly XDR: "XDR";
    readonly XOF: "XOF";
    readonly XPD: "XPD";
    readonly XPF: "XPF";
    readonly XPT: "XPT";
    readonly YER: "YER";
    readonly ZAR: "ZAR";
    readonly ZMW: "ZMW";
    readonly ZWL: "ZWL";
};
/**
 * ISO 4217 currency code
 */
type Currency = typeof Currency[keyof typeof Currency];
type Customer = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'customer';
    id: string;
    /**
     * ID of the project to which the customer belongs
     */
    project_id: string;
    /**
     * The first time the customer was seen
     */
    first_seen_at: number;
    /**
     * The last time the customer was seen
     */
    last_seen_at: number | null;
    /**
     * The last app version the customer was seen on
     */
    last_seen_app_version: string | null;
    /**
     * The last country the customer was seen in
     */
    last_seen_country: string | null;
    /**
     * The last platform the customer was seen on
     */
    last_seen_platform: string | null;
    /**
     * The last platform version the customer was seen on
     */
    last_seen_platform_version: string | null;
    active_entitlements?: ({
        [key: string]: unknown;
    } | null) & ListCustomerActiveEntitlements;
    experiment?: ExperimentEnrollment;
    attributes?: ({
        [key: string]: unknown;
    } | null) & ListCustomerAttributes;
};
type CustomerAlias = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'customer.alias';
    id: string;
    /**
     * The time when the alias was created
     */
    created_at: number;
};
type CustomerAttribute = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'customer.attribute';
    /**
     * The name of the attribute. Reserved attributes are prefixed with a `$`.
     */
    name: string;
    /**
     * The value of the attribute.
     */
    value: string | null;
    /**
     * The time when the attribute was last updated.
     */
    updated_at: number;
};
type CustomerAttributeCustomName = string;
declare const CustomerAttributeReservedName: {
    readonly $AD: "$ad";
    readonly $AD_GROUP: "$adGroup";
    readonly $ADJUST_ID: "$adjustId";
    readonly $AIRBRIDGE_DEVICE_ID: "$airbridgeDeviceId";
    readonly $AIRSHIP_CHANNEL_ID: "$airshipChannelId";
    readonly $AMAZON_AD_ID: "$amazonAdId";
    readonly $AMPLITUDE_DEVICE_ID: "$amplitudeDeviceId";
    readonly $AMPLITUDE_USER_ID: "$amplitudeUserId";
    readonly $APPLE_REFUND_HANDLING_PREFERENCE: "$appleRefundHandlingPreference";
    readonly $APPLE_ADS_AD_GROUP_ID: "$appleAdsAdGroupId";
    readonly $APPLE_ADS_CAMPAIGN_ID: "$appleAdsCampaignId";
    readonly $APPLE_ADS_KEYWORD_ID: "$appleAdsKeywordId";
    readonly $APNS_TOKENS: "$apnsTokens";
    readonly $APPSFLYER_ID: "$appsflyerId";
    readonly $APPSFLYER_SHARING_FILTER: "$appsflyerSharingFilter";
    readonly $ATT_CONSENT_STATUS: "$attConsentStatus";
    readonly $BRANCH_ID: "$branchId";
    readonly $BRAZE_ALIAS_LABEL: "$brazeAliasLabel";
    readonly $BRAZE_ALIAS_NAME: "$brazeAliasName";
    readonly $CAMPAIGN: "$campaign";
    readonly $CLEVERTAP_ID: "$clevertapId";
    readonly $CREATIVE: "$creative";
    readonly $CUSTOMERIO_ID: "$customerioId";
    readonly $DISPLAY_NAME: "$displayName";
    readonly $EMAIL: "$email";
    readonly $FB_ANON_ID: "$fbAnonId";
    readonly $FCM_TOKENS: "$fcmTokens";
    readonly $FIREBASE_APP_INSTANCE_ID: "$firebaseAppInstanceId";
    readonly $GPS_AD_ID: "$gpsAdId";
    readonly $IDFA: "$idfa";
    readonly $IDFV: "$idfv";
    readonly $IP: "$ip";
    readonly $ITERABLE_CAMPAIGN_ID: "$iterableCampaignId";
    readonly $ITERABLE_TEMPLATE_ID: "$iterableTemplateId";
    readonly $ITERABLE_USER_ID: "$iterableUserId";
    readonly $KEYWORD: "$keyword";
    readonly $KOCHAVA_DEVICE_ID: "$kochavaDeviceId";
    readonly $MEDIA_SOURCE: "$mediaSource";
    readonly $MIXPANEL_DISTINCT_ID: "$mixpanelDistinctId";
    readonly $MPARTICLE_ID: "$mparticleId";
    readonly $ONESIGNAL_ID: "$onesignalId";
    readonly $ONESIGNAL_USER_ID: "$onesignalUserId";
    readonly $PHONE_NUMBER: "$phoneNumber";
    readonly $POSTHOG_USER_ID: "$posthogUserId";
    readonly $TELEMETRY_DECK_USER_ID: "$telemetryDeckUserId";
    readonly $TELEMETRY_DECK_APP_ID: "$telemetryDeckAppId";
    readonly TELEMETRY_DECK_USER_ID: "telemetry_deck_user_id";
    readonly TELEMETRY_DECK_APP_ID: "telemetry_deck_app_id";
    readonly $SEGMENT_ID: "$segmentId";
    readonly $SOLAR_ENGINE_DISTINCT_ID: "$solarEngineDistinctId";
    readonly $SOLAR_ENGINE_ACCOUNT_ID: "$solarEngineAccountId";
    readonly $SOLAR_ENGINE_VISITOR_ID: "$solarEngineVisitorId";
    readonly $TENJIN_ID: "$tenjinId";
    readonly $DEVICE_VERSION: "$deviceVersion";
};
type CustomerAttributeReservedName = typeof CustomerAttributeReservedName[keyof typeof CustomerAttributeReservedName];
type CustomerEntitlement = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'customer.active_entitlement';
    /**
     * ID of the entitlement granted to the customer
     */
    entitlement_id: string;
    /**
     * The date after which the access to the entitlement expires in ms since epoch
     */
    expires_at: number | null;
};
type DeletedObject = {
    /**
     * The type of the deleted object
     */
    object: 'app' | 'customer' | 'discount' | 'entitlement' | 'experiment' | 'offering' | 'package' | 'paywall' | 'product' | 'virtual_currency' | 'webhook_integration';
    /**
     * The ID of the deleted object
     */
    id: string;
    /**
     * The date when the object was deleted in ms since epoch
     */
    deleted_at: number;
};
/**
 * The duration of the product subscription. This field is only supported for the test store and it is ignored for other stores.
 */
declare const Duration: {
    readonly P1W: "P1W";
    readonly P1M: "P1M";
    readonly P2M: "P2M";
    readonly P3M: "P3M";
    readonly P6M: "P6M";
    readonly P1Y: "P1Y";
};
/**
 * The duration of the product subscription. This field is only supported for the test store and it is ignored for other stores.
 */
type Duration = typeof Duration[keyof typeof Duration];
declare const EligibilityCriteria: {
    readonly ALL: "all";
    readonly GOOGLE_SDK_LT_6: "google_sdk_lt_6";
    readonly GOOGLE_SDK_GE_6: "google_sdk_ge_6";
};
type EligibilityCriteria = typeof EligibilityCriteria[keyof typeof EligibilityCriteria];
type Entitlement = {
    /**
     * Whether the entitlement is active or inactive (archived).
     */
    state: 'active' | 'inactive';
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'entitlement';
    /**
     * ID of the project to which the entitlement belongs
     */
    project_id: string;
    /**
     * The id of the entitlement
     */
    id: string;
    /**
     * A custom identifier of the entitlement
     */
    lookup_key: string;
    /**
     * The display name of the entitlement
     */
    display_name: string;
    /**
     * The date when the entitlement was created in ms since epoch
     */
    created_at: number;
    /**
     * ProductsList
     *
     * List of products attached to the entitlement
     */
    products?: {
        /**
         * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
         */
        object: 'list';
        /**
         * Details about each object.
         */
        items: Array<Product>;
        /**
         * URL to access the next page of the Entitlement's products. If not present / null, there is no next page
         */
        next_page: string | null;
        /**
         * The URL where this list can be accessed.
         */
        url: string;
    } | null;
};
/**
 * Error returned when attempting to make an entity active, but that entity references other entities that are currently inactive (archived). The `referenced_object_ids` field lists the IDs of the inactive entities that must be made active first.
 */
type EntityReferencesArchivedEntitiesError = Error & {
    type?: 'entity_references_archived_entities';
    /**
     * The IDs of the archived (inactive) entities that need to be made active before this operation can succeed.
     */
    referenced_object_ids: Array<string>;
};
/**
 * The store environment
 */
declare const Environment: {
    readonly PRODUCTION: "production";
    readonly SANDBOX: "sandbox";
};
/**
 * The store environment
 */
type Environment = typeof Environment[keyof typeof Environment];
type Error = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'error';
    /**
     * The error type
     */
    type: 'parameter_error' | 'resource_already_exists' | 'resource_missing' | 'idempotency_error' | 'rate_limit_error' | 'authentication_error' | 'authorization_error' | 'store_error' | 'server_error' | 'resource_locked_error' | 'unprocessable_entity_error' | 'invalid_request' | 'entity_references_archived_entities';
    /**
     * If the error is parameter-specific, the parameter related to the error
     */
    param?: string | null;
    /**
     * A URL to more information about the error reported
     */
    doc_url?: string;
    /**
     * A message describing the reason of the error
     */
    message: string;
    /**
     * Indicates if the error is retryable or not
     */
    retryable: boolean;
    /**
     * The ms the client should wait before retrying the request. Only present for retryable errors.
     */
    backoff_ms?: number | null;
    /**
     * The IDs of related objects relevant to the error, such as the archived entities that need to be made active before the operation can succeed.
     */
    referenced_object_ids?: Array<string>;
};
type ExperimentEnrollment = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'experiment_enrollment';
    id: string;
    name: string;
    /**
     * The variant of the Experiment that the Customer was or is assigned to, where 'a' represents the Control, and 'b' represents the Treatment.
     */
    variant: string;
} | null;
type Invoice = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'invoice';
    /**
     * The id of the invoice
     */
    id: string;
    total_amount: MonetaryAmount;
    /**
     * InvoiceLiteItemList
     *
     * List of line items that are part of the invoice. Each line item represents a product that was purchased.
     */
    line_items: Array<InvoiceLineItem>;
    /**
     * The date when the invoiced was issued in ms since epoch
     */
    issued_at: number;
    /**
     * The date when the invoiced was paid in ms since epoch
     */
    paid_at: number | null;
    /**
     * URL to download the invoice pdf
     */
    invoice_url: string | null;
};
type InvoiceLineItem = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'invoice.line_item';
    /**
     * The product identifier
     */
    product_identifier: string;
    /**
     * The display name of the product
     */
    product_display_name: string | null;
    /**
     * The duration of the subscription in ISO-8601 standard
     */
    product_duration: string | null;
    /**
     * Total purchased items
     */
    quantity: number;
    unit_amount: MonetaryAmount;
};
/**
 * AppList
 */
type ListApps = {
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'list';
    /**
     * Details about each object.
     */
    items: Array<App>;
    /**
     * URL to access the next page of the project's apps. If not present / null, there is no next page
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
/**
 * AuditLogList
 */
type ListAuditLogs = {
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'list';
    /**
     * Details about each audit log.
     */
    items: Array<AuditLog>;
    /**
     * URL to access the next page of the project's audit logs. If not present / null, there is no next page.
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
/**
 * CollaboratorList
 */
type ListCollaborators = {
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'list';
    /**
     * Details about each object.
     */
    items: Array<Collaborator>;
    /**
     * URL to access the next page of the project's collaborators. If not present / null, there is no next page
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
/**
 * CustomerActiveEntitlementList
 *
 * List of the entitlements currently active for the customer. This property is only available in the "Get a customer" endpoint.
 */
type ListCustomerActiveEntitlements = {
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'list';
    /**
     * Details about each object.
     */
    items: Array<CustomerEntitlement>;
    /**
     * URL to access the next page of the customer's active entitlements. If not present / null, there is no next page
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
/**
 * CustomerAliasList
 */
type ListCustomerAliases = {
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'list';
    /**
     * Details about each object.
     */
    items: Array<CustomerAlias>;
    /**
     * URL to access the next page of the customer's aliases. If not present / null, there is no next page
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
/**
 * CustomerAttributeList
 */
type ListCustomerAttributes = {
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'list';
    /**
     * Details about each object.
     */
    items: Array<CustomerAttribute>;
    /**
     * URL to access the next page of the customer's aliases. If not present / null, there is no next page
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
/**
 * CustomerInvoicesList
 */
type ListCustomerInvoices = {
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'list';
    /**
     * Details about each object.
     */
    items: Array<Invoice>;
    /**
     * URL to access the next page of the customer's invoice. If not present / null, there is no next page
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
/**
 * CustomerList
 */
type ListCustomers = {
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'list';
    /**
     * Details about each object.
     */
    items: Array<Customer>;
    /**
     * URL to access the next page of the project's customers. If not present / null, there is no next page
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
/**
 * EntitlementList
 */
type ListEntitlements = {
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'list';
    /**
     * Details about each object.
     */
    items: Array<Entitlement>;
    /**
     * URL to access the next page of the project's entitlements. If not present / null, there is no next page
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
/**
 * OfferingList
 */
type ListOfferings = {
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'list';
    /**
     * Details about each object.
     */
    items: Array<Offering>;
    /**
     * URL to access the next page of the project's offerings. If not present / null, there is no next page
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
/**
 * PackageList
 */
type ListPackages = {
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'list';
    /**
     * Details about each object.
     */
    items: Array<Package>;
    /**
     * URL to access the next page of the project's packages. If not present / null, there is no next page
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
/**
 * PaywallList
 */
type ListPaywalls = {
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'list';
    /**
     * Details about each object.
     */
    items: Array<Paywall>;
    /**
     * URL to access the next page of the project's paywalls. If not present / null, there is no next page
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
/**
 * ProductList
 */
type ListProducts = {
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'list';
    /**
     * Details about each object.
     */
    items: Array<Product>;
    /**
     * URL to access the next page of the project's products. If not present / null, there is no next page
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
/**
 * ProjectList
 */
type ListProjects = {
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'list';
    /**
     * Details about each object.
     */
    items: Array<Project>;
    /**
     * URL to access the next page of the projects. If not present / null, there is no next page
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
/**
 * PublicApiKeyList
 */
type ListPublicApiKeys = {
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'list';
    /**
     * Details about each object.
     */
    items: Array<PublicApiKey>;
    /**
     * URL to access the next page of the app's public API keys. If not present / null, there is no next page
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
/**
 * PurchaseList
 */
type ListPurchases = {
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'list';
    /**
     * Details about each object.
     */
    items: Array<Purchase>;
    /**
     * URL to access the next page of the customer's purchases. If not present / null, there is no next page
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
/**
 * SubscriptionTransactionList
 */
type ListSubscriptionTransaction = {
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'list';
    /**
     * Details about each object.
     */
    items: Array<SubscriptionTransaction>;
    /**
     * URL to access the next page of the projects. If not present / null, there is no next page
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
/**
 * SubscriptionList
 */
type ListSubscriptions = {
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'list';
    /**
     * Details about each object.
     */
    items: Array<Subscription>;
    /**
     * URL to access the next page of the customer's subscriptions. If not present / null, there is no next page
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
/**
 * VirtualCurrencyList
 */
type ListVirtualCurrencies = {
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'list';
    /**
     * Details about each object.
     */
    items: Array<VirtualCurrency>;
    /**
     * URL to access the next page of the project's virtual currencies. If not present / null, there is no next page
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
/**
 * VirtualCurrenciesBalancesList
 */
type ListVirtualCurrenciesBalances = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'list';
    /**
     * Details about each object.
     */
    items: Array<VirtualCurrencyBalance>;
    /**
     * URL to access the next page of the customer's balances. If not present / null, there is no next page
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
/**
 * WebhookIntegrationList
 */
type ListWebhookIntegrations = {
    /**
     * String representing the object's type. Objects of the same type share the
     * same value.
     */
    object: 'list';
    /**
     * Webhook integrations configured for the project.
     */
    items: Array<WebhookIntegration>;
    /**
     * URL to access the next page of webhook integrations. If not present / null, there is no next page
     */
    next_page?: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
type MacAppStoreApp = {
    /**
     * Legacy Mac App Store type details
     */
    mac_app_store?: {
        /**
         * The bundle ID of the app
         */
        bundle_id: string;
    };
};
type MacAppStoreAppCreate = {
    /**
     * The name of the app
     */
    name: string;
    /**
     * The platform of the app.
     * Mac App Store is disabled by default. See [Legacy Mac Apps](https://www.revenuecat.com/docs/legacy-mac-apps) for more details.
     *
     */
    type: 'mac_app_store';
    /**
     * Mac App Store type details. Should only be used when type is mac_app_store.
     */
    mac_app_store: {
        /**
         * The bundle ID of the app
         */
        bundle_id: string;
        /**
         * The shared secret of the app
         */
        shared_secret?: string;
    };
};
type MonetaryAmount = {
    currency: Currency;
    /**
     * Total revenue generated (excluding taxes and commission)
     */
    gross: number;
    /**
     * Store commission or payment processor fees deducted from gross revenue (if any)
     */
    commission?: number;
    /**
     * Estimated taxes deducted from gross revenue
     */
    tax: number;
    /**
     * Net revenue after store commission / fees and taxes
     */
    proceeds: number;
};
type Offering = {
    /**
     * Whether the offering is active or inactive (archived). Inactive offerings are not returned by the SDK.
     */
    state: 'active' | 'inactive';
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'offering';
    /**
     * The id of the offering
     */
    id: string;
    /**
     * A custom identifier of the entitlement
     */
    lookup_key: string;
    /**
     * The display name of the offering
     */
    display_name: string;
    /**
     * Indicates if the offering is the current offering
     */
    is_current: boolean;
    /**
     * The date the offering was created at in ms since epoch
     */
    created_at: number;
    /**
     * ID of the project to which the offering belongs
     */
    project_id: string;
    metadata?: OfferingMetadata;
    /**
     * PackageList
     */
    packages?: {
        /**
         * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
         */
        object: 'list';
        /**
         * Details about each object.
         */
        items: Array<Package>;
        /**
         * URL to access the next page of the Offering's packages. If not present / null, there is no next page
         */
        next_page: string | null;
        /**
         * The URL where this list can be accessed.
         */
        url: string;
    } | null;
};
/**
 * Custom metadata of the offering
 */
type OfferingMetadata = {
    [key: string]: unknown;
} | null;
type OneTimeProduct = {
    /**
     * Indicates whether the product is consumable or not.
     */
    is_consumable: boolean | null;
} | null;
type OverviewMetric = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'overview_metric';
    /**
     * Id of the overview metric
     */
    id: string;
    /**
     * Display name of the overview metric
     */
    name: string;
    /**
     * Description of the overview metric
     */
    description: string;
    /**
     * Unit of the overview metric
     */
    unit: string;
    /**
     * Length of time during which metric data is collected in ISO 8601 format. Zero period means metric data was collected now
     */
    period: 'P0D' | 'P28D';
    /**
     * Value of the overview metric
     */
    value: number;
    /**
     * Last time the overview metric was updated in ms since epoch
     */
    last_updated_at: number | null;
    /**
     * Last time the overview metric was updated datetime in ISO 8601 format
     */
    last_updated_at_iso8601: Date | null;
};
type OverviewMetrics = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'overview_metrics';
    /**
     * Details about each overview metric.
     */
    metrics: Array<OverviewMetric>;
};
declare const Ownership: {
    readonly PURCHASED: "purchased";
    readonly FAMILY_SHARED: "family_shared";
};
type Ownership = typeof Ownership[keyof typeof Ownership];
type Package = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'package';
    /**
     * The id of the package
     */
    id: string;
    /**
     * The lookup_key of the package
     */
    lookup_key: string;
    /**
     * The display name of the package
     */
    display_name: string;
    /**
     * The position of the package within the offering
     */
    position: number | null;
    /**
     * The date the package was created at in ms since epoch
     */
    created_at: number;
    /**
     * ProductList
     */
    products?: {
        /**
         * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
         */
        object: 'list';
        /**
         * Product association
         */
        items: Array<PackageProductAssociation>;
        /**
         * URL to access the next page of the project's products. If not present / null, there is no next page
         */
        next_page: string | null;
        /**
         * The URL where this list can be accessed.
         */
        url: string;
    } | null;
};
type PackageProductAssociation = {
    product: Product;
    eligibility_criteria: EligibilityCriteria;
};
type PackageProductIdAssociation = {
    product_id: string;
    eligibility_criteria: EligibilityCriteria;
};
type PaddleApp = {
    /**
     * Paddle Billing type details
     */
    paddle?: {
        /**
         * Whether the app is tied to the sandbox environment.
         */
        paddle_is_sandbox?: boolean;
        /**
         * Paddle Server-side API key provided on the Paddle dashboard.
         */
        paddle_api_key?: string | null;
    };
};
type PaddleAppCreate = {
    /**
     * The name of the app
     */
    name: string;
    /**
     * The platform of the app.
     * Mac App Store is disabled by default. See [Legacy Mac Apps](https://www.revenuecat.com/docs/legacy-mac-apps) for more details.
     *
     */
    type: 'paddle';
    /**
     * Paddle Billing details. Should only be used when type is paddle.
     */
    paddle?: {
        /**
         * Paddle Server-side API key provided on the Paddle dashboard.
         */
        paddle_api_key?: string | null;
        /**
         * [Deprecated] Whether the app is tied to the sandbox environment.
         * This field is deprecated and will be removed in the future.
         * The environment is determined by the `paddle_api_key` format.
         *
         */
        paddle_is_sandbox?: boolean | null;
    } | null;
};
type Paywall = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'paywall';
    /**
     * The id of the paywall
     */
    id: string;
    /**
     * The name of the paywall
     */
    name: string | null;
    /**
     * The ID of the offering the paywall is for.
     */
    offering_id: string;
    /**
     * The date the paywall was created at in ms since epoch
     */
    created_at: number;
    /**
     * The date the paywall was published at in ms since epoch
     */
    published_at: number | null;
    offering?: Offering;
    components?: PaywallComponents;
};
type PaywallComponents = {
    published: PaywallComponentsVersion;
    draft: PaywallComponentsVersion;
};
/**
 * A specific version (published or draft) of a paywall's components configuration.
 */
type PaywallComponentsVersion = {
    /**
     * The revision number of this version.
     */
    revision: number | null;
    /**
     * The raw, schemaless JSON payload for paywall components configuration.
     */
    components_config: {
        [key: string]: unknown;
    } | null;
    /**
     * The default locale for the paywall.
     */
    default_locale: string | null;
    /**
     * Localized values keyed by locale code.
     */
    components_localizations: {
        [key: string]: {
            [key: string]: unknown;
        };
    };
    /**
     * Font objects used by the published paywall components. Only present on published versions.
     */
    fonts?: {
        [key: string]: unknown;
    } | null;
} | null;
type PlayStoreApp = {
    /**
     * Play Store type details
     */
    play_store?: {
        /**
         * The package name of the app
         */
        package_name: string;
    };
};
type PlayStoreAppCreate = {
    /**
     * The name of the app
     */
    name: string;
    /**
     * The platform of the app.
     * Mac App Store is disabled by default. See [Legacy Mac Apps](https://www.revenuecat.com/docs/legacy-mac-apps) for more details.
     *
     */
    type: 'play_store';
    /**
     * Play Store type details. Should only be used when type is play_store.
     */
    play_store: {
        /**
         * The package name of the app
         */
        package_name: string;
    };
};
type Product = {
    /**
     * Whether the product is active or inactive (archived).
     */
    state: 'active' | 'inactive';
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'product';
    /**
     * The id of the product
     */
    id: string;
    /**
     * The store product identifier
     */
    store_identifier: string;
    type: ProductType;
    subscription?: SubscriptionProduct;
    one_time?: OneTimeProduct;
    /**
     * The date when the product was created in ms since epoch
     */
    created_at: number;
    /**
     * The id of the app
     */
    app_id: string;
    app?: App;
    /**
     * The display name of the product
     */
    display_name: string | null;
};
/**
 * Subscription parameters for product creation. Only supported for simulated store products.
 */
type ProductSubscriptionInput = {
    duration: Duration;
} | null;
declare const ProductType: {
    readonly SUBSCRIPTION: "subscription";
    readonly ONE_TIME: "one_time";
    readonly CONSUMABLE: "consumable";
    readonly NON_CONSUMABLE: "non_consumable";
    readonly NON_RENEWING_SUBSCRIPTION: "non_renewing_subscription";
};
type ProductType = typeof ProductType[keyof typeof ProductType];
/**
 * ProductsFromEntitlementList
 */
type ProductsFromEntitlement = {
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'list';
    /**
     * Details about each object.
     */
    items: Array<Product>;
    /**
     * URL to access the next page of the entitlement's products. If not present / null, there is no next page
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
/**
 * ProductsFromPackageList
 */
type ProductsFromPackage = {
    /**
     * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
     */
    object: 'list';
    /**
     * Details about each object.
     */
    items: Array<PackageProductAssociation>;
    /**
     * URL to access the next page of the entitlement's products. If not present / null, there is no next page
     */
    next_page: string | null;
    /**
     * The URL where this list can be accessed.
     */
    url: string;
};
type Project = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'project';
    /**
     * The id of the project
     */
    id: string;
    /**
     * The name of the project
     */
    name: string;
    /**
     * The date when the project was created in ms since epoch
     */
    created_at: number;
    /**
     * The URL of the project's icon (small size)
     */
    icon_url?: string | null;
    /**
     * The URL of the project's icon (large size)
     */
    icon_url_large?: string | null;
};
type ProjectCreate = {
    /**
     * The name of the project
     */
    name: string;
};
type PublicApiKey = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'public_api_key';
    /**
     * The ID of the public API key
     */
    id: string;
    /**
     * The value of the public API key
     */
    key: string;
    /**
     * The environment the public API key is for
     */
    environment: 'production' | 'sandbox';
    /**
     * The ID of the app the public API key is for
     */
    app_id: string;
    /**
     * The date when the public API key was created in ms since epoch
     */
    created_at: number;
};
type Purchase = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'purchase';
    /**
     * The id of the purchase
     */
    id: string;
    /**
     * The id of the customer
     */
    customer_id: string;
    /**
     * The ID of the original customer
     */
    original_customer_id: string;
    /**
     * The ID of the product that was purchased
     */
    product_id: string;
    /**
     * The date when the purchase was made in ms since epoch
     */
    purchased_at: number;
    /**
     * The revenue generated by the purchase in USD
     */
    revenue_in_usd: MonetaryAmount;
    /**
     * The quantity of the product purchased in one transaction
     */
    quantity: number;
    /**
     * The status of a purchase
     */
    status: 'owned' | 'refunded';
    /**
     * The ID of the offering the customer saw when they did the purchase
     */
    presented_offering_id: string | null;
    /**
     * EntitlementList
     */
    entitlements: {
        /**
         * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
         */
        object: 'list';
        /**
         * Details about each object.
         */
        items: Array<Entitlement>;
        /**
         * URL to access the next page of the customer's entitlements. If not present / null, there is no next page
         */
        next_page: string | null;
        /**
         * The URL where this list can be accessed.
         */
        url: string;
    };
    environment: Environment;
    /**
     * Store the purchase belongs to
     */
    store: 'amazon' | 'app_store' | 'mac_app_store' | 'play_store' | 'promotional' | 'stripe' | 'rc_billing';
    /**
     * The store purchase identifier
     */
    store_purchase_identifier: string;
    /**
     * Ownership of the purchase
     */
    ownership: Ownership;
    country?: Country;
};
type RcBillingApp = {
    /**
     * Revenue Cat Billing Store type details
     */
    rc_billing?: {
        /**
         * Stripe account connected to your RevenueCat account.
         */
        stripe_account_id?: string | null;
        /**
         * The company name.  This field is deprecated. Please, use `app_name` instead.
         *
         * @deprecated
         */
        seller_company_name: string;
        /**
         * Shown in checkout, emails, and receipts sent to customers.
         */
        app_name?: string;
        /**
         * The company support email. This field is deprecated. Please, use `support_email` instead.
         *
         * @deprecated
         */
        seller_company_support_email?: string | null;
        /**
         * Used as the `reply to` address in all emails sent to customers, to allow them to receive support.
         */
        support_email?: string | null;
        default_currency: RcBillingCurrency;
    };
};
type RcBillingAppCreate = {
    /**
     * The name of the app
     */
    name: string;
    /**
     * The platform of the app.
     * Mac App Store is disabled by default. See [Legacy Mac Apps](https://www.revenuecat.com/docs/legacy-mac-apps) for more details.
     *
     */
    type: 'rc_billing';
    /**
     * Revenue Cat Billing Store type details
     */
    rc_billing?: {
        /**
         * It needs to be connected to your RevenueCat account. It can be omitted if you only have a single Stripe account connected to your RevenueCat account.
         */
        stripe_account_id?: string | null;
        /**
         * Shown in checkout, emails, and receipts sent to customers.
         */
        app_name: string;
        /**
         * Used as the `reply to` address in all emails sent to customers, to allow them to receive support.  If you leave this field blank, your RevenueCat account email address will be used.
         */
        support_email?: string | null;
        default_currency?: RcBillingCurrency;
    } | null;
};
/**
 * ISO 4217 currency code
 */
declare const RcBillingCurrency: {
    readonly USD: "USD";
    readonly EUR: "EUR";
    readonly JPY: "JPY";
    readonly GBP: "GBP";
    readonly AUD: "AUD";
    readonly CAD: "CAD";
    readonly BRL: "BRL";
    readonly KRW: "KRW";
    readonly CNY: "CNY";
    readonly MXN: "MXN";
    readonly SEK: "SEK";
    readonly PLN: "PLN";
    readonly MYR: "MYR";
    readonly PHP: "PHP";
    readonly CHF: "CHF";
    readonly SAR: "SAR";
    readonly TWD: "TWD";
    readonly NOK: "NOK";
    readonly DKK: "DKK";
    readonly THB: "THB";
    readonly NZD: "NZD";
    readonly SGD: "SGD";
    readonly HKD: "HKD";
    readonly CZK: "CZK";
    readonly AED: "AED";
    readonly CLP: "CLP";
    readonly COP: "COP";
    readonly CRC: "CRC";
    readonly GEL: "GEL";
    readonly HUF: "HUF";
    readonly IDR: "IDR";
    readonly ILS: "ILS";
    readonly IQD: "IQD";
    readonly JOD: "JOD";
    readonly KES: "KES";
    readonly KZT: "KZT";
    readonly MAD: "MAD";
    readonly PEN: "PEN";
    readonly QAR: "QAR";
    readonly RON: "RON";
    readonly RSD: "RSD";
    readonly TZS: "TZS";
    readonly VND: "VND";
    readonly ZAR: "ZAR";
    readonly TRY: "TRY";
    readonly UAH: "UAH";
};
/**
 * ISO 4217 currency code
 */
type RcBillingCurrency = typeof RcBillingCurrency[keyof typeof RcBillingCurrency];
type RokuApp = {
    /**
     * Roku Channel Store type details
     */
    roku?: {
        /**
         * Channel ID provided on the Roku Channel page.
         */
        roku_channel_id?: string | null;
        /**
         * Channel name that is displayed on the Roku Channel page.
         */
        roku_channel_name?: string | null;
    };
};
type RokuAppCreate = {
    /**
     * The name of the app
     */
    name: string;
    /**
     * The platform of the app.
     * Mac App Store is disabled by default. See [Legacy Mac Apps](https://www.revenuecat.com/docs/legacy-mac-apps) for more details.
     *
     */
    type: 'roku';
    /**
     * Roku Channel Store details. Should only be used when type is roku.
     */
    roku?: {
        /**
         * Roku Pay API key provided on the Roku Pay Web Services page.
         */
        roku_api_key?: string | null;
        /**
         * Channel ID provided on the Roku Channel page.
         */
        roku_channel_id?: string | null;
        /**
         * Channel name that is displayed on the Roku Channel page.
         */
        roku_channel_name?: string | null;
    } | null;
};
/**
 * Contents of a generated StoreKit config file for an app
 */
type StoreKitConfigFile = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'store_kit_config_file';
    /**
     * Contents of the StoreKit config file
     */
    contents: {
        [key: string]: unknown;
    };
};
type StoreProduct = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'store_product';
    /**
     * The unique identifier of the product in the store (e.g., App Store Connect product ID)
     */
    id: string;
    /**
     * The name of the store product
     */
    name?: string | null;
    /**
     * The product identifier used in the store
     */
    product_identifier: string;
};
type StripeApp = {
    /**
     * Stripe type details
     */
    stripe?: {
        /**
         * Stripe account connected to your RevenueCat account.
         */
        stripe_account_id?: string | null;
    };
};
type StripeAppCreate = {
    /**
     * The name of the app
     */
    name: string;
    /**
     * The platform of the app.
     * Mac App Store is disabled by default. See [Legacy Mac Apps](https://www.revenuecat.com/docs/legacy-mac-apps) for more details.
     *
     */
    type: 'stripe';
    /**
     * Stripe type details. Should only be used when type is stripe.
     */
    stripe?: {
        /**
         * It needs to be connected to your RevenueCat account. It can be omitted if you only have a single Stripe account connected to your RevenueCat account.
         */
        stripe_account_id?: string | null;
    };
};
type Subscription = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'subscription';
    /**
     * The ID of the subscription (generated by RevenueCat)
     */
    id: string;
    /**
     * The ID of the customer
     */
    customer_id: string;
    /**
     * The ID of the original customer. Relevant for subscriptions that were transferred from one customer to another
     */
    original_customer_id: string;
    /**
     * The RevenueCat ID of the product that the customer is subscribed to. Exists for all store types except for promotional.
     */
    product_id: string | null;
    /**
     * The date when the subscription originally started in ms since epoch
     */
    starts_at: number;
    /**
     * The date when the subscription billing period started in ms since epoch
     */
    current_period_starts_at: number;
    /**
     * The date when the subscription billing period is expected to end in ms since epoch. Can be null if the subscription is paused until an indefinite date.
     */
    current_period_ends_at: number | null;
    /**
     * The date when the latest subscription billing period is expected to end in ms since epoch. It will only be different from `current_period_ends_at` if `auto_renewal_status` is `has_already_renewed`, in which case it indicates the end of the next billing period. Can be null if the subscription is paused until an indefinite date.
     */
    ends_at: number | null;
    /**
     * Determines whether the customer should currently be provided access to the entitlements associated with the subscription
     */
    gives_access: boolean;
    /**
     * Determines whether there is a pending payment associated with the subscription
     */
    pending_payment: boolean;
    /**
     * The auto renewal status of a subscription.<br><br>Possible values:<br>• `will_renew`: the subscription is currently set to automatically renew<br>• `will_not_renew`: the subscription is currently set to expire at the end of the period<br>• `will_change_product`: the subscription is currently set to change product at the end of the period (which might start a new subscription)<br>• `will_pause`: the subscription is currently set to pause at the end of the current period<br>• `requires_price_increase_consent`: the subscription will expire at the end of the current period unless the customer consents to the price increase<br>• `has_already_renewed`: the customer has already been charged for the upcoming renewal (so the renewal will take place even if the customer opts out of auto-renewal before the end of the period)
     *
     */
    auto_renewal_status: 'will_renew' | 'will_not_renew' | 'will_change_product' | 'will_pause' | 'requires_price_increase_consent' | 'has_already_renewed';
    /**
     * The status of a subscription. Please note that additional states might be added in the future. To determine whether or not a subscription currently provides access to any associated entitlements, use the _gives_access_ field.<br><br>Possible values:<br>• `trialing`: the subscription is in a free trial period<br>• `active`: the subscription is active, in a paid period<br>• `expired`: the subscription is expired and no longer active<br>• `in_grace_period`: the subscription is past its regular expiry date and experienced a billing issue, but is currently still in an access-granting grace period<br>• `in_billing_retry`: the subscription has experienced a billing issue. Billing is being retried, access is suspended.-paused: the subscription is currently paused and should not provide access.<br>• `unknown`: the subscription is in an unknown state. Refer to the _gives_access_ field to determine whether or not to grant access.<br>• `incomplete`: the subscription is in an incomplete state, maybe due to incorrect billing details or because it's scheduled to start in the future.
     *
     */
    status: 'trialing' | 'active' | 'expired' | 'in_grace_period' | 'in_billing_retry' | 'paused' | 'unknown' | 'incomplete';
    /**
     * Total revenue generated by a subscription in USD
     */
    total_revenue_in_usd: MonetaryAmount;
    /**
     * The ID of the offering the customer saw when purchasing the subscription
     */
    presented_offering_id: string | null;
    /**
     * EntitlementList
     */
    entitlements: {
        /**
         * String representing the object's type. Objects of the same type share the same value. Always has the value `list`.
         */
        object: 'list';
        /**
         * Details about each object.
         */
        items: Array<Entitlement>;
        /**
         * URL to access the next page of the customer's entitlements. If not present / null, there is no next page
         */
        next_page: string | null;
        /**
         * The URL where this list can be accessed.
         */
        url: string;
    };
    /**
     * The store environment
     */
    environment: Environment;
    /**
     * Store the subscription belongs to
     */
    store: 'amazon' | 'app_store' | 'mac_app_store' | 'play_store' | 'promotional' | 'stripe' | 'rc_billing';
    /**
     * The subscription identifier as per the store (e.g, for Apple App Store, the `transaction_id` of the latest transaction of the subscription, or for Google Play Store, the Order ID of the last renewal of the subscription)
     */
    store_subscription_identifier: string;
    /**
     * Ownership of the subscription
     */
    ownership: Ownership;
    /**
     * Indicates pending product changes. Present if the `auto_renewal_status` is `will_change_product`.
     */
    pending_changes?: {
        product?: Product;
    } | null;
    country?: Country;
    /**
     * The URL to manage the subscription
     */
    management_url: string | null;
};
type SubscriptionProduct = {
    /**
     * The duration of the subscription in ISO-8601 standard
     */
    duration: string | null;
    /**
     * The duration of the subscription's grace period in ISO-8601 standard
     */
    grace_period_duration: string | null;
    /**
     * The duration of the subscription's trial period in ISO-8601 standard
     */
    trial_duration: string | null;
} | null;
type SubscriptionTransaction = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'subscription_transaction';
    /**
     * The ID of the subscription transaction in the store
     */
    id: string;
    /**
     * The date of the transaction in ms since epoch
     */
    purchased_at: number;
    /**
     * The store identifier of the purchased product
     */
    product_store_identifier?: string;
    /**
     * The expiration date of the transaction in ms since epoch
     */
    expiration_date?: number | null;
    /**
     * The effective expiration date of the transaction in ms since epoch, including potential grace period
     */
    effective_expiration_date?: number | null;
};
/**
 * TransferResult
 */
type Transfer = {
    source_customer: Customer;
    target_customer: Customer;
};
type UpdateWebhookIntegrationInput = {
    /**
     * The display name of the webhook integration
     */
    name?: string;
    /**
     * The URL RevenueCat will send webhook notifications to
     */
    url?: string;
    /**
     * Optional authorization header that will be sent with webhook notifications
     */
    authorization_header?: string | null;
    /**
     * The environment the webhook integration is configured for
     */
    environment?: 'production' | 'sandbox' | null;
    /**
     * Event types that will trigger the webhook
     */
    event_types?: Array<WebhookEventType> | null;
    /**
     * The ID of the app the webhook integration is scoped to
     */
    app_id?: string | null;
};
type VirtualCurrency = {
    /**
     * Whether the virtual currency is active or inactive (archived).
     */
    state: 'active' | 'inactive';
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'virtual_currency';
    /**
     * ID of the project to which the virtual currency belongs
     */
    project_id: string;
    /**
     * The unique code for this virtual currency
     */
    code: string;
    /**
     * The display name of the virtual currency
     */
    name: string;
    /**
     * The date the virtual currency was created at in ms since epoch
     */
    created_at: number;
    /**
     * Description of the virtual currency
     */
    description?: string | null;
    /**
     * The grants that define how products grant this virtual currency
     */
    product_grants?: Array<VirtualCurrencyProductGrant> | null;
};
/**
 * VirtualCurrencyBalance
 */
type VirtualCurrencyBalance = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'virtual_currency_balance';
    /**
     * The code of the virtual currency.
     */
    currency_code: string;
    /**
     * The balance of the virtual currency.
     */
    balance: number;
    /**
     * The description of the virtual currency.
     */
    description?: string;
    /**
     * The name of the virtual currency.
     */
    name?: string;
};
type VirtualCurrencyProductGrant = {
    /**
     * String representing the object's type. Objects of the same type share the same value.
     */
    object: 'virtual_currency.product_grant';
    /**
     * The list of product IDs that grant this virtual currency
     */
    product_ids: Array<string>;
    /**
     * The amount of virtual currency granted
     */
    amount: number;
    /**
     * The amount of virtual currency granted during trial period
     */
    trial_amount: number;
    /**
     * Whether the grant expires at the end of the subscription cycle
     */
    expire_at_cycle_end: boolean;
};
type VirtualCurrencyProductGrantInput = {
    /**
     * The list of product IDs that grant this virtual currency
     */
    product_ids: Array<string>;
    /**
     * The amount of virtual currency granted
     */
    amount: number;
    /**
     * The amount of virtual currency granted during trial period
     */
    trial_amount?: number | null;
    /**
     * Whether the grant expires at the end of the subscription cycle
     */
    expire_at_cycle_end?: boolean | null;
};
/**
 * The type of event that triggers the webhook
 */
declare const WebhookEventType: {
    readonly INITIAL_PURCHASE: "initial_purchase";
    readonly RENEWAL: "renewal";
    readonly PRODUCT_CHANGE: "product_change";
    readonly CANCELLATION: "cancellation";
    readonly BILLING_ISSUE: "billing_issue";
    readonly NON_RENEWING_PURCHASE: "non_renewing_purchase";
    readonly UNCANCELLATION: "uncancellation";
    readonly TRANSFER: "transfer";
    readonly SUBSCRIPTION_PAUSED: "subscription_paused";
    readonly EXPIRATION: "expiration";
    readonly SUBSCRIPTION_EXTENDED: "subscription_extended";
    readonly INVOICE_ISSUANCE: "invoice_issuance";
    readonly TEMPORARY_ENTITLEMENT_GRANT: "temporary_entitlement_grant";
    readonly REFUND_REVERSED: "refund_reversed";
    readonly VIRTUAL_CURRENCY_TRANSACTION: "virtual_currency_transaction";
};
/**
 * The type of event that triggers the webhook
 */
type WebhookEventType = typeof WebhookEventType[keyof typeof WebhookEventType];
type WebhookIntegration = {
    /**
     * String representing the object's type. Objects of the same type share the
     * same value.
     */
    object: 'webhook_integration';
    /**
     * The ID of the webhook integration
     */
    id: string;
    /**
     * The ID of the project the webhook integration belongs to
     */
    project_id: string;
    /**
     * The display name of the webhook integration
     */
    name: string;
    /**
     * The URL RevenueCat will send webhook notifications to
     */
    url: string;
    /**
     * The environment the webhook integration is configured for. Only events for the selected environment will be sent.
     */
    environment: 'production' | 'sandbox' | null;
    /**
     * Event types that will trigger the webhook. Only events for the selected event types will be sent.
     */
    event_types?: Array<string> | null;
    /**
     * The ID of the app the webhook integration is scoped to. If not provided, the webhook integration will be scoped to all apps in the project.
     */
    app_id: string | null;
    /**
     * The timestamp in ms since epoch when the webhook integration was created
     */
    created_at: number;
};
type ListPaywallsData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
    };
    query?: {
        starting_after?: string;
        limit?: number;
        /**
         * Specifies which fields in the response should be expanded.
         * Accepted values are: `items.offering` (requires `project_configuration:offerings:read` permission).
         */
        expand?: Array<'items.offering'>;
    };
    url: '/projects/{project_id}/paywalls';
};
type ListPaywallsErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListPaywallsError = ListPaywallsErrors[keyof ListPaywallsErrors];
type ListPaywallsResponses = {
    /**
     * Success
     */
    200: ListPaywalls;
};
type ListPaywallsResponse = ListPaywallsResponses[keyof ListPaywallsResponses];
type CreatePaywallData = {
    body: {
        /**
         * The ID of the offering the paywall will be created for.
         *
         */
        offering_id: string;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/paywalls';
};
type CreatePaywallErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type CreatePaywallError = CreatePaywallErrors[keyof CreatePaywallErrors];
type CreatePaywallResponses = {
    /**
     * Success. The paywall was created
     */
    201: Paywall;
};
type CreatePaywallResponse = CreatePaywallResponses[keyof CreatePaywallResponses];
type DeletePaywallData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the paywall
         */
        paywall_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/paywalls/{paywall_id}';
};
type DeletePaywallErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type DeletePaywallError = DeletePaywallErrors[keyof DeletePaywallErrors];
type DeletePaywallResponses = {
    /**
     * Success
     */
    200: DeletedObject;
};
type DeletePaywallResponse = DeletePaywallResponses[keyof DeletePaywallResponses];
type GetPaywallData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the paywall
         */
        paywall_id: string;
    };
    query?: {
        /**
         * Specifies which fields in the response should be expanded.
         * Accepted values are: `offering` (requires `project_configuration:offerings:read` permission), `components` (requires `project_configuration:offerings:read` permission).
         */
        expand?: Array<'offering' | 'components'>;
    };
    url: '/projects/{project_id}/paywalls/{paywall_id}';
};
type GetPaywallErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetPaywallError = GetPaywallErrors[keyof GetPaywallErrors];
type GetPaywallResponses = {
    /**
     * Success
     */
    200: Paywall;
};
type GetPaywallResponse = GetPaywallResponses[keyof GetPaywallResponses];
type ListAppPublicApiKeysData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the app
         */
        app_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/apps/{app_id}/public_api_keys';
};
type ListAppPublicApiKeysErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListAppPublicApiKeysError = ListAppPublicApiKeysErrors[keyof ListAppPublicApiKeysErrors];
type ListAppPublicApiKeysResponses = {
    /**
     * Success
     */
    200: ListPublicApiKeys;
};
type ListAppPublicApiKeysResponse = ListAppPublicApiKeysResponses[keyof ListAppPublicApiKeysResponses];
type ListProjectsData = {
    body?: never;
    path?: never;
    query?: {
        starting_after?: string;
        limit?: number;
    };
    url: '/projects';
};
type ListProjectsErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListProjectsError = ListProjectsErrors[keyof ListProjectsErrors];
type ListProjectsResponses = {
    /**
     * Success
     */
    200: ListProjects;
};
type ListProjectsResponse = ListProjectsResponses[keyof ListProjectsResponses];
type CreateProjectData = {
    body: ProjectCreate;
    path?: never;
    query?: never;
    url: '/projects';
};
type CreateProjectErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type CreateProjectError = CreateProjectErrors[keyof CreateProjectErrors];
type CreateProjectResponses = {
    /**
     * Success
     */
    200: Project;
};
type CreateProjectResponse = CreateProjectResponses[keyof CreateProjectResponses];
type ListAppsData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
    };
    query?: {
        starting_after?: string;
        limit?: number;
    };
    url: '/projects/{project_id}/apps';
};
type ListAppsErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListAppsError = ListAppsErrors[keyof ListAppsErrors];
type ListAppsResponses = {
    /**
     * Success
     */
    200: ListApps;
};
type ListAppsResponse = ListAppsResponses[keyof ListAppsResponses];
type CreateAppData = {
    body: AppCreate;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/apps';
};
type CreateAppErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type CreateAppError = CreateAppErrors[keyof CreateAppErrors];
type CreateAppResponses = {
    /**
     * Success. The app was created
     */
    201: App;
};
type CreateAppResponse = CreateAppResponses[keyof CreateAppResponses];
type DeleteAppData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the app
         */
        app_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/apps/{app_id}';
};
type DeleteAppErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type DeleteAppError = DeleteAppErrors[keyof DeleteAppErrors];
type DeleteAppResponses = {
    /**
     * Success
     */
    200: DeletedObject;
};
type DeleteAppResponse = DeleteAppResponses[keyof DeleteAppResponses];
type GetAppData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the app
         */
        app_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/apps/{app_id}';
};
type GetAppErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetAppError = GetAppErrors[keyof GetAppErrors];
type GetAppResponses = {
    /**
     * Success
     */
    200: App;
};
type GetAppResponse = GetAppResponses[keyof GetAppResponses];
type UpdateAppData = {
    body: {
        /**
         * The name of the app
         */
        name?: string;
        /**
         * Amazon type details. Should only be used when type is amazon.
         */
        amazon?: {
            /**
             * The package name of the app
             */
            package_name?: string;
            /**
             * Your Amazon Developer Identity Shared Key
             */
            shared_secret?: string | null;
        };
        /**
         * App Store type details. Should only be used when type is app_store.
         */
        app_store?: {
            /**
             * The bundle ID of the app
             */
            bundle_id?: string;
            /**
             * The shared secret of the app
             */
            shared_secret?: string | null;
            /**
             * PKCS
             */
            subscription_private_key?: string;
            /**
             * In App Key id. The ID of the downloaded in app key. You can get it from App Store Connect
             */
            subscription_key_id?: string;
            /**
             * The key Issuer id. See instructions on how to obtain this in https://www.revenuecat.com/docs/in-app-purchase-key-configuration#3-providing-the-issuer-id-to-revenuecat
             */
            subscription_key_issuer?: string;
            /**
             * App Store Connect API Key downloaded from App Store Connect in PEM format. Copy the contents of the file in this field. This is optional and used for advanced features like product imports.
             */
            app_store_connect_api_key?: string;
            /**
             * App Store Connect API Key ID. The ID of the downloaded API key. You can get it from App Store Connect.
             */
            app_store_connect_api_key_id?: string;
            /**
             * App Store Connect API Key Issuer ID.
             */
            app_store_connect_api_key_issuer?: string;
            /**
             * Your vendor number from App Store Connect. Required for some features like financial reports.
             */
            app_store_connect_vendor_number?: string;
        };
        /**
         * Legacy Mac App Store type details. Should only be used when type is mac_app_store.
         */
        mac_app_store?: {
            /**
             * The bundle ID of the app
             */
            bundle_id?: string;
            /**
             * The shared secret of the app
             */
            shared_secret?: string | null;
        };
        /**
         * Play Store type details. Should only be used when type is play_store.
         */
        play_store?: {
            /**
             * The package name of the app
             */
            package_name: string;
        };
        /**
         * Stripe type details. Should only be used when type is stripe.
         */
        stripe?: {
            /**
             * It needs to be connected to your RevenueCat account. It can be omitted if you only have a single Stripe account connected to your RevenueCat account.
             */
            stripe_account_id?: string;
        };
        /**
         * Web Billing type details. Should only be used when type is rc_billing.
         */
        rc_billing?: {
            /**
             * It needs to be connected to your RevenueCat account. It can be omitted if you only have a single Stripe account connected to your RevenueCat account.
             */
            stripe_account_id?: string | null;
            /**
             * Shown in checkout, emails, and receipts sent to customers.
             */
            app_name?: string | null;
            /**
             * Used as the `reply to` address in all emails sent to customers, to allow them to receive support. If you leave this field blank, your RevenueCat account email address will be used.
             */
            support_email?: string | null;
            default_currency?: RcBillingCurrency;
        };
        /**
         * Roku Channel Store type details. Should only be used when type is roku.
         */
        roku?: {
            /**
             * Roku Pay API key provided on the Roku Pay Web Services page.
             */
            roku_api_key?: string | null;
            /**
             * Channel ID provided on the Roku Channel page.
             */
            roku_channel_id?: string | null;
            /**
             * Channel name that is displayed on the Roku Channel page.
             */
            roku_channel_name?: string | null;
        };
        /**
         * Paddle Billing type details. Should only be used when type is paddle.
         */
        paddle?: {
            /**
             * Paddle Server-side API key provided on the Paddle dashboard.
             */
            paddle_api_key?: string | null;
            /**
             * Whether the app is tied to the sandbox environment.
             */
            paddle_is_sandbox?: boolean;
        };
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the app
         */
        app_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/apps/{app_id}';
};
type UpdateAppErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type UpdateAppError = UpdateAppErrors[keyof UpdateAppErrors];
type UpdateAppResponses = {
    /**
     * Success. The app was updated
     */
    200: App;
};
type UpdateAppResponse = UpdateAppResponses[keyof UpdateAppResponses];
type GetAppStorekitConfigData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the app
         */
        app_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/apps/{app_id}/store_kit_config';
};
type GetAppStorekitConfigErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetAppStorekitConfigError = GetAppStorekitConfigErrors[keyof GetAppStorekitConfigErrors];
type GetAppStorekitConfigResponses = {
    /**
     * Success
     */
    200: StoreKitConfigFile;
};
type GetAppStorekitConfigResponse = GetAppStorekitConfigResponses[keyof GetAppStorekitConfigResponses];
type ListAuditLogsData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
    };
    query?: {
        /**
         * Cursor for pagination. Returns audit logs after the specified audit log ID, using descending order by audit log ID.
         */
        starting_after?: string;
        /**
         * Start date for the data range (ISO 8601 format)
         */
        start_date?: Date;
        /**
         * End date for the data range (ISO 8601 format)
         */
        end_date?: Date;
        limit?: number;
    };
    url: '/projects/{project_id}/audit_logs';
};
type ListAuditLogsErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListAuditLogsError = ListAuditLogsErrors[keyof ListAuditLogsErrors];
type ListAuditLogsResponses = {
    /**
     * Success
     */
    200: ListAuditLogs;
};
type ListAuditLogsResponse = ListAuditLogsResponses[keyof ListAuditLogsResponses];
type ListCollaboratorsData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
    };
    query?: {
        starting_after?: string;
        limit?: number;
    };
    url: '/projects/{project_id}/collaborators';
};
type ListCollaboratorsErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListCollaboratorsError = ListCollaboratorsErrors[keyof ListCollaboratorsErrors];
type ListCollaboratorsResponses = {
    /**
     * Success
     */
    200: ListCollaborators;
};
type ListCollaboratorsResponse = ListCollaboratorsResponses[keyof ListCollaboratorsResponses];
type ListCustomersData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
    };
    query?: {
        starting_after?: string;
        limit?: number;
        /**
         * Search term. Currently, only searching by email is supported (searching for exact matches in the $email attribute).
         */
        search?: string;
    };
    url: '/projects/{project_id}/customers';
};
type ListCustomersErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListCustomersError = ListCustomersErrors[keyof ListCustomersErrors];
type ListCustomersResponses = {
    /**
     * Success
     */
    200: ListCustomers;
};
type ListCustomersResponse = ListCustomersResponses[keyof ListCustomersResponses];
type CreateCustomerData = {
    body: {
        /**
         * The ID of the customer
         */
        id: string;
        attributes?: Array<{
            /**
             * The name of the attribute
             */
            name: CustomerAttributeReservedName | CustomerAttributeCustomName;
            /**
             * The value of the attribute
             */
            value: string;
        }>;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/customers';
};
type CreateCustomerErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type CreateCustomerError = CreateCustomerErrors[keyof CreateCustomerErrors];
type CreateCustomerResponses = {
    /**
     * Success. The customer was created
     */
    201: Customer;
};
type CreateCustomerResponse = CreateCustomerResponses[keyof CreateCustomerResponses];
type DeleteCustomerData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the customer
         */
        customer_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/customers/{customer_id}';
};
type DeleteCustomerErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type DeleteCustomerError = DeleteCustomerErrors[keyof DeleteCustomerErrors];
type DeleteCustomerResponses = {
    /**
     * Success
     */
    200: DeletedObject;
};
type DeleteCustomerResponse = DeleteCustomerResponses[keyof DeleteCustomerResponses];
type GetCustomerData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the customer
         */
        customer_id: string;
    };
    query?: {
        /**
         * Specifies which fields in the response should be expanded.
         * Accepted values are: `attributes` (requires `customer_information:customers:read` permission).
         */
        expand?: Array<'attributes'>;
    };
    url: '/projects/{project_id}/customers/{customer_id}';
};
type GetCustomerErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetCustomerError = GetCustomerErrors[keyof GetCustomerErrors];
type GetCustomerResponses = {
    /**
     * Success
     */
    200: Customer;
};
type GetCustomerResponse = GetCustomerResponses[keyof GetCustomerResponses];
type TransferCustomerDataData = {
    body: {
        /**
         * The ID of the customer to whom the subscriptions and one-time purchases will be transferred.
         */
        target_customer_id: string;
        /**
         * Optional. The IDs of the apps to filter the transfer by. When specified, only purchases and subscriptions associated with these apps will be transferred.
         */
        app_ids?: Array<string> | null;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the customer
         */
        customer_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/customers/{customer_id}/actions/transfer';
};
type TransferCustomerDataErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type TransferCustomerDataError = TransferCustomerDataErrors[keyof TransferCustomerDataErrors];
type TransferCustomerDataResponses = {
    /**
     * Success
     */
    200: Transfer;
};
type TransferCustomerDataResponse = TransferCustomerDataResponses[keyof TransferCustomerDataResponses];
type GrantCustomerEntitlementData = {
    body: {
        /**
         * The ID of the entitlement to grant to the customer.
         */
        entitlement_id: string;
        /**
         * The date after which the access to the entitlement expires in ms since epoch.
         */
        expires_at: number;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the customer
         */
        customer_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/customers/{customer_id}/actions/grant_entitlement';
};
type GrantCustomerEntitlementErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GrantCustomerEntitlementError = GrantCustomerEntitlementErrors[keyof GrantCustomerEntitlementErrors];
type GrantCustomerEntitlementResponses = {
    /**
     * Entitlement granted successfully
     */
    201: Customer;
};
type GrantCustomerEntitlementResponse = GrantCustomerEntitlementResponses[keyof GrantCustomerEntitlementResponses];
type RevokeCustomerGrantedEntitlementData = {
    body: {
        /**
         * The ID of the granted entitlement to revoke from the customer.
         */
        entitlement_id: string;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the customer
         */
        customer_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/customers/{customer_id}/actions/revoke_granted_entitlement';
};
type RevokeCustomerGrantedEntitlementErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type RevokeCustomerGrantedEntitlementError = RevokeCustomerGrantedEntitlementErrors[keyof RevokeCustomerGrantedEntitlementErrors];
type RevokeCustomerGrantedEntitlementResponses = {
    /**
     * Entitlement revoked successfully
     */
    200: Customer;
};
type RevokeCustomerGrantedEntitlementResponse = RevokeCustomerGrantedEntitlementResponses[keyof RevokeCustomerGrantedEntitlementResponses];
type AssignCustomerOfferingData = {
    body: {
        /**
         * The ID of the offering to assign to the customer. Set to null to clear any existing override.
         */
        offering_id: string | null;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the customer
         */
        customer_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/customers/{customer_id}/actions/assign_offering';
};
type AssignCustomerOfferingErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type AssignCustomerOfferingError = AssignCustomerOfferingErrors[keyof AssignCustomerOfferingErrors];
type AssignCustomerOfferingResponses = {
    /**
     * Offering assigned successfully
     */
    200: unknown;
};
type ListWebhookIntegrationsData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
    };
    query?: {
        starting_after?: string;
        limit?: number;
    };
    url: '/projects/{project_id}/integrations/webhooks';
};
type ListWebhookIntegrationsErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListWebhookIntegrationsError = ListWebhookIntegrationsErrors[keyof ListWebhookIntegrationsErrors];
type ListWebhookIntegrationsResponses = {
    /**
     * Success
     */
    200: ListWebhookIntegrations;
};
type ListWebhookIntegrationsResponse = ListWebhookIntegrationsResponses[keyof ListWebhookIntegrationsResponses];
type CreateWebhookIntegrationData = {
    body: CreateWebhookIntegrationInput;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/integrations/webhooks';
};
type CreateWebhookIntegrationErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type CreateWebhookIntegrationError = CreateWebhookIntegrationErrors[keyof CreateWebhookIntegrationErrors];
type CreateWebhookIntegrationResponses = {
    /**
     * Webhook integration created
     */
    201: WebhookIntegration;
};
type CreateWebhookIntegrationResponse = CreateWebhookIntegrationResponses[keyof CreateWebhookIntegrationResponses];
type DeleteWebhookIntegrationData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * The ID of the webhook integration
         */
        webhook_integration_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/integrations/webhooks/{webhook_integration_id}';
};
type DeleteWebhookIntegrationErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type DeleteWebhookIntegrationError = DeleteWebhookIntegrationErrors[keyof DeleteWebhookIntegrationErrors];
type DeleteWebhookIntegrationResponses = {
    /**
     * Webhook integration deleted
     */
    200: DeletedObject;
};
type DeleteWebhookIntegrationResponse = DeleteWebhookIntegrationResponses[keyof DeleteWebhookIntegrationResponses];
type GetWebhookIntegrationData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * The ID of the webhook integration
         */
        webhook_integration_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/integrations/webhooks/{webhook_integration_id}';
};
type GetWebhookIntegrationErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetWebhookIntegrationError = GetWebhookIntegrationErrors[keyof GetWebhookIntegrationErrors];
type GetWebhookIntegrationResponses = {
    /**
     * Success
     */
    200: WebhookIntegration;
};
type GetWebhookIntegrationResponse = GetWebhookIntegrationResponses[keyof GetWebhookIntegrationResponses];
type UpdateWebhookIntegrationData = {
    body: UpdateWebhookIntegrationInput;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * The ID of the webhook integration
         */
        webhook_integration_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/integrations/webhooks/{webhook_integration_id}';
};
type UpdateWebhookIntegrationErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type UpdateWebhookIntegrationError = UpdateWebhookIntegrationErrors[keyof UpdateWebhookIntegrationErrors];
type UpdateWebhookIntegrationResponses = {
    /**
     * Webhook integration updated
     */
    200: WebhookIntegration;
};
type UpdateWebhookIntegrationResponse = UpdateWebhookIntegrationResponses[keyof UpdateWebhookIntegrationResponses];
type DeleteProductData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the product
         */
        product_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/products/{product_id}';
};
type DeleteProductErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type DeleteProductError = DeleteProductErrors[keyof DeleteProductErrors];
type DeleteProductResponses = {
    /**
     * Success
     */
    200: DeletedObject;
};
type DeleteProductResponse = DeleteProductResponses[keyof DeleteProductResponses];
type GetProductData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the product
         */
        product_id: string;
    };
    query?: {
        /**
         * Specifies which fields in the response should be expanded.
         * Accepted values are: `app` (requires `project_configuration:apps:read` permission).
         */
        expand?: Array<'app'>;
    };
    url: '/projects/{project_id}/products/{product_id}';
};
type GetProductErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetProductError = GetProductErrors[keyof GetProductErrors];
type GetProductResponses = {
    /**
     * Success
     */
    200: Product;
};
type GetProductResponse = GetProductResponses[keyof GetProductResponses];
type UpdateProductData = {
    body: {
        /**
         * The display name of the product
         */
        display_name?: string;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the product
         */
        product_id: string;
    };
    query?: {
        /**
         * Specifies which fields in the response should be expanded.
         *
         */
        expand?: Array<string>;
    };
    url: '/projects/{project_id}/products/{product_id}';
};
type UpdateProductErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type UpdateProductError = UpdateProductErrors[keyof UpdateProductErrors];
type UpdateProductResponses = {
    /**
     * Success. The product was updated
     */
    200: Product;
};
type UpdateProductResponse = UpdateProductResponses[keyof UpdateProductResponses];
type ArchiveProductData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the product
         */
        product_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/products/{product_id}/actions/archive';
};
type ArchiveProductErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ArchiveProductError = ArchiveProductErrors[keyof ArchiveProductErrors];
type ArchiveProductResponses = {
    /**
     * Success. The product was archived
     */
    200: Product;
};
type ArchiveProductResponse = ArchiveProductResponses[keyof ArchiveProductResponses];
type UnarchiveProductData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the product
         */
        product_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/products/{product_id}/actions/unarchive';
};
type UnarchiveProductErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type UnarchiveProductError = UnarchiveProductErrors[keyof UnarchiveProductErrors];
type UnarchiveProductResponses = {
    /**
     * Success. The product was unarchived
     */
    200: Product;
};
type UnarchiveProductResponse = UnarchiveProductResponses[keyof UnarchiveProductResponses];
type CreateProductInStoreData = {
    /**
     * Store-specific information. Only required for subscription products.
     * For in-app purchase products, send an empty body or omit the request body entirely.
     *
     */
    body?: {
        /**
         * Store-specific information for creating the product in the store
         */
        store_information?: CreateAppStoreConnectSubscriptionInput | CreateAppStoreConnectInAppPurchaseInput;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the product
         */
        product_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/products/{product_id}/create_in_store';
};
type CreateProductInStoreErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type CreateProductInStoreError = CreateProductInStoreErrors[keyof CreateProductInStoreErrors];
type CreateProductInStoreResponses = {
    /**
     * Success. The product was pushed to the store
     */
    201: {
        created_product: StoreProduct;
    };
};
type CreateProductInStoreResponse = CreateProductInStoreResponses[keyof CreateProductInStoreResponses];
type ListProductsData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
    };
    query?: {
        /**
         * This is an optional query parameter to get a list of products of a given entitlement associated with a particular app
         */
        app_id?: string;
        starting_after?: string;
        limit?: number;
        /**
         * Specifies which fields in the response should be expanded.
         * Accepted values are: `items.app` (requires `project_configuration:apps:read` permission).
         */
        expand?: Array<'items.app'>;
    };
    url: '/projects/{project_id}/products';
};
type ListProductsErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListProductsError = ListProductsErrors[keyof ListProductsErrors];
type ListProductsResponses = {
    /**
     * Success
     */
    200: ListProducts;
};
type ListProductsResponse = ListProductsResponses[keyof ListProductsResponses];
type CreateProductData = {
    body: {
        /**
         * The store identifier of the product.
         * - For Apple App Store products this is the product ID of the subscription or in-app product.
         * - For Google's Play Store, it should follow the format 'productId:basePlanId' for subscription products and SKU for one-time purchase products.
         * - For Stripe, the product identifier that always starts with "prod_"
         * - For Amazon, if it's a subscription, the term SKU of the subscription. If it's a one-time purchase, the SKU of the product.
         * - For Roku, this is the product identifier of the subscription or one-time purchase product.
         *
         */
        store_identifier: string;
        /**
         * The ID of the app
         */
        app_id: string;
        type: ProductType;
        /**
         * The display name of the product
         */
        display_name?: string | null;
        subscription?: ProductSubscriptionInput;
        /**
         * The user-facing title of the product. This field is required for Test Store products.
         */
        title?: string | null;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/products';
};
type CreateProductErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type CreateProductError = CreateProductErrors[keyof CreateProductErrors];
type CreateProductResponses = {
    /**
     * Success. The product was created
     */
    201: Product;
};
type CreateProductResponse = CreateProductResponses[keyof CreateProductResponses];
type ListVirtualCurrenciesData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
    };
    query?: {
        starting_after?: string;
        limit?: number;
    };
    url: '/projects/{project_id}/virtual_currencies';
};
type ListVirtualCurrenciesErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListVirtualCurrenciesError = ListVirtualCurrenciesErrors[keyof ListVirtualCurrenciesErrors];
type ListVirtualCurrenciesResponses = {
    /**
     * Success
     */
    200: ListVirtualCurrencies;
};
type ListVirtualCurrenciesResponse = ListVirtualCurrenciesResponses[keyof ListVirtualCurrenciesResponses];
type CreateVirtualCurrencyData = {
    body: {
        /**
         * The unique code for this virtual currency
         */
        code: string;
        /**
         * The display name of the virtual currency
         */
        name: string;
        /**
         * Description of the virtual currency
         */
        description?: string | null;
        /**
         * Product grants that define how products grant this virtual currency
         */
        product_grants?: Array<VirtualCurrencyProductGrantInput> | null;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/virtual_currencies';
};
type CreateVirtualCurrencyErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type CreateVirtualCurrencyError = CreateVirtualCurrencyErrors[keyof CreateVirtualCurrencyErrors];
type CreateVirtualCurrencyResponses = {
    /**
     * Success. The virtual currency was created
     */
    201: VirtualCurrency;
};
type CreateVirtualCurrencyResponse = CreateVirtualCurrencyResponses[keyof CreateVirtualCurrencyResponses];
type DeleteVirtualCurrencyData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * The virtual currency code
         */
        virtual_currency_code: string;
    };
    query?: never;
    url: '/projects/{project_id}/virtual_currencies/{virtual_currency_code}';
};
type DeleteVirtualCurrencyErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type DeleteVirtualCurrencyError = DeleteVirtualCurrencyErrors[keyof DeleteVirtualCurrencyErrors];
type DeleteVirtualCurrencyResponses = {
    /**
     * Success. The virtual currency was deleted
     */
    200: DeletedObject;
};
type DeleteVirtualCurrencyResponse = DeleteVirtualCurrencyResponses[keyof DeleteVirtualCurrencyResponses];
type GetVirtualCurrencyData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * The virtual currency code
         */
        virtual_currency_code: string;
    };
    query?: never;
    url: '/projects/{project_id}/virtual_currencies/{virtual_currency_code}';
};
type GetVirtualCurrencyErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetVirtualCurrencyError = GetVirtualCurrencyErrors[keyof GetVirtualCurrencyErrors];
type GetVirtualCurrencyResponses = {
    /**
     * Success
     */
    200: VirtualCurrency;
};
type GetVirtualCurrencyResponse = GetVirtualCurrencyResponses[keyof GetVirtualCurrencyResponses];
type UpdateVirtualCurrencyData = {
    body: {
        /**
         * The display name of the virtual currency
         */
        name?: string;
        /**
         * Description of the virtual currency
         */
        description?: string | null;
        /**
         * Product grants that define how products grant this virtual currency
         */
        product_grants?: Array<VirtualCurrencyProductGrantInput> | null;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * The virtual currency code
         */
        virtual_currency_code: string;
    };
    query?: never;
    url: '/projects/{project_id}/virtual_currencies/{virtual_currency_code}';
};
type UpdateVirtualCurrencyErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type UpdateVirtualCurrencyError = UpdateVirtualCurrencyErrors[keyof UpdateVirtualCurrencyErrors];
type UpdateVirtualCurrencyResponses = {
    /**
     * Success. The virtual currency was updated
     */
    200: VirtualCurrency;
};
type UpdateVirtualCurrencyResponse = UpdateVirtualCurrencyResponses[keyof UpdateVirtualCurrencyResponses];
type ArchiveVirtualCurrencyData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * The virtual currency code
         */
        virtual_currency_code: string;
    };
    query?: never;
    url: '/projects/{project_id}/virtual_currencies/{virtual_currency_code}/actions/archive';
};
type ArchiveVirtualCurrencyErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ArchiveVirtualCurrencyError = ArchiveVirtualCurrencyErrors[keyof ArchiveVirtualCurrencyErrors];
type ArchiveVirtualCurrencyResponses = {
    /**
     * Success. The virtual currency was archived
     */
    200: VirtualCurrency;
};
type ArchiveVirtualCurrencyResponse = ArchiveVirtualCurrencyResponses[keyof ArchiveVirtualCurrencyResponses];
type UnarchiveVirtualCurrencyData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * The virtual currency code
         */
        virtual_currency_code: string;
    };
    query?: never;
    url: '/projects/{project_id}/virtual_currencies/{virtual_currency_code}/actions/unarchive';
};
type UnarchiveVirtualCurrencyErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type UnarchiveVirtualCurrencyError = UnarchiveVirtualCurrencyErrors[keyof UnarchiveVirtualCurrencyErrors];
type UnarchiveVirtualCurrencyResponses = {
    /**
     * Success. The virtual currency was unarchived
     */
    200: VirtualCurrency;
};
type UnarchiveVirtualCurrencyResponse = UnarchiveVirtualCurrencyResponses[keyof UnarchiveVirtualCurrencyResponses];
type DeleteEntitlementData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the entitlement
         */
        entitlement_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/entitlements/{entitlement_id}';
};
type DeleteEntitlementErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type DeleteEntitlementError = DeleteEntitlementErrors[keyof DeleteEntitlementErrors];
type DeleteEntitlementResponses = {
    /**
     * Success
     */
    200: DeletedObject;
};
type DeleteEntitlementResponse = DeleteEntitlementResponses[keyof DeleteEntitlementResponses];
type GetEntitlementData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the entitlement
         */
        entitlement_id: string;
    };
    query?: {
        /**
         * Specifies which fields in the response should be expanded.
         * Accepted values are: `product` (requires `project_configuration:products:read` permission).
         */
        expand?: Array<'product'>;
    };
    url: '/projects/{project_id}/entitlements/{entitlement_id}';
};
type GetEntitlementErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetEntitlementError = GetEntitlementErrors[keyof GetEntitlementErrors];
type GetEntitlementResponses = {
    /**
     * Success
     */
    200: Entitlement;
};
type GetEntitlementResponse = GetEntitlementResponses[keyof GetEntitlementResponses];
type UpdateEntitlementData = {
    body: {
        /**
         * The display name of the entitlement
         */
        display_name: string;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the entitlement
         */
        entitlement_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/entitlements/{entitlement_id}';
};
type UpdateEntitlementErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type UpdateEntitlementError = UpdateEntitlementErrors[keyof UpdateEntitlementErrors];
type UpdateEntitlementResponses = {
    /**
     * Success. The entitlement was updated
     */
    200: Entitlement;
};
type UpdateEntitlementResponse = UpdateEntitlementResponses[keyof UpdateEntitlementResponses];
type ListEntitlementsData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
    };
    query?: {
        starting_after?: string;
        limit?: number;
        /**
         * Specifies which fields in the response should be expanded.
         * Accepted values are: `items.product` (requires `project_configuration:products:read` permission).
         */
        expand?: Array<'items.product'>;
    };
    url: '/projects/{project_id}/entitlements';
};
type ListEntitlementsErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListEntitlementsError = ListEntitlementsErrors[keyof ListEntitlementsErrors];
type ListEntitlementsResponses = {
    /**
     * Success
     */
    200: ListEntitlements;
};
type ListEntitlementsResponse = ListEntitlementsResponses[keyof ListEntitlementsResponses];
type CreateEntitlementData = {
    body: {
        /**
         * The identifier of the entitlement
         */
        lookup_key: string;
        /**
         * The display name of the entitlement
         */
        display_name: string;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/entitlements';
};
type CreateEntitlementErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type CreateEntitlementError = CreateEntitlementErrors[keyof CreateEntitlementErrors];
type CreateEntitlementResponses = {
    /**
     * Success. The entitlement was created
     */
    201: Entitlement;
};
type CreateEntitlementResponse = CreateEntitlementResponses[keyof CreateEntitlementResponses];
type GetProductsFromEntitlementData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the entitlement
         */
        entitlement_id: string;
    };
    query?: {
        starting_after?: string;
        limit?: number;
    };
    url: '/projects/{project_id}/entitlements/{entitlement_id}/products';
};
type GetProductsFromEntitlementErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetProductsFromEntitlementError = GetProductsFromEntitlementErrors[keyof GetProductsFromEntitlementErrors];
type GetProductsFromEntitlementResponses = {
    /**
     * Success
     */
    200: ProductsFromEntitlement;
};
type GetProductsFromEntitlementResponse = GetProductsFromEntitlementResponses[keyof GetProductsFromEntitlementResponses];
type ArchiveEntitlementData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the entitlement
         */
        entitlement_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/entitlements/{entitlement_id}/actions/archive';
};
type ArchiveEntitlementErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ArchiveEntitlementError = ArchiveEntitlementErrors[keyof ArchiveEntitlementErrors];
type ArchiveEntitlementResponses = {
    /**
     * Success. The entitlement was archived
     */
    200: Entitlement;
};
type ArchiveEntitlementResponse = ArchiveEntitlementResponses[keyof ArchiveEntitlementResponses];
type UnarchiveEntitlementData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the entitlement
         */
        entitlement_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/entitlements/{entitlement_id}/actions/unarchive';
};
type UnarchiveEntitlementErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type UnarchiveEntitlementError = UnarchiveEntitlementErrors[keyof UnarchiveEntitlementErrors];
type UnarchiveEntitlementResponses = {
    /**
     * Success. The entitlement was unarchived
     */
    200: Entitlement;
};
type UnarchiveEntitlementResponse = UnarchiveEntitlementResponses[keyof UnarchiveEntitlementResponses];
type AttachProductsToEntitlementData = {
    body: {
        /**
         * IDs of the products to be attached to the entitlement.
         */
        product_ids: Array<string>;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the entitlement
         */
        entitlement_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/entitlements/{entitlement_id}/actions/attach_products';
};
type AttachProductsToEntitlementErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type AttachProductsToEntitlementError = AttachProductsToEntitlementErrors[keyof AttachProductsToEntitlementErrors];
type AttachProductsToEntitlementResponses = {
    /**
     * Success. The products were attached to the entitlement
     */
    200: Entitlement;
};
type AttachProductsToEntitlementResponse = AttachProductsToEntitlementResponses[keyof AttachProductsToEntitlementResponses];
type DetachProductsFromEntitlementData = {
    body: {
        /**
         * IDs of the products to be detached from the entitlement.
         */
        product_ids: Array<string>;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the entitlement
         */
        entitlement_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/entitlements/{entitlement_id}/actions/detach_products';
};
type DetachProductsFromEntitlementErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type DetachProductsFromEntitlementError = DetachProductsFromEntitlementErrors[keyof DetachProductsFromEntitlementErrors];
type DetachProductsFromEntitlementResponses = {
    /**
     * Success. The products were detached from the entitlement
     */
    200: Entitlement;
};
type DetachProductsFromEntitlementResponse = DetachProductsFromEntitlementResponses[keyof DetachProductsFromEntitlementResponses];
type DeleteOfferingData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the offering
         */
        offering_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/offerings/{offering_id}';
};
type DeleteOfferingErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type DeleteOfferingError = DeleteOfferingErrors[keyof DeleteOfferingErrors];
type DeleteOfferingResponses = {
    /**
     * Success
     */
    200: DeletedObject;
};
type DeleteOfferingResponse = DeleteOfferingResponses[keyof DeleteOfferingResponses];
type GetOfferingData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the offering
         */
        offering_id: string;
    };
    query?: {
        /**
         * Specifies which fields in the response should be expanded.
         * Accepted values are: `package` (requires `project_configuration:packages:read` permission), `package.product` (requires `project_configuration:products:read` permission).
         */
        expand?: Array<'package' | 'package.product'>;
    };
    url: '/projects/{project_id}/offerings/{offering_id}';
};
type GetOfferingErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetOfferingError = GetOfferingErrors[keyof GetOfferingErrors];
type GetOfferingResponses = {
    /**
     * Success
     */
    200: Offering;
};
type GetOfferingResponse = GetOfferingResponses[keyof GetOfferingResponses];
type UpdateOfferingData = {
    body: {
        /**
         * The display name of the offering
         */
        display_name?: string;
        /**
         * Indicates if the offering is the current offering
         */
        is_current?: boolean;
        metadata?: OfferingMetadata;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the offering
         */
        offering_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/offerings/{offering_id}';
};
type UpdateOfferingErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type UpdateOfferingError = UpdateOfferingErrors[keyof UpdateOfferingErrors];
type UpdateOfferingResponses = {
    /**
     * Success. The offering was updated
     */
    200: Offering;
};
type UpdateOfferingResponse = UpdateOfferingResponses[keyof UpdateOfferingResponses];
type ArchiveOfferingData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the offering
         */
        offering_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/offerings/{offering_id}/actions/archive';
};
type ArchiveOfferingErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ArchiveOfferingError = ArchiveOfferingErrors[keyof ArchiveOfferingErrors];
type ArchiveOfferingResponses = {
    /**
     * Success. The offering was archived
     */
    200: Offering;
};
type ArchiveOfferingResponse = ArchiveOfferingResponses[keyof ArchiveOfferingResponses];
type UnarchiveOfferingData = {
    body?: {
        /**
         * If true, also unarchive any archived products referenced by this offering's packages.
         */
        unarchive_referenced_entities?: boolean;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the offering
         */
        offering_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/offerings/{offering_id}/actions/unarchive';
};
type UnarchiveOfferingErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type UnarchiveOfferingError = UnarchiveOfferingErrors[keyof UnarchiveOfferingErrors];
type UnarchiveOfferingResponses = {
    /**
     * Success. The offering was unarchived
     */
    200: Offering;
};
type UnarchiveOfferingResponse = UnarchiveOfferingResponses[keyof UnarchiveOfferingResponses];
type ListOfferingsData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
    };
    query?: {
        starting_after?: string;
        limit?: number;
        /**
         * Specifies which fields in the response should be expanded.
         * Accepted values are: `items.package` (requires `project_configuration:packages:read` permission), `items.package.product` (requires `project_configuration:products:read` permission).
         */
        expand?: Array<'items.package' | 'items.package.product'>;
    };
    url: '/projects/{project_id}/offerings';
};
type ListOfferingsErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListOfferingsError = ListOfferingsErrors[keyof ListOfferingsErrors];
type ListOfferingsResponses = {
    /**
     * Success
     */
    200: ListOfferings;
};
type ListOfferingsResponse = ListOfferingsResponses[keyof ListOfferingsResponses];
type CreateOfferingData = {
    body: {
        /**
         * The custom identifier of the offering
         */
        lookup_key: string;
        /**
         * The display_name of the offering
         */
        display_name: string;
        metadata?: OfferingMetadata;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/offerings';
};
type CreateOfferingErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type CreateOfferingError = CreateOfferingErrors[keyof CreateOfferingErrors];
type CreateOfferingResponses = {
    /**
     * Success. The offering was created
     */
    201: Offering;
};
type CreateOfferingResponse = CreateOfferingResponses[keyof CreateOfferingResponses];
type DeletePackageFromOfferingData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the package
         */
        package_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/packages/{package_id}';
};
type DeletePackageFromOfferingErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type DeletePackageFromOfferingError = DeletePackageFromOfferingErrors[keyof DeletePackageFromOfferingErrors];
type DeletePackageFromOfferingResponses = {
    /**
     * Success
     */
    200: DeletedObject;
};
type DeletePackageFromOfferingResponse = DeletePackageFromOfferingResponses[keyof DeletePackageFromOfferingResponses];
type GetPackageData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the package
         */
        package_id: string;
    };
    query?: {
        /**
         * Specifies which fields in the response should be expanded.
         * Accepted values are: `product` (requires `project_configuration:products:read` permission).
         */
        expand?: Array<'product'>;
    };
    url: '/projects/{project_id}/packages/{package_id}';
};
type GetPackageErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetPackageError = GetPackageErrors[keyof GetPackageErrors];
type GetPackageResponses = {
    /**
     * Success
     */
    200: Package;
};
type GetPackageResponse = GetPackageResponses[keyof GetPackageResponses];
type UpdatePackageData = {
    body: {
        /**
         * The display name of the package
         */
        display_name?: string;
        /**
         * The position of the package within the offering
         */
        position?: number;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the package
         */
        package_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/packages/{package_id}';
};
type UpdatePackageErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type UpdatePackageError = UpdatePackageErrors[keyof UpdatePackageErrors];
type UpdatePackageResponses = {
    /**
     * Success. The package was updated
     */
    200: Package;
};
type UpdatePackageResponse = UpdatePackageResponses[keyof UpdatePackageResponses];
type ListPackagesData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the offering
         */
        offering_id: string;
    };
    query?: {
        starting_after?: string;
        limit?: number;
        /**
         * Specifies which fields in the response should be expanded.
         * Accepted values are: `items.product` (requires `project_configuration:products:read` permission).
         */
        expand?: Array<'items.product'>;
    };
    url: '/projects/{project_id}/offerings/{offering_id}/packages';
};
type ListPackagesErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListPackagesError = ListPackagesErrors[keyof ListPackagesErrors];
type ListPackagesResponses = {
    /**
     * Success
     */
    200: ListPackages;
};
type ListPackagesResponse = ListPackagesResponses[keyof ListPackagesResponses];
type CreatePackagesData = {
    body: {
        /**
         * The lookup_key of the package
         */
        lookup_key: string;
        /**
         * The display name of the package
         */
        display_name: string;
        /**
         * The position of the package in the offering
         */
        position?: number;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the offering
         */
        offering_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/offerings/{offering_id}/packages';
};
type CreatePackagesErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type CreatePackagesError = CreatePackagesErrors[keyof CreatePackagesErrors];
type CreatePackagesResponses = {
    /**
     * Success. The package was created
     */
    201: Package;
};
type CreatePackagesResponse = CreatePackagesResponses[keyof CreatePackagesResponses];
type GetProductsFromPackageData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the package
         */
        package_id: string;
    };
    query?: {
        starting_after?: string;
        limit?: number;
    };
    url: '/projects/{project_id}/packages/{package_id}/products';
};
type GetProductsFromPackageErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetProductsFromPackageError = GetProductsFromPackageErrors[keyof GetProductsFromPackageErrors];
type GetProductsFromPackageResponses = {
    /**
     * Success
     */
    200: ProductsFromPackage;
};
type GetProductsFromPackageResponse = GetProductsFromPackageResponses[keyof GetProductsFromPackageResponses];
type AttachProductsToPackageData = {
    body: {
        /**
         * Product association list
         */
        products: Array<PackageProductIdAssociation>;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the package
         */
        package_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/packages/{package_id}/actions/attach_products';
};
type AttachProductsToPackageErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type AttachProductsToPackageError = AttachProductsToPackageErrors[keyof AttachProductsToPackageErrors];
type AttachProductsToPackageResponses = {
    /**
     * Success. The products were attached to the package.
     */
    200: Package;
};
type AttachProductsToPackageResponse = AttachProductsToPackageResponses[keyof AttachProductsToPackageResponses];
type DetachProductsFromPackageData = {
    body: {
        /**
         * IDs of the products to detach from the package
         */
        product_ids: Array<string>;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the package
         */
        package_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/packages/{package_id}/actions/detach_products';
};
type DetachProductsFromPackageErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type DetachProductsFromPackageError = DetachProductsFromPackageErrors[keyof DetachProductsFromPackageErrors];
type DetachProductsFromPackageResponses = {
    /**
     * Success
     */
    200: Package;
};
type DetachProductsFromPackageResponse = DetachProductsFromPackageResponses[keyof DetachProductsFromPackageResponses];
type GetSubscriptionData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the subscription
         */
        subscription_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/subscriptions/{subscription_id}';
};
type GetSubscriptionErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetSubscriptionError = GetSubscriptionErrors[keyof GetSubscriptionErrors];
type GetSubscriptionResponses = {
    /**
     * Success
     */
    200: Subscription;
};
type GetSubscriptionResponse = GetSubscriptionResponses[keyof GetSubscriptionResponses];
type GetPlayStoreOrAppStoreSubscriptionTransactionsData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the subscription
         */
        subscription_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/subscriptions/{subscription_id}/transactions';
};
type GetPlayStoreOrAppStoreSubscriptionTransactionsErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetPlayStoreOrAppStoreSubscriptionTransactionsError = GetPlayStoreOrAppStoreSubscriptionTransactionsErrors[keyof GetPlayStoreOrAppStoreSubscriptionTransactionsErrors];
type GetPlayStoreOrAppStoreSubscriptionTransactionsResponses = {
    /**
     * Success
     */
    200: ListSubscriptionTransaction;
};
type GetPlayStoreOrAppStoreSubscriptionTransactionsResponse = GetPlayStoreOrAppStoreSubscriptionTransactionsResponses[keyof GetPlayStoreOrAppStoreSubscriptionTransactionsResponses];
type RefundPlayStoreSubscriptionTransactionData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the subscription
         */
        subscription_id: string;
        /**
         * Identifier of the transaction in the store
         */
        transaction_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/subscriptions/{subscription_id}/transactions/{transaction_id}/actions/refund';
};
type RefundPlayStoreSubscriptionTransactionErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type RefundPlayStoreSubscriptionTransactionError = RefundPlayStoreSubscriptionTransactionErrors[keyof RefundPlayStoreSubscriptionTransactionErrors];
type RefundPlayStoreSubscriptionTransactionResponses = {
    /**
     * Success
     */
    200: SubscriptionTransaction;
};
type RefundPlayStoreSubscriptionTransactionResponse = RefundPlayStoreSubscriptionTransactionResponses[keyof RefundPlayStoreSubscriptionTransactionResponses];
type ListSubscriptionEntitlementsData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the subscription
         */
        subscription_id: string;
    };
    query?: {
        starting_after?: string;
        limit?: number;
    };
    url: '/projects/{project_id}/subscriptions/{subscription_id}/entitlements';
};
type ListSubscriptionEntitlementsErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListSubscriptionEntitlementsError = ListSubscriptionEntitlementsErrors[keyof ListSubscriptionEntitlementsErrors];
type ListSubscriptionEntitlementsResponses = {
    /**
     * Success
     */
    200: ListEntitlements;
};
type ListSubscriptionEntitlementsResponse = ListSubscriptionEntitlementsResponses[keyof ListSubscriptionEntitlementsResponses];
type CancelSubscriptionData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the subscription
         */
        subscription_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/subscriptions/{subscription_id}/actions/cancel';
};
type CancelSubscriptionErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type CancelSubscriptionError = CancelSubscriptionErrors[keyof CancelSubscriptionErrors];
type CancelSubscriptionResponses = {
    /**
     * Success. The subscription has been successfully canceled.
     */
    200: Subscription;
};
type CancelSubscriptionResponse = CancelSubscriptionResponses[keyof CancelSubscriptionResponses];
type RefundSubscriptionData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the subscription
         */
        subscription_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/subscriptions/{subscription_id}/actions/refund';
};
type RefundSubscriptionErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type RefundSubscriptionError = RefundSubscriptionErrors[keyof RefundSubscriptionErrors];
type RefundSubscriptionResponses = {
    /**
     * Success. The subscription has been successfully refunded.
     */
    200: Subscription;
};
type RefundSubscriptionResponse = RefundSubscriptionResponses[keyof RefundSubscriptionResponses];
type GetAuthorizedSubscriptionManagementUrlData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the subscription
         */
        subscription_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/subscriptions/{subscription_id}/authenticated_management_url';
};
type GetAuthorizedSubscriptionManagementUrlErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetAuthorizedSubscriptionManagementUrlError = GetAuthorizedSubscriptionManagementUrlErrors[keyof GetAuthorizedSubscriptionManagementUrlErrors];
type GetAuthorizedSubscriptionManagementUrlResponses = {
    /**
     * Success
     */
    200: AuthenticatedManagementUrl;
};
type GetAuthorizedSubscriptionManagementUrlResponse = GetAuthorizedSubscriptionManagementUrlResponses[keyof GetAuthorizedSubscriptionManagementUrlResponses];
type ListSubscriptionsData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the customer
         */
        customer_id: string;
    };
    query?: {
        environment?: 'sandbox' | 'production';
        starting_after?: string;
        limit?: number;
    };
    url: '/projects/{project_id}/customers/{customer_id}/subscriptions';
};
type ListSubscriptionsErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListSubscriptionsError = ListSubscriptionsErrors[keyof ListSubscriptionsErrors];
type ListSubscriptionsResponses = {
    /**
     * Success
     */
    200: ListSubscriptions;
};
type ListSubscriptionsResponse = ListSubscriptionsResponses[keyof ListSubscriptionsResponses];
type GetPurchaseData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the purchase
         */
        purchase_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/purchases/{purchase_id}';
};
type GetPurchaseErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetPurchaseError = GetPurchaseErrors[keyof GetPurchaseErrors];
type GetPurchaseResponses = {
    /**
     * Success
     */
    200: Purchase;
};
type GetPurchaseResponse = GetPurchaseResponses[keyof GetPurchaseResponses];
type ListPurchaseEntitlementsData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the purchase
         */
        purchase_id: string;
    };
    query?: {
        starting_after?: string;
        limit?: number;
    };
    url: '/projects/{project_id}/purchases/{purchase_id}/entitlements';
};
type ListPurchaseEntitlementsErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListPurchaseEntitlementsError = ListPurchaseEntitlementsErrors[keyof ListPurchaseEntitlementsErrors];
type ListPurchaseEntitlementsResponses = {
    /**
     * Success
     */
    200: ListEntitlements;
};
type ListPurchaseEntitlementsResponse = ListPurchaseEntitlementsResponses[keyof ListPurchaseEntitlementsResponses];
type RefundPurchaseData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the purchase
         */
        purchase_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/purchases/{purchase_id}/actions/refund';
};
type RefundPurchaseErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type RefundPurchaseError = RefundPurchaseErrors[keyof RefundPurchaseErrors];
type RefundPurchaseResponses = {
    /**
     * Success. The purchase has been successfully refunded.
     */
    200: Purchase;
};
type RefundPurchaseResponse = RefundPurchaseResponses[keyof RefundPurchaseResponses];
type ListPurchasesData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the customer
         */
        customer_id: string;
    };
    query?: {
        environment?: 'sandbox' | 'production';
        starting_after?: string;
        limit?: number;
    };
    url: '/projects/{project_id}/customers/{customer_id}/purchases';
};
type ListPurchasesErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListPurchasesError = ListPurchasesErrors[keyof ListPurchasesErrors];
type ListPurchasesResponses = {
    /**
     * Success
     */
    200: ListPurchases;
};
type ListPurchasesResponse = ListPurchasesResponses[keyof ListPurchasesResponses];
type ListCustomerActiveEntitlementsData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the customer
         */
        customer_id: string;
    };
    query?: {
        starting_after?: string;
        limit?: number;
    };
    url: '/projects/{project_id}/customers/{customer_id}/active_entitlements';
};
type ListCustomerActiveEntitlementsErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListCustomerActiveEntitlementsError = ListCustomerActiveEntitlementsErrors[keyof ListCustomerActiveEntitlementsErrors];
type ListCustomerActiveEntitlementsResponses = {
    /**
     * Success
     */
    200: ListCustomerActiveEntitlements;
};
type ListCustomerActiveEntitlementsResponse = ListCustomerActiveEntitlementsResponses[keyof ListCustomerActiveEntitlementsResponses];
type ListCustomerAliasesData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the customer
         */
        customer_id: string;
    };
    query?: {
        starting_after?: string;
        limit?: number;
    };
    url: '/projects/{project_id}/customers/{customer_id}/aliases';
};
type ListCustomerAliasesErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListCustomerAliasesError = ListCustomerAliasesErrors[keyof ListCustomerAliasesErrors];
type ListCustomerAliasesResponses = {
    /**
     * Success
     */
    200: ListCustomerAliases;
};
type ListCustomerAliasesResponse = ListCustomerAliasesResponses[keyof ListCustomerAliasesResponses];
type ListVirtualCurrenciesBalancesData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the customer
         */
        customer_id: string;
    };
    query?: {
        include_empty_balances?: boolean;
        starting_after?: string;
        limit?: number;
    };
    url: '/projects/{project_id}/customers/{customer_id}/virtual_currencies';
};
type ListVirtualCurrenciesBalancesErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListVirtualCurrenciesBalancesError = ListVirtualCurrenciesBalancesErrors[keyof ListVirtualCurrenciesBalancesErrors];
type ListVirtualCurrenciesBalancesResponses = {
    /**
     * Success
     */
    200: ListVirtualCurrenciesBalances;
};
type ListVirtualCurrenciesBalancesResponse = ListVirtualCurrenciesBalancesResponses[keyof ListVirtualCurrenciesBalancesResponses];
type CreateVirtualCurrenciesTransactionData = {
    body: {
        /**
         * The adjustments to the virtual currencies
         */
        adjustments: {
            [key: string]: number;
        };
        /**
         * The reference of the transaction
         */
        reference?: string | null;
    };
    headers?: {
        /**
         * This is an optional idempotency key to ensure exactly once execution of the request.
         */
        'Idempotency-Key'?: string;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the customer
         */
        customer_id: string;
    };
    query?: {
        include_empty_balances?: boolean;
    };
    url: '/projects/{project_id}/customers/{customer_id}/virtual_currencies/transactions';
};
type CreateVirtualCurrenciesTransactionErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type CreateVirtualCurrenciesTransactionError = CreateVirtualCurrenciesTransactionErrors[keyof CreateVirtualCurrenciesTransactionErrors];
type CreateVirtualCurrenciesTransactionResponses = {
    /**
     * Success
     */
    200: ListVirtualCurrenciesBalances;
};
type CreateVirtualCurrenciesTransactionResponse = CreateVirtualCurrenciesTransactionResponses[keyof CreateVirtualCurrenciesTransactionResponses];
type UpdateVirtualCurrenciesBalanceData = {
    body: {
        /**
         * The adjustments to the virtual currencies
         */
        adjustments: {
            [key: string]: number;
        };
        /**
         * The reference of the transaction
         */
        reference?: string | null;
    };
    headers?: {
        /**
         * This is an optional idempotency key to ensure exactly once execution of the request.
         */
        'Idempotency-Key'?: string;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the customer
         */
        customer_id: string;
    };
    query?: {
        include_empty_balances?: boolean;
    };
    url: '/projects/{project_id}/customers/{customer_id}/virtual_currencies/update_balance';
};
type UpdateVirtualCurrenciesBalanceErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type UpdateVirtualCurrenciesBalanceError = UpdateVirtualCurrenciesBalanceErrors[keyof UpdateVirtualCurrenciesBalanceErrors];
type UpdateVirtualCurrenciesBalanceResponses = {
    /**
     * Success
     */
    200: ListVirtualCurrenciesBalances;
};
type UpdateVirtualCurrenciesBalanceResponse = UpdateVirtualCurrenciesBalanceResponses[keyof UpdateVirtualCurrenciesBalanceResponses];
type ListCustomerAttributesData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the customer
         */
        customer_id: string;
    };
    query?: {
        starting_after?: string;
        limit?: number;
    };
    url: '/projects/{project_id}/customers/{customer_id}/attributes';
};
type ListCustomerAttributesErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListCustomerAttributesError = ListCustomerAttributesErrors[keyof ListCustomerAttributesErrors];
type ListCustomerAttributesResponses = {
    /**
     * Success
     */
    200: ListCustomerAttributes;
};
type ListCustomerAttributesResponse = ListCustomerAttributesResponses[keyof ListCustomerAttributesResponses];
type SetCustomerAttributesData = {
    body: {
        attributes: Array<{
            /**
             * The name of the attribute
             */
            name: CustomerAttributeReservedName | CustomerAttributeCustomName;
            /**
             * The value of the attribute. Use null to delete the attribute.
             */
            value: string | null;
        }>;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the customer
         */
        customer_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/customers/{customer_id}/attributes';
};
type SetCustomerAttributesErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type SetCustomerAttributesError = SetCustomerAttributesErrors[keyof SetCustomerAttributesErrors];
type SetCustomerAttributesResponses = {
    /**
     * Success. The customer attributes were set
     */
    200: ListCustomerAttributes;
};
type SetCustomerAttributesResponse = SetCustomerAttributesResponses[keyof SetCustomerAttributesResponses];
type ListCustomerInvoicesData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the customer
         */
        customer_id: string;
    };
    query?: {
        starting_after?: string;
        limit?: number;
    };
    url: '/projects/{project_id}/customers/{customer_id}/invoices';
};
type ListCustomerInvoicesErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type ListCustomerInvoicesError = ListCustomerInvoicesErrors[keyof ListCustomerInvoicesErrors];
type ListCustomerInvoicesResponses = {
    /**
     * Success
     */
    200: ListCustomerInvoices;
};
type ListCustomerInvoicesResponse = ListCustomerInvoicesResponses[keyof ListCustomerInvoicesResponses];
type GetInvoiceData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the customer
         */
        customer_id: string;
        /**
         * ID of the invoice
         */
        invoice_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/customers/{customer_id}/invoices/{invoice_id}/file';
};
type GetInvoiceErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetInvoiceError = GetInvoiceErrors[keyof GetInvoiceErrors];
type GetOverviewMetricsData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
    };
    query?: {
        /**
         * The currency to return metrics data in
         */
        currency?: 'USD' | 'EUR' | 'GBP' | 'AUD' | 'CAD' | 'JPY' | 'BRL' | 'KRW' | 'CNY' | 'MXN' | 'SEK' | 'PLN';
    };
    url: '/projects/{project_id}/metrics/overview';
};
type GetOverviewMetricsErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetOverviewMetricsError = GetOverviewMetricsErrors[keyof GetOverviewMetricsErrors];
type GetOverviewMetricsResponses = {
    /**
     * Success
     */
    200: OverviewMetrics;
};
type GetOverviewMetricsResponse = GetOverviewMetricsResponses[keyof GetOverviewMetricsResponses];
type GetChartDataData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * Name of the chart to retrieve.
         *
         */
        chart_name: 'actives' | 'actives_movement' | 'actives_new' | 'arr' | 'churn' | 'cohort_explorer' | 'conversion_to_paying' | 'customers_new' | 'ltv_per_customer' | 'ltv_per_paying_customer' | 'mrr' | 'mrr_movement' | 'refund_rate' | 'revenue' | 'subscription_retention' | 'subscription_status' | 'trials' | 'trials_movement' | 'trials_new' | 'customers_active' | 'trial_conversion_rate';
    };
    query?: {
        /**
         * Whether to request real-time (v3) charts. Defaults to true. Set to false to request the v2 charts.
         */
        realtime?: boolean;
        /**
         * JSON array of chart filters. Each filter is a ChartFilter object.
         */
        filters?: string;
        /**
         * JSON object of chart selectors.
         */
        selectors?: string;
        /**
         * Comma-separated aggregate operations to return in `summary` without raw `values`.
         *
         */
        aggregate?: Array<'average' | 'total'>;
        /**
         * The currency to return metrics data in
         */
        currency?: 'USD' | 'EUR' | 'GBP' | 'AUD' | 'CAD' | 'JPY' | 'BRL' | 'KRW' | 'CNY' | 'MXN' | 'SEK' | 'PLN';
        /**
         * Time resolution for the chart data.
         * Use the chart options endpoint to discover available resolutions and their IDs.
         *
         */
        resolution?: string;
        /**
         * Start date for the data range (ISO 8601 format)
         */
        start_date?: Date;
        /**
         * End date for the data range (ISO 8601 format)
         */
        end_date?: Date;
        /**
         * Segment the data by this dimension. Use the chart options endpoint
         * to discover available segments for a chart.
         *
         */
        segment?: string;
        /**
         * If set, limits the number of segments returned to the top N by value.
         * All remaining segments are aggregated into an "Other" segment.
         * Only applies when a segment is specified.
         *
         */
        limit_num_segments?: number;
    };
    url: '/projects/{project_id}/charts/{chart_name}';
};
type GetChartDataErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetChartDataError = GetChartDataErrors[keyof GetChartDataErrors];
type GetChartDataResponses = {
    /**
     * Chart data retrieved successfully
     */
    200: ChartData;
};
type GetChartDataResponse = GetChartDataResponses[keyof GetChartDataResponses];
type GetChartOptionsData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * Name of the chart to retrieve.
         *
         */
        chart_name: 'actives' | 'actives_movement' | 'actives_new' | 'arr' | 'churn' | 'cohort_explorer' | 'conversion_to_paying' | 'customers_new' | 'ltv_per_customer' | 'ltv_per_paying_customer' | 'mrr' | 'mrr_movement' | 'refund_rate' | 'revenue' | 'subscription_retention' | 'subscription_status' | 'trials' | 'trials_movement' | 'trials_new' | 'customers_active' | 'trial_conversion_rate';
    };
    query?: {
        /**
         * Whether to request real-time (v3) charts. Defaults to true. Set to false to request the v2 charts.
         */
        realtime?: boolean;
    };
    url: '/projects/{project_id}/charts/{chart_name}/options';
};
type GetChartOptionsErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetChartOptionsError = GetChartOptionsErrors[keyof GetChartOptionsErrors];
type GetChartOptionsResponses = {
    /**
     * Chart options retrieved successfully
     */
    200: ChartOptions;
};
type GetChartOptionsResponse = GetChartOptionsResponses[keyof GetChartOptionsResponses];
type SearchSubscriptionsData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
    };
    query: {
        /**
         * Store ID associated with the subscription for the current or next period.
         */
        store_subscription_identifier: string;
    };
    url: '/projects/{project_id}/subscriptions';
};
type SearchSubscriptionsErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type SearchSubscriptionsError = SearchSubscriptionsErrors[keyof SearchSubscriptionsErrors];
type SearchSubscriptionsResponses = {
    /**
     * Success
     */
    200: ListSubscriptions;
};
type SearchSubscriptionsResponse = SearchSubscriptionsResponses[keyof SearchSubscriptionsResponses];
type SearchPurchasesData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
    };
    query: {
        /**
         * Store ID associated with the one-time purchase.
         */
        store_purchase_identifier: string;
    };
    url: '/projects/{project_id}/purchases';
};
type SearchPurchasesErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type SearchPurchasesError = SearchPurchasesErrors[keyof SearchPurchasesErrors];
type SearchPurchasesResponses = {
    /**
     * Success
     */
    200: ListPurchases;
};
type SearchPurchasesResponse = SearchPurchasesResponses[keyof SearchPurchasesResponses];
type GetProductStoreStateData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the product
         */
        product_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/products/{product_id}/store_state';
};
type GetProductStoreStateErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetProductStoreStateError = GetProductStoreStateErrors[keyof GetProductStoreStateErrors];
type GetProductStoreStateResponses = {
    /**
     * The current product store state.
     */
    200: {
        /**
         * The RevenueCat project identifier.
         */
        project_id: string;
        /**
         * The RevenueCat product identifier.
         */
        product_id: string;
        /**
         * The store this state was read from.
         */
        store: 'app_store';
        /**
         * Optional guidance for follow-up actions.
         */
        warnings?: Array<string>;
        /**
         * Current normalized product status and raw store status returned by the underlying store, when available.
         */
        store_status?: {
            /**
             * Normalized product status used across stores.
             */
            status: 'ok' | 'could_not_check' | 'not_found' | 'action_in_progress' | 'needs_action' | 'inactive_in_store' | 'draft' | 'unspecified' | 'unknown';
            /**
             * Raw status returned by the store API.
             */
            raw_store_status?: string | null;
        } | null;
        common: {
            pricing: {
                territory_prices?: {
                    [key: string]: {
                        /**
                         * Territory price amount in micros.
                         */
                        amount_micros: number;
                        /**
                         * ISO currency code for this territory price.
                         */
                        currency?: string;
                    };
                };
            };
            availability: {
                /**
                 * Territories where the product is available. True = available, false = remove.
                 */
                territories: {
                    [key: string]: boolean;
                };
                /**
                 * Availability default for newly added territories.
                 */
                available_in_new_territories?: boolean;
            };
            localizations: {
                [key: string]: {
                    /**
                     * Localized product display name.
                     */
                    name: string;
                    /**
                     * Localized product description.
                     */
                    description: string;
                } | null;
            } | null;
            /**
             * Product title derived from the primary localization.
             */
            title?: string | null;
            /**
             * Subscription duration.
             */
            duration?: 'ONE_WEEK' | 'ONE_MONTH' | 'TWO_MONTHS' | 'THREE_MONTHS' | 'SIX_MONTHS' | 'ONE_YEAR' | null;
        };
        store_state: {
            subscription_group_localizations?: {
                [key: string]: {
                    /**
                     * Localized subscription group name.
                     */
                    name: string;
                    /**
                     * Custom app name shown in App Store subscription UI.
                     */
                    custom_app_name?: string | null;
                } | null;
            } | null;
            /**
             * Free trial introductory offer for the subscription. Applied uniformly to all territories.
             */
            trial_offer?: {
                /**
                 * Trial offer duration.
                 */
                duration: 'THREE_DAYS' | 'ONE_WEEK' | 'TWO_WEEKS' | 'ONE_MONTH' | 'TWO_MONTHS' | 'THREE_MONTHS' | 'SIX_MONTHS' | 'ONE_YEAR';
            } | null;
            /**
             * Privacy policy URL shown in App Store metadata.
             */
            privacy_policy_url?: string | null;
            review_information?: {
                screenshot?: {
                    /**
                     * Screenshot filename from App Store Connect.
                     */
                    filename?: string | null;
                } | null;
                /**
                 * App review notes for this product.
                 */
                notes?: string | null;
            } | null;
        };
    };
};
type GetProductStoreStateResponse = GetProductStoreStateResponses[keyof GetProductStoreStateResponses];
type SetProductStoreStateData = {
    body: {
        /**
         * The ID of the project. Must match the path parameter.
         */
        project_id: string;
        /**
         * The ID of the product. Must match the path parameter.
         */
        product_id: string;
        /**
         * The target store for this desired state.
         */
        store: 'app_store';
        common?: {
            pricing?: {
                territory_prices?: {
                    [key: string]: {
                        /**
                         * Territory price amount in micros.
                         */
                        amount_micros: number;
                        /**
                         * ISO currency code for this territory price.
                         */
                        currency?: string;
                    };
                };
            };
            availability?: {
                /**
                 * Territories where the product is available. True = available, false = remove.
                 */
                territories?: {
                    [key: string]: boolean;
                };
                /**
                 * Availability default for newly added territories. Optional; when omitted, the current App Store Connect value is preserved.
                 */
                available_in_new_territories?: boolean;
            };
            localizations?: {
                [key: string]: {
                    /**
                     * Localized product display name.
                     */
                    name: string;
                    /**
                     * Localized product description.
                     */
                    description: string;
                } | null;
            } | null;
            /**
             * Optional product title used by create-if-missing flows.
             */
            title?: string | null;
            /**
             * Subscription duration. Required for subscription creation in create-if-missing flows.
             */
            duration?: 'ONE_WEEK' | 'ONE_MONTH' | 'TWO_MONTHS' | 'THREE_MONTHS' | 'SIX_MONTHS' | 'ONE_YEAR';
        };
        store_state?: {
            subscription_group_localizations?: {
                [key: string]: {
                    /**
                     * Localized subscription group name.
                     */
                    name: string;
                    /**
                     * Custom app name shown in App Store subscription UI.
                     */
                    custom_app_name?: string | null;
                } | null;
            } | null;
            /**
             * Optional subscription group name used when creating a missing App Store subscription. If omitted, defaults to `Default`.
             */
            subscription_group_name?: string | null;
            /**
             * Free trial introductory offer for the subscription. Applied uniformly to all territories.
             */
            trial_offer?: {
                /**
                 * Trial offer duration.
                 */
                duration: 'THREE_DAYS' | 'ONE_WEEK' | 'TWO_WEEKS' | 'ONE_MONTH' | 'TWO_MONTHS' | 'THREE_MONTHS' | 'SIX_MONTHS' | 'ONE_YEAR';
            } | null;
            /**
             * Privacy policy URL shown in App Store metadata.
             */
            privacy_policy_url?: string | null;
            review_information?: {
                /**
                 * Review screenshot configuration. If omitted or null, a placeholder screenshot is uploaded automatically so the product can reach READY_TO_SUBMIT state.
                 */
                screenshot?: {
                    /**
                     * App Store Connect screenshot identifier.
                     */
                    screenshot_id?: string | null;
                    /**
                     * Original screenshot filename.
                     */
                    filename?: string | null;
                    /**
                     * Screenshot size in bytes.
                     */
                    file_size?: number | null;
                    /**
                     * MD5 checksum of the uploaded source file.
                     */
                    source_file_checksum?: string | null;
                } | null;
                /**
                 * App review notes for this product.
                 */
                notes?: string | null;
            } | null;
        };
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the product
         */
        product_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/products/{product_id}/store_state';
};
type SetProductStoreStateErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type SetProductStoreStateError = SetProductStoreStateErrors[keyof SetProductStoreStateErrors];
type SetProductStoreStateResponses = {
    /**
     * Accepted. The product store state operation was queued.
     */
    202: {
        /**
         * The ID of the queued store state operation.
         */
        operation_id: string;
        /**
         * Current status of the queued operation.
         */
        status: 'pending';
        /**
         * Relative URL to poll operation status.
         */
        polling_url: string;
    };
};
type SetProductStoreStateResponse = SetProductStoreStateResponses[keyof SetProductStoreStateResponses];
type GetProductStoreStateOperationData = {
    body?: never;
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the product
         */
        product_id: string;
        /**
         * ID of the operation
         */
        operation_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/products/{product_id}/store_state/{operation_id}';
};
type GetProductStoreStateOperationErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type GetProductStoreStateOperationError = GetProductStoreStateOperationErrors[keyof GetProductStoreStateOperationErrors];
type GetProductStoreStateOperationResponses = {
    /**
     * The current status/result for the operation.
     */
    200: {
        /**
         * Operation identifier.
         */
        id: string;
        /**
         * The RevenueCat product identifier.
         */
        product_id: string;
        /**
         * Current status for the operation.
         */
        status: 'pending' | 'running' | 'succeeded' | 'failed';
        /**
         * Error message when status is failed.
         */
        error_message?: string | null;
        /**
         * Timestamp (ms since epoch) when the operation completed.
         */
        completed_at?: number | null;
    };
};
type GetProductStoreStateOperationResponse = GetProductStoreStateOperationResponses[keyof GetProductStoreStateOperationResponses];
type UploadProductStoreStateScreenshotData = {
    body: {
        /**
         * Screenshot filename to reserve in App Store Connect.
         */
        filename: string;
        /**
         * Screenshot file size in bytes.
         */
        file_size: number;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the product
         */
        product_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/products/{product_id}/store_state/screenshot_upload';
};
type UploadProductStoreStateScreenshotErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type UploadProductStoreStateScreenshotError = UploadProductStoreStateScreenshotErrors[keyof UploadProductStoreStateScreenshotErrors];
type UploadProductStoreStateScreenshotResponses = {
    /**
     * Screenshot upload slot successfully reserved.
     */
    200: {
        /**
         * App Store Connect screenshot identifier.
         */
        screenshot_id: string;
        /**
         * Reserved filename echoed from App Store Connect.
         */
        filename?: string | null;
        /**
         * Reserved file size echoed from App Store Connect.
         */
        file_size?: number | null;
        /**
         * Upload operations for direct upload to Apple.
         */
        upload_operations?: Array<{
            /**
             * HTTP method for the upload operation.
             */
            method: string;
            /**
             * Presigned upload URL from App Store Connect.
             */
            url: string;
            /**
             * Chunk length in bytes for this upload operation.
             */
            length: number;
            /**
             * Byte offset in the source file for this upload operation.
             */
            offset: number;
            /**
             * Headers required by App Store Connect for upload.
             */
            request_headers?: Array<{
                /**
                 * Header name.
                 */
                name: string;
                /**
                 * Header value.
                 */
                value: string;
            }> | null;
        }> | null;
    };
};
type UploadProductStoreStateScreenshotResponse = UploadProductStoreStateScreenshotResponses[keyof UploadProductStoreStateScreenshotResponses];
type EqualizeSubscriptionPricesData = {
    body: {
        /**
         * The target store for this operation.
         */
        store: 'app_store';
        /**
         * Base territory used to resolve the source price point from the
         * territory's current App Store price (alpha-2 or alpha-3 code).
         *
         */
        base_territory: string;
    };
    path: {
        /**
         * ID of the project
         */
        project_id: string;
        /**
         * ID of the product
         */
        product_id: string;
    };
    query?: never;
    url: '/projects/{project_id}/products/{product_id}/store_state/actions/equalize_subscription_prices';
};
type EqualizeSubscriptionPricesErrors = {
    /**
     * Bad request
     */
    400: Error & {
        type?: 'parameter_error' | 'invalid_request';
    };
    /**
     * Unauthorized
     */
    401: Error & {
        type?: 'authentication_error';
    };
    /**
     * Access denied
     */
    403: Error & {
        type?: 'authorization_error';
    };
    /**
     * Not found
     */
    404: Error & {
        type?: 'resource_missing';
    };
    /**
     * Conflict
     */
    409: Error & {
        type?: 'resource_already_exists' | 'idempotency_error';
    };
    /**
     * Unprocessable entity
     */
    422: Error & {
        type?: 'unprocessable_entity_error' | 'parameter_error' | 'store_error' | 'entity_references_archived_entities';
    };
    /**
     * Locked
     */
    423: Error & {
        type?: 'resource_locked_error';
    };
    /**
     * The request could not be completed because the rate limiting domain for this endpoint is currently at its limit for this project.
     */
    429: Error & {
        type?: 'rate_limit_error';
    };
    /**
     * Internal server error
     */
    500: Error & {
        type?: 'server_error';
    };
    /**
     * Internal server error
     */
    503: Error & {
        type?: 'server_error';
    };
};
type EqualizeSubscriptionPricesError = EqualizeSubscriptionPricesErrors[keyof EqualizeSubscriptionPricesErrors];
type EqualizeSubscriptionPricesResponses = {
    /**
     * Accepted. The equalization operation was queued.
     */
    202: {
        /**
         * The ID of the queued operation.
         */
        operation_id: string;
        /**
         * Current status of the queued operation.
         */
        status: 'pending';
        /**
         * Relative URL to poll operation status.
         */
        polling_url: string;
    };
};
type EqualizeSubscriptionPricesResponse = EqualizeSubscriptionPricesResponses[keyof EqualizeSubscriptionPricesResponses];

type Options<TData extends TDataShape = TDataShape, ThrowOnError extends boolean = boolean> = Options$1<TData, ThrowOnError> & {
    /**
     * You can provide a client instance returned by `createClient()` instead of
     * individual options. This might be also useful if you want to implement a
     * custom client.
     */
    client?: Client;
    /**
     * You can pass arbitrary values through the `meta` object. This can be
     * used to access values that aren't defined as part of the SDK function.
     */
    meta?: Record<string, unknown>;
};
/**
 * Get a list of paywalls
 *
 * This endpoint requires the following permission(s): <code>project_configuration:offerings:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const listPaywalls: <ThrowOnError extends boolean = false>(options: Options<ListPaywallsData, ThrowOnError>) => RequestResult<ListPaywallsResponses, ListPaywallsErrors, ThrowOnError, "fields">;
/**
 * Create a paywall
 *
 * Create a paywall for an offering of the project.
 * This endpoint requires the following permission(s): <code>project_configuration:offerings:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const createPaywall: <ThrowOnError extends boolean = false>(options: Options<CreatePaywallData, ThrowOnError>) => RequestResult<CreatePaywallResponses, CreatePaywallErrors, ThrowOnError, "fields">;
/**
 * Delete a paywall
 *
 * This endpoint requires the following permission(s): <code>project_configuration:offerings:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const deletePaywall: <ThrowOnError extends boolean = false>(options: Options<DeletePaywallData, ThrowOnError>) => RequestResult<DeletePaywallResponses, DeletePaywallErrors, ThrowOnError, "fields">;
/**
 * Get a paywall
 *
 * This endpoint requires the following permission(s): <code>project_configuration:offerings:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const getPaywall: <ThrowOnError extends boolean = false>(options: Options<GetPaywallData, ThrowOnError>) => RequestResult<GetPaywallResponses, GetPaywallErrors, ThrowOnError, "fields">;
/**
 * Get a list of the public API keys of an app
 *
 * This endpoint requires the following permission(s): <code>project_configuration:apps:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const listAppPublicApiKeys: <ThrowOnError extends boolean = false>(options: Options<ListAppPublicApiKeysData, ThrowOnError>) => RequestResult<ListAppPublicApiKeysResponses, ListAppPublicApiKeysErrors, ThrowOnError, "fields">;
/**
 * Get a list of projects
 *
 * This endpoint requires the following permission(s): <code>project_configuration:projects:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const listProjects: <ThrowOnError extends boolean = false>(options?: Options<ListProjectsData, ThrowOnError>) => RequestResult<ListProjectsResponses, ListProjectsErrors, ThrowOnError, "fields">;
/**
 * Creates a new project
 *
 * This endpoint requires the following permission(s): <code>project_configuration:projects:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const createProject: <ThrowOnError extends boolean = false>(options: Options<CreateProjectData, ThrowOnError>) => RequestResult<CreateProjectResponses, CreateProjectErrors, ThrowOnError, "fields">;
/**
 * Get a list of apps
 *
 * This endpoint requires the following permission(s): <code>project_configuration:apps:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const listApps: <ThrowOnError extends boolean = false>(options: Options<ListAppsData, ThrowOnError>) => RequestResult<ListAppsResponses, ListAppsErrors, ThrowOnError, "fields">;
/**
 * Create an app
 *
 * This endpoint requires the following permission(s): <code>project_configuration:apps:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const createApp: <ThrowOnError extends boolean = false>(options: Options<CreateAppData, ThrowOnError>) => RequestResult<CreateAppResponses, CreateAppErrors, ThrowOnError, "fields">;
/**
 * Delete an app
 *
 * This endpoint requires the following permission(s): <code>project_configuration:apps:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const deleteApp: <ThrowOnError extends boolean = false>(options: Options<DeleteAppData, ThrowOnError>) => RequestResult<DeleteAppResponses, DeleteAppErrors, ThrowOnError, "fields">;
/**
 * Get an app
 *
 * This endpoint requires the following permission(s): <code>project_configuration:apps:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const getApp: <ThrowOnError extends boolean = false>(options: Options<GetAppData, ThrowOnError>) => RequestResult<GetAppResponses, GetAppErrors, ThrowOnError, "fields">;
/**
 * Update an app
 *
 * This endpoint requires the following permission(s): <code>project_configuration:apps:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const updateApp: <ThrowOnError extends boolean = false>(options: Options<UpdateAppData, ThrowOnError>) => RequestResult<UpdateAppResponses, UpdateAppErrors, ThrowOnError, "fields">;
/**
 * Get the StoreKit configuration for an app
 *
 * This endpoint requires the following permission(s): <code>project_configuration:apps:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const getAppStorekitConfig: <ThrowOnError extends boolean = false>(options: Options<GetAppStorekitConfigData, ThrowOnError>) => RequestResult<GetAppStorekitConfigResponses, GetAppStorekitConfigErrors, ThrowOnError, "fields">;
/**
 * List audit logs
 *
 * This endpoint requires the following permission(s): <code>project_configuration:audit_logs:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const listAuditLogs: <ThrowOnError extends boolean = false>(options: Options<ListAuditLogsData, ThrowOnError>) => RequestResult<ListAuditLogsResponses, ListAuditLogsErrors, ThrowOnError, "fields">;
/**
 * Get a list of collaborators
 *
 * This endpoint requires the following permission(s): <code>project_configuration:collaborators:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const listCollaborators: <ThrowOnError extends boolean = false>(options: Options<ListCollaboratorsData, ThrowOnError>) => RequestResult<ListCollaboratorsResponses, ListCollaboratorsErrors, ThrowOnError, "fields">;
/**
 * Get a list of customers
 *
 * This endpoint requires the following permission(s): <code>customer_information:customers:read</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const listCustomers: <ThrowOnError extends boolean = false>(options: Options<ListCustomersData, ThrowOnError>) => RequestResult<ListCustomersResponses, ListCustomersErrors, ThrowOnError, "fields">;
/**
 * Create a customer
 *
 * This endpoint requires the following permission(s): <code>customer_information:customers:read_write</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const createCustomer: <ThrowOnError extends boolean = false>(options: Options<CreateCustomerData, ThrowOnError>) => RequestResult<CreateCustomerResponses, CreateCustomerErrors, ThrowOnError, "fields">;
/**
 * Delete a customer
 *
 * This endpoint requires the following permission(s): <code>customer_information:customers:read_write</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const deleteCustomer: <ThrowOnError extends boolean = false>(options: Options<DeleteCustomerData, ThrowOnError>) => RequestResult<DeleteCustomerResponses, DeleteCustomerErrors, ThrowOnError, "fields">;
/**
 * Get a customer
 *
 * This endpoint requires the following permission(s): <code>customer_information:customers:read</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const getCustomer: <ThrowOnError extends boolean = false>(options: Options<GetCustomerData, ThrowOnError>) => RequestResult<GetCustomerResponses, GetCustomerErrors, ThrowOnError, "fields">;
/**
 * Transfer customer's subscriptions and one-time purchases to another customer
 *
 * This endpoint requires the following permission(s): <code>customer_information:customers:read_write</code>, <code>customer_information:subscriptions:read_write</code>, <code>customer_information:purchases:read_write</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const transferCustomerData: <ThrowOnError extends boolean = false>(options: Options<TransferCustomerDataData, ThrowOnError>) => RequestResult<TransferCustomerDataResponses, TransferCustomerDataErrors, ThrowOnError, "fields">;
/**
 * Grant an entitlement to a customer
 *
 * Grants an entitlement to a customer unless one already exists. As a side effect, a promotional subscription is created. This endpoint requires the following permission(s): <code>customer_information:customers:read_write</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const grantCustomerEntitlement: <ThrowOnError extends boolean = false>(options: Options<GrantCustomerEntitlementData, ThrowOnError>) => RequestResult<GrantCustomerEntitlementResponses, GrantCustomerEntitlementErrors, ThrowOnError, "fields">;
/**
 * Revoke a granted entitlement from a customer
 *
 * Revokes a granted entitlement from a customer. As a side effect, the promotional subscription associated with the granted entitlement is expired. This endpoint requires the following permission(s): <code>customer_information:customers:read_write</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const revokeCustomerGrantedEntitlement: <ThrowOnError extends boolean = false>(options: Options<RevokeCustomerGrantedEntitlementData, ThrowOnError>) => RequestResult<RevokeCustomerGrantedEntitlementResponses, RevokeCustomerGrantedEntitlementErrors, ThrowOnError, "fields">;
/**
 * Assign or clear an offering override for a customer
 *
 * This endpoint requires the following permission(s): <code>project_configuration:offerings:read</code>, <code>customer_information:customers:read_write</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const assignCustomerOffering: <ThrowOnError extends boolean = false>(options: Options<AssignCustomerOfferingData, ThrowOnError>) => RequestResult<AssignCustomerOfferingResponses, AssignCustomerOfferingErrors, ThrowOnError, "fields">;
/**
 * List webhook integrations
 *
 * This endpoint requires the following permission(s): <code>project_configuration:integrations:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const listWebhookIntegrations: <ThrowOnError extends boolean = false>(options: Options<ListWebhookIntegrationsData, ThrowOnError>) => RequestResult<ListWebhookIntegrationsResponses, ListWebhookIntegrationsErrors, ThrowOnError, "fields">;
/**
 * Create a webhook integration
 *
 * This endpoint requires the following permission(s): <code>project_configuration:integrations:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const createWebhookIntegration: <ThrowOnError extends boolean = false>(options: Options<CreateWebhookIntegrationData, ThrowOnError>) => RequestResult<CreateWebhookIntegrationResponses, CreateWebhookIntegrationErrors, ThrowOnError, "fields">;
/**
 * Delete a webhook integration
 *
 * This endpoint requires the following permission(s): <code>project_configuration:integrations:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const deleteWebhookIntegration: <ThrowOnError extends boolean = false>(options: Options<DeleteWebhookIntegrationData, ThrowOnError>) => RequestResult<DeleteWebhookIntegrationResponses, DeleteWebhookIntegrationErrors, ThrowOnError, "fields">;
/**
 * Get a webhook integration
 *
 * This endpoint requires the following permission(s): <code>project_configuration:integrations:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const getWebhookIntegration: <ThrowOnError extends boolean = false>(options: Options<GetWebhookIntegrationData, ThrowOnError>) => RequestResult<GetWebhookIntegrationResponses, GetWebhookIntegrationErrors, ThrowOnError, "fields">;
/**
 * Update a webhook integration
 *
 * This endpoint requires the following permission(s): <code>project_configuration:integrations:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const updateWebhookIntegration: <ThrowOnError extends boolean = false>(options: Options<UpdateWebhookIntegrationData, ThrowOnError>) => RequestResult<UpdateWebhookIntegrationResponses, UpdateWebhookIntegrationErrors, ThrowOnError, "fields">;
/**
 * Delete a product
 *
 * This endpoint requires the following permission(s): <code>project_configuration:products:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const deleteProduct: <ThrowOnError extends boolean = false>(options: Options<DeleteProductData, ThrowOnError>) => RequestResult<DeleteProductResponses, DeleteProductErrors, ThrowOnError, "fields">;
/**
 * Get a product
 *
 * This endpoint requires the following permission(s): <code>project_configuration:products:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const getProduct: <ThrowOnError extends boolean = false>(options: Options<GetProductData, ThrowOnError>) => RequestResult<GetProductResponses, GetProductErrors, ThrowOnError, "fields">;
/**
 * Update a product
 *
 * This endpoint requires the following permission(s): <code>project_configuration:products:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const updateProduct: <ThrowOnError extends boolean = false>(options: Options<UpdateProductData, ThrowOnError>) => RequestResult<UpdateProductResponses, UpdateProductErrors, ThrowOnError, "fields">;
/**
 * Archive a product
 *
 * Archives a product (makes it inactive).
 * This endpoint requires the following permission(s): <code>project_configuration:products:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const archiveProduct: <ThrowOnError extends boolean = false>(options: Options<ArchiveProductData, ThrowOnError>) => RequestResult<ArchiveProductResponses, ArchiveProductErrors, ThrowOnError, "fields">;
/**
 * Unarchive a product
 *
 * Unarchives a product (makes it active).
 * This endpoint requires the following permission(s): <code>project_configuration:products:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const unarchiveProduct: <ThrowOnError extends boolean = false>(options: Options<UnarchiveProductData, ThrowOnError>) => RequestResult<UnarchiveProductResponses, UnarchiveProductErrors, ThrowOnError, "fields">;
/**
 * Push a product to the store
 *
 * Push a product to the App Store.
 *
 * **For subscription products**: You must provide store information including duration and subscription group details.
 *
 * **For in-app purchase products** (consumable, non-consumable, non-renewing subscription): No request body is required.
 * This endpoint requires the following permission(s): <code>project_configuration:products:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const createProductInStore: <ThrowOnError extends boolean = false>(options: Options<CreateProductInStoreData, ThrowOnError>) => RequestResult<CreateProductInStoreResponses, CreateProductInStoreErrors, ThrowOnError, "fields">;
/**
 * Get a list of products
 *
 * This endpoint requires the following permission(s): <code>project_configuration:products:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const listProducts: <ThrowOnError extends boolean = false>(options: Options<ListProductsData, ThrowOnError>) => RequestResult<ListProductsResponses, ListProductsErrors, ThrowOnError, "fields">;
/**
 * Create a product
 *
 * <div class="theme-admonition theme-admonition-info alert alert--warning">
 * <div class="heading">Warning</div>
 * <div>This endpoint does not allow to create Web Billing products.</div>
 * This endpoint requires the following permission(s): <code>project_configuration:products:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const createProduct: <ThrowOnError extends boolean = false>(options: Options<CreateProductData, ThrowOnError>) => RequestResult<CreateProductResponses, CreateProductErrors, ThrowOnError, "fields">;
/**
 * Get a list of virtual currencies
 *
 * This endpoint requires the following permission(s): <code>project_configuration:virtual_currencies:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const listVirtualCurrencies: <ThrowOnError extends boolean = false>(options: Options<ListVirtualCurrenciesData, ThrowOnError>) => RequestResult<ListVirtualCurrenciesResponses, ListVirtualCurrenciesErrors, ThrowOnError, "fields">;
/**
 * Create a virtual currency
 *
 * This endpoint requires the following permission(s): <code>project_configuration:virtual_currencies:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const createVirtualCurrency: <ThrowOnError extends boolean = false>(options: Options<CreateVirtualCurrencyData, ThrowOnError>) => RequestResult<CreateVirtualCurrencyResponses, CreateVirtualCurrencyErrors, ThrowOnError, "fields">;
/**
 * Delete a virtual currency
 *
 * This endpoint requires the following permission(s): <code>project_configuration:virtual_currencies:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const deleteVirtualCurrency: <ThrowOnError extends boolean = false>(options: Options<DeleteVirtualCurrencyData, ThrowOnError>) => RequestResult<DeleteVirtualCurrencyResponses, DeleteVirtualCurrencyErrors, ThrowOnError, "fields">;
/**
 * Get a virtual currency
 *
 * This endpoint requires the following permission(s): <code>project_configuration:virtual_currencies:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const getVirtualCurrency: <ThrowOnError extends boolean = false>(options: Options<GetVirtualCurrencyData, ThrowOnError>) => RequestResult<GetVirtualCurrencyResponses, GetVirtualCurrencyErrors, ThrowOnError, "fields">;
/**
 * Update a virtual currency
 *
 * This endpoint requires the following permission(s): <code>project_configuration:virtual_currencies:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const updateVirtualCurrency: <ThrowOnError extends boolean = false>(options: Options<UpdateVirtualCurrencyData, ThrowOnError>) => RequestResult<UpdateVirtualCurrencyResponses, UpdateVirtualCurrencyErrors, ThrowOnError, "fields">;
/**
 * Archive a virtual currency
 *
 * Archives a virtual currency (makes it inactive).
 * This endpoint requires the following permission(s): <code>project_configuration:virtual_currencies:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const archiveVirtualCurrency: <ThrowOnError extends boolean = false>(options: Options<ArchiveVirtualCurrencyData, ThrowOnError>) => RequestResult<ArchiveVirtualCurrencyResponses, ArchiveVirtualCurrencyErrors, ThrowOnError, "fields">;
/**
 * Unarchive a virtual currency
 *
 * Unarchives a virtual currency (makes it active).
 * This endpoint requires the following permission(s): <code>project_configuration:virtual_currencies:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const unarchiveVirtualCurrency: <ThrowOnError extends boolean = false>(options: Options<UnarchiveVirtualCurrencyData, ThrowOnError>) => RequestResult<UnarchiveVirtualCurrencyResponses, UnarchiveVirtualCurrencyErrors, ThrowOnError, "fields">;
/**
 * Delete an entitlement
 *
 * This endpoint requires the following permission(s): <code>project_configuration:entitlements:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const deleteEntitlement: <ThrowOnError extends boolean = false>(options: Options<DeleteEntitlementData, ThrowOnError>) => RequestResult<DeleteEntitlementResponses, DeleteEntitlementErrors, ThrowOnError, "fields">;
/**
 * Get an entitlement
 *
 * This endpoint requires the following permission(s): <code>project_configuration:entitlements:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const getEntitlement: <ThrowOnError extends boolean = false>(options: Options<GetEntitlementData, ThrowOnError>) => RequestResult<GetEntitlementResponses, GetEntitlementErrors, ThrowOnError, "fields">;
/**
 * Update an entitlement
 *
 * This endpoint requires the following permission(s): <code>project_configuration:entitlements:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const updateEntitlement: <ThrowOnError extends boolean = false>(options: Options<UpdateEntitlementData, ThrowOnError>) => RequestResult<UpdateEntitlementResponses, UpdateEntitlementErrors, ThrowOnError, "fields">;
/**
 * Get a list of entitlements
 *
 * This endpoint requires the following permission(s): <code>project_configuration:entitlements:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const listEntitlements: <ThrowOnError extends boolean = false>(options: Options<ListEntitlementsData, ThrowOnError>) => RequestResult<ListEntitlementsResponses, ListEntitlementsErrors, ThrowOnError, "fields">;
/**
 * Create an entitlement
 *
 * This endpoint requires the following permission(s): <code>project_configuration:entitlements:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const createEntitlement: <ThrowOnError extends boolean = false>(options: Options<CreateEntitlementData, ThrowOnError>) => RequestResult<CreateEntitlementResponses, CreateEntitlementErrors, ThrowOnError, "fields">;
/**
 * Get a list of products attached to a given entitlement
 *
 * This endpoint requires the following permission(s): <code>project_configuration:entitlements:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const getProductsFromEntitlement: <ThrowOnError extends boolean = false>(options: Options<GetProductsFromEntitlementData, ThrowOnError>) => RequestResult<GetProductsFromEntitlementResponses, GetProductsFromEntitlementErrors, ThrowOnError, "fields">;
/**
 * Archive an entitlement
 *
 * Archives an entitlement (makes it inactive).
 * This endpoint requires the following permission(s): <code>project_configuration:entitlements:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const archiveEntitlement: <ThrowOnError extends boolean = false>(options: Options<ArchiveEntitlementData, ThrowOnError>) => RequestResult<ArchiveEntitlementResponses, ArchiveEntitlementErrors, ThrowOnError, "fields">;
/**
 * Unarchive an entitlement
 *
 * Unarchives an entitlement (makes it active).
 * This endpoint requires the following permission(s): <code>project_configuration:entitlements:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const unarchiveEntitlement: <ThrowOnError extends boolean = false>(options: Options<UnarchiveEntitlementData, ThrowOnError>) => RequestResult<UnarchiveEntitlementResponses, UnarchiveEntitlementErrors, ThrowOnError, "fields">;
/**
 * Attach a set of products to an entitlement
 *
 * This endpoint requires the following permission(s): <code>project_configuration:entitlements:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const attachProductsToEntitlement: <ThrowOnError extends boolean = false>(options: Options<AttachProductsToEntitlementData, ThrowOnError>) => RequestResult<AttachProductsToEntitlementResponses, AttachProductsToEntitlementErrors, ThrowOnError, "fields">;
/**
 * Detach a set of product from an entitlement
 *
 * This endpoint requires the following permission(s): <code>project_configuration:entitlements:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const detachProductsFromEntitlement: <ThrowOnError extends boolean = false>(options: Options<DetachProductsFromEntitlementData, ThrowOnError>) => RequestResult<DetachProductsFromEntitlementResponses, DetachProductsFromEntitlementErrors, ThrowOnError, "fields">;
/**
 * Delete an offering and its attached packages
 *
 * This endpoint requires the following permission(s): <code>project_configuration:offerings:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const deleteOffering: <ThrowOnError extends boolean = false>(options: Options<DeleteOfferingData, ThrowOnError>) => RequestResult<DeleteOfferingResponses, DeleteOfferingErrors, ThrowOnError, "fields">;
/**
 * Get an offering
 *
 * This endpoint requires the following permission(s): <code>project_configuration:offerings:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const getOffering: <ThrowOnError extends boolean = false>(options: Options<GetOfferingData, ThrowOnError>) => RequestResult<GetOfferingResponses, GetOfferingErrors, ThrowOnError, "fields">;
/**
 * Update an offering
 *
 * This endpoint requires the following permission(s): <code>project_configuration:offerings:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const updateOffering: <ThrowOnError extends boolean = false>(options: Options<UpdateOfferingData, ThrowOnError>) => RequestResult<UpdateOfferingResponses, UpdateOfferingErrors, ThrowOnError, "fields">;
/**
 * Archive an offering
 *
 * Archives an offering (makes it inactive).
 * This endpoint requires the following permission(s): <code>project_configuration:offerings:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const archiveOffering: <ThrowOnError extends boolean = false>(options: Options<ArchiveOfferingData, ThrowOnError>) => RequestResult<ArchiveOfferingResponses, ArchiveOfferingErrors, ThrowOnError, "fields">;
/**
 * Unarchive an offering
 *
 * Unarchives an offering (makes it active).
 * This endpoint requires the following permission(s): <code>project_configuration:offerings:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const unarchiveOffering: <ThrowOnError extends boolean = false>(options: Options<UnarchiveOfferingData, ThrowOnError>) => RequestResult<UnarchiveOfferingResponses, UnarchiveOfferingErrors, ThrowOnError, "fields">;
/**
 * Get a list of offerings
 *
 * This endpoint requires the following permission(s): <code>project_configuration:offerings:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const listOfferings: <ThrowOnError extends boolean = false>(options: Options<ListOfferingsData, ThrowOnError>) => RequestResult<ListOfferingsResponses, ListOfferingsErrors, ThrowOnError, "fields">;
/**
 * Create an offering
 *
 * This endpoint requires the following permission(s): <code>project_configuration:offerings:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const createOffering: <ThrowOnError extends boolean = false>(options: Options<CreateOfferingData, ThrowOnError>) => RequestResult<CreateOfferingResponses, CreateOfferingErrors, ThrowOnError, "fields">;
/**
 * Delete a package
 *
 * This endpoint requires the following permission(s): <code>project_configuration:packages:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const deletePackageFromOffering: <ThrowOnError extends boolean = false>(options: Options<DeletePackageFromOfferingData, ThrowOnError>) => RequestResult<DeletePackageFromOfferingResponses, DeletePackageFromOfferingErrors, ThrowOnError, "fields">;
/**
 * Get a package
 *
 * This endpoint requires the following permission(s): <code>project_configuration:packages:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const getPackage: <ThrowOnError extends boolean = false>(options: Options<GetPackageData, ThrowOnError>) => RequestResult<GetPackageResponses, GetPackageErrors, ThrowOnError, "fields">;
/**
 * Update a package
 *
 * This endpoint requires the following permission(s): <code>project_configuration:packages:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const updatePackage: <ThrowOnError extends boolean = false>(options: Options<UpdatePackageData, ThrowOnError>) => RequestResult<UpdatePackageResponses, UpdatePackageErrors, ThrowOnError, "fields">;
/**
 * Get a list of packages in an offering
 *
 * This endpoint requires the following permission(s): <code>project_configuration:packages:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const listPackages: <ThrowOnError extends boolean = false>(options: Options<ListPackagesData, ThrowOnError>) => RequestResult<ListPackagesResponses, ListPackagesErrors, ThrowOnError, "fields">;
/**
 * Create a package
 *
 * This endpoint requires the following permission(s): <code>project_configuration:packages:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const createPackages: <ThrowOnError extends boolean = false>(options: Options<CreatePackagesData, ThrowOnError>) => RequestResult<CreatePackagesResponses, CreatePackagesErrors, ThrowOnError, "fields">;
/**
 * Get a list of products attached to a given package of an offering
 *
 * This endpoint requires the following permission(s): <code>project_configuration:packages:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const getProductsFromPackage: <ThrowOnError extends boolean = false>(options: Options<GetProductsFromPackageData, ThrowOnError>) => RequestResult<GetProductsFromPackageResponses, GetProductsFromPackageErrors, ThrowOnError, "fields">;
/**
 * Attach a set of products to a package
 *
 * This endpoint requires the following permission(s): <code>project_configuration:packages:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const attachProductsToPackage: <ThrowOnError extends boolean = false>(options: Options<AttachProductsToPackageData, ThrowOnError>) => RequestResult<AttachProductsToPackageResponses, AttachProductsToPackageErrors, ThrowOnError, "fields">;
/**
 * Detach a set of products from a package
 *
 * This endpoint requires the following permission(s): <code>project_configuration:packages:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const detachProductsFromPackage: <ThrowOnError extends boolean = false>(options: Options<DetachProductsFromPackageData, ThrowOnError>) => RequestResult<DetachProductsFromPackageResponses, DetachProductsFromPackageErrors, ThrowOnError, "fields">;
/**
 * Get a subscription
 *
 * This endpoint requires the following permission(s): <code>customer_information:subscriptions:read</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const getSubscription: <ThrowOnError extends boolean = false>(options: Options<GetSubscriptionData, ThrowOnError>) => RequestResult<GetSubscriptionResponses, GetSubscriptionErrors, ThrowOnError, "fields">;
/**
 * Get a Play Store or App Store subscription's transactions
 *
 * This endpoint requires the following permission(s): <code>customer_information:subscriptions:read</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const getPlayStoreOrAppStoreSubscriptionTransactions: <ThrowOnError extends boolean = false>(options: Options<GetPlayStoreOrAppStoreSubscriptionTransactionsData, ThrowOnError>) => RequestResult<GetPlayStoreOrAppStoreSubscriptionTransactionsResponses, GetPlayStoreOrAppStoreSubscriptionTransactionsErrors, ThrowOnError, "fields">;
/**
 * Refund a Play Store subscription's transaction
 *
 * Refund a Play Store subscription's transaction. This endpoint does not cancel the subscription or revoke access to it.
 * This endpoint requires the following permission(s): <code>customer_information:subscriptions:read_write</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const refundPlayStoreSubscriptionTransaction: <ThrowOnError extends boolean = false>(options: Options<RefundPlayStoreSubscriptionTransactionData, ThrowOnError>) => RequestResult<RefundPlayStoreSubscriptionTransactionResponses, RefundPlayStoreSubscriptionTransactionErrors, ThrowOnError, "fields">;
/**
 * Get a list of entitlements associated with a subscription
 *
 * Lists all Entitlements granted by a Subscription.
 * This endpoint requires the following permission(s): <code>customer_information:subscriptions:read</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const listSubscriptionEntitlements: <ThrowOnError extends boolean = false>(options: Options<ListSubscriptionEntitlementsData, ThrowOnError>) => RequestResult<ListSubscriptionEntitlementsResponses, ListSubscriptionEntitlementsErrors, ThrowOnError, "fields">;
/**
 * Cancel an active Web Billing subscription
 *
 * Cancel an active Web Billing subscription. The customer will lose access to the associated entitlements at the end of the current period.
 * This endpoint requires the following permission(s): <code>customer_information:subscriptions:read_write</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const cancelSubscription: <ThrowOnError extends boolean = false>(options: Options<CancelSubscriptionData, ThrowOnError>) => RequestResult<CancelSubscriptionResponses, CancelSubscriptionErrors, ThrowOnError, "fields">;
/**
 * Refund an active Web Billing subscription
 *
 * Cancel a Web Billing subscription by refunding the most recent payment. The customer will immediately lose access to the associated entitlements.
 * This endpoint requires the following permission(s): <code>customer_information:subscriptions:read_write</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const refundSubscription: <ThrowOnError extends boolean = false>(options: Options<RefundSubscriptionData, ThrowOnError>) => RequestResult<RefundSubscriptionResponses, RefundSubscriptionErrors, ThrowOnError, "fields">;
/**
 * Get an authenticated Web Billing customer portal URL
 *
 * Get a secure, single-use URL that allows customers to access their Web Billing customer portal.
 * This endpoint requires the following permission(s): <code>customer_information:subscriptions:read</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const getAuthorizedSubscriptionManagementUrl: <ThrowOnError extends boolean = false>(options: Options<GetAuthorizedSubscriptionManagementUrlData, ThrowOnError>) => RequestResult<GetAuthorizedSubscriptionManagementUrlResponses, GetAuthorizedSubscriptionManagementUrlErrors, ThrowOnError, "fields">;
/**
 * Get a list of subscriptions associated with a customer
 *
 * This endpoint requires the following permission(s): <code>customer_information:subscriptions:read</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const listSubscriptions: <ThrowOnError extends boolean = false>(options: Options<ListSubscriptionsData, ThrowOnError>) => RequestResult<ListSubscriptionsResponses, ListSubscriptionsErrors, ThrowOnError, "fields">;
/**
 * Get a purchase
 *
 * This endpoint requires the following permission(s): <code>customer_information:purchases:read</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const getPurchase: <ThrowOnError extends boolean = false>(options: Options<GetPurchaseData, ThrowOnError>) => RequestResult<GetPurchaseResponses, GetPurchaseErrors, ThrowOnError, "fields">;
/**
 * Get a list of entitlements associated with a purchase
 *
 * Lists all Entitlements granted by a Purchase.
 * This endpoint requires the following permission(s): <code>customer_information:purchases:read</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const listPurchaseEntitlements: <ThrowOnError extends boolean = false>(options: Options<ListPurchaseEntitlementsData, ThrowOnError>) => RequestResult<ListPurchaseEntitlementsResponses, ListPurchaseEntitlementsErrors, ThrowOnError, "fields">;
/**
 * Refund a Web Billing purchase
 *
 * Refund a Web Billing purchase and revoke access to associated granted entitlements.
 * This endpoint requires the following permission(s): <code>customer_information:purchases:read_write</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const refundPurchase: <ThrowOnError extends boolean = false>(options: Options<RefundPurchaseData, ThrowOnError>) => RequestResult<RefundPurchaseResponses, RefundPurchaseErrors, ThrowOnError, "fields">;
/**
 * Get a list of purchases associated with a customer
 *
 * This endpoint requires the following permission(s): <code>customer_information:purchases:read</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const listPurchases: <ThrowOnError extends boolean = false>(options: Options<ListPurchasesData, ThrowOnError>) => RequestResult<ListPurchasesResponses, ListPurchasesErrors, ThrowOnError, "fields">;
/**
 * Get a list of customer's active entitlements
 *
 * This endpoint requires the following permission(s): <code>customer_information:customers:read</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const listCustomerActiveEntitlements: <ThrowOnError extends boolean = false>(options: Options<ListCustomerActiveEntitlementsData, ThrowOnError>) => RequestResult<ListCustomerActiveEntitlementsResponses, ListCustomerActiveEntitlementsErrors, ThrowOnError, "fields">;
/**
 * Get a list of the customer's aliases
 *
 * This endpoint requires the following permission(s): <code>customer_information:customers:read</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const listCustomerAliases: <ThrowOnError extends boolean = false>(options: Options<ListCustomerAliasesData, ThrowOnError>) => RequestResult<ListCustomerAliasesResponses, ListCustomerAliasesErrors, ThrowOnError, "fields">;
/**
 * Get a list of customer's virtual currencies balances
 *
 * This endpoint requires the following permission(s): <code>customer_information:purchases:read</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const listVirtualCurrenciesBalances: <ThrowOnError extends boolean = false>(options: Options<ListVirtualCurrenciesBalancesData, ThrowOnError>) => RequestResult<ListVirtualCurrenciesBalancesResponses, ListVirtualCurrenciesBalancesErrors, ThrowOnError, "fields">;
/**
 * Create a virtual currencies transaction
 *
 * This endpoint requires the following permission(s): <code>customer_information:purchases:read_write</code>. This endpoint belongs to the <strong>Virtual Currencies - Create Transaction</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const createVirtualCurrenciesTransaction: <ThrowOnError extends boolean = false>(options: Options<CreateVirtualCurrenciesTransactionData, ThrowOnError>) => RequestResult<CreateVirtualCurrenciesTransactionResponses, CreateVirtualCurrenciesTransactionErrors, ThrowOnError, "fields">;
/**
 * Update a virtual currencies balance without creating a transaction
 *
 * This endpoint requires the following permission(s): <code>customer_information:purchases:read_write</code>. This endpoint belongs to the <strong>Virtual Currencies - Create Transaction</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const updateVirtualCurrenciesBalance: <ThrowOnError extends boolean = false>(options: Options<UpdateVirtualCurrenciesBalanceData, ThrowOnError>) => RequestResult<UpdateVirtualCurrenciesBalanceResponses, UpdateVirtualCurrenciesBalanceErrors, ThrowOnError, "fields">;
/**
 * Get a list of the customer's attributes
 *
 * This endpoint requires the following permission(s): <code>customer_information:customers:read</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const listCustomerAttributes: <ThrowOnError extends boolean = false>(options: Options<ListCustomerAttributesData, ThrowOnError>) => RequestResult<ListCustomerAttributesResponses, ListCustomerAttributesErrors, ThrowOnError, "fields">;
/**
 * Set a customer's attributes
 *
 * This endpoint requires the following permission(s): <code>customer_information:customers:read_write</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const setCustomerAttributes: <ThrowOnError extends boolean = false>(options: Options<SetCustomerAttributesData, ThrowOnError>) => RequestResult<SetCustomerAttributesResponses, SetCustomerAttributesErrors, ThrowOnError, "fields">;
/**
 * Get a list of the customer's invoices
 *
 * This endpoint requires the following permission(s): <code>customer_information:invoices:read</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const listCustomerInvoices: <ThrowOnError extends boolean = false>(options: Options<ListCustomerInvoicesData, ThrowOnError>) => RequestResult<ListCustomerInvoicesResponses, ListCustomerInvoicesErrors, ThrowOnError, "fields">;
/**
 * Get an invoice
 *
 * This endpoint requires the following permission(s): <code>customer_information:invoices:read</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const getInvoice: <ThrowOnError extends boolean = false>(options: Options<GetInvoiceData, ThrowOnError>) => RequestResult<unknown, GetInvoiceErrors, ThrowOnError, "fields">;
/**
 * Get overview metrics for a project
 *
 * This endpoint requires the following permission(s): <code>charts_metrics:overview:read</code>. This endpoint belongs to the <strong>Charts & Metrics</strong> domain, which has a default rate limit of <strong>15 requests per minute</strong>.
 */
declare const getOverviewMetrics: <ThrowOnError extends boolean = false>(options: Options<GetOverviewMetricsData, ThrowOnError>) => RequestResult<GetOverviewMetricsResponses, GetOverviewMetricsErrors, ThrowOnError, "fields">;
/**
 * Get chart data
 *
 * Returns time-series data for a specific chart.
 *
 * **Response Structure**
 *
 * The response includes:
 * - Chart metadata (category, display_name, description)
 * - Time boundaries (start_date, end_date, last_computed_at)
 * - Data values (array of data points)
 * - Summary statistics
 * - Segment information (when segmented)
 *
 * **Chart Types**
 *
 * Different charts may return data in slightly different formats:
 * - Standard charts: values as arrays of data points with timestamps
 * - Cohort charts: values include cohort-specific data structures
 * - Segmented charts: include segment information in the response
 *
 * **Filtering and Segmentation**
 *
 * Use the `/charts/{chart_name}/options` endpoint to discover available
 * filters and segments for a specific chart before making requests.
 *
 * Filter parameters vary by chart and can be passed as additional query parameters.
 *
 * **Aggregation**
 *
 * Use `aggregate` to request summary-only output for supported charts.
 * When `aggregate` is provided, `values` is returned as an empty array and
 * `summary` includes only the requested aggregate operations.
 *
 * **Incomplete data**
 * For the most recent periods, data may be flagged as incomplete, and may not be appropriate to use for analysis.
 * This endpoint requires the following permission(s): <code>charts_metrics:charts:read</code>. This endpoint belongs to the <strong>Charts & Metrics</strong> domain, which has a default rate limit of <strong>15 requests per minute</strong>.
 */
declare const getChartData: <ThrowOnError extends boolean = false>(options: Options<GetChartDataData, ThrowOnError>) => RequestResult<GetChartDataResponses, GetChartDataErrors, ThrowOnError, "fields">;
/**
 * Get available options for a chart
 *
 * Returns configuration options for a specific chart.
 *
 * Use this endpoint to discover:
 * - **Resolutions**: Available time granularities (day, week, month, etc.)
 * - **Segments**: Dimensions you can segment the data by (country, store, product, etc.)
 * - **Filters**: Available filters and their possible values
 *
 * The options returned are specific to the chart and may vary based on
 * your project's data and configuration.
 *
 * **Usage**
 *
 * Call this endpoint before requesting chart data to:
 * 1. Build dynamic filter UIs
 * 2. Validate parameters before making chart data requests
 * 3. Discover available dimensions for analysis
 * . This endpoint requires the following permission(s): <code>charts_metrics:charts:read</code>. This endpoint belongs to the <strong>Charts & Metrics</strong> domain, which has a default rate limit of <strong>15 requests per minute</strong>.
 */
declare const getChartOptions: <ThrowOnError extends boolean = false>(options: Options<GetChartOptionsData, ThrowOnError>) => RequestResult<GetChartOptionsResponses, GetChartOptionsErrors, ThrowOnError, "fields">;
/**
 * Search subscriptions by store subscription identifier
 *
 * Search for a subscription by any of its associated `store_subscription_identifier` values, whether from a past or current subscription period.
 *
 * For example, this may include the `transactionId` of any transaction in an Apple App Store subscription, or any order ID from a Google Play Store subscription.
 * This endpoint requires the following permission(s): <code>customer_information:subscriptions:read</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const searchSubscriptions: <ThrowOnError extends boolean = false>(options: Options<SearchSubscriptionsData, ThrowOnError>) => RequestResult<SearchSubscriptionsResponses, SearchSubscriptionsErrors, ThrowOnError, "fields">;
/**
 * Search one-time purchases by store purchase identifier
 *
 * Search for a one-time purchases by any of its associated `store_purchase_identifier` values.
 *
 * For example, this may include the `transactionId` of any transaction in an Apple App Store purchase, or any order ID from a Google Play Store purchase.
 * This endpoint requires the following permission(s): <code>customer_information:purchases:read</code>. This endpoint belongs to the <strong>Customer Information</strong> domain, which has a default rate limit of <strong>480 requests per minute</strong>.
 */
declare const searchPurchases: <ThrowOnError extends boolean = false>(options: Options<SearchPurchasesData, ThrowOnError>) => RequestResult<SearchPurchasesResponses, SearchPurchasesErrors, ThrowOnError, "fields">;
/**
 * Get a product store state
 *
 * Returns the current ProductStoreState by reading live data from the store.
 * This endpoint requires the following permission(s): <code>project_configuration:products:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const getProductStoreState: <ThrowOnError extends boolean = false>(options: Options<GetProductStoreStateData, ThrowOnError>) => RequestResult<GetProductStoreStateResponses, GetProductStoreStateErrors, ThrowOnError, "fields">;
/**
 * Set a product store state
 *
 * Accepts desired store metadata for a product and enqueues an asynchronous
 * apply operation. Supports partial updates: only provided fields are applied,
 * omitted fields leave the existing state in App Store Connect unchanged.
 * For map fields, keys follow patch semantics:
 * - omitted key: no-op (preserves existing state)
 * - key with null value: delete that entry in App Store Connect
 * - key with object value: create or update
 * `territories` uses `true`/`false` instead of null (true = available,
 * false = remove). `territory_prices` does not support deletion because
 * Apple does not allow removing individual territory prices — override
 * with a new `amount_micros` value instead.
 * Exception: a placeholder review screenshot is always uploaded if the product
 * does not have one, regardless of whether review_information is provided.
 *
 * `store_state.trial_offer` requires at least one available territory.
 * If availability is omitted, the current territories in App Store Connect
 * are used. If no territories exist, the request will fail.
 *
 * If the product does not exist yet in the target store, the apply flow will
 * create it first and then apply availability, pricing, and localization state.
 * For subscription create-if-missing flows, provide `common.duration`.
 * Optionally set `store_state.subscription_group_name` to choose the target
 * subscription group name at creation time.
 * This endpoint requires the following permission(s): <code>project_configuration:products:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const setProductStoreState: <ThrowOnError extends boolean = false>(options: Options<SetProductStoreStateData, ThrowOnError>) => RequestResult<SetProductStoreStateResponses, SetProductStoreStateErrors, ThrowOnError, "fields">;
/**
 * Get a product store state operation
 *
 * Polls status/result of async operation started by POST /store_state.
 * This endpoint requires the following permission(s): <code>project_configuration:products:read</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const getProductStoreStateOperation: <ThrowOnError extends boolean = false>(options: Options<GetProductStoreStateOperationData, ThrowOnError>) => RequestResult<GetProductStoreStateOperationResponses, GetProductStoreStateOperationErrors, ThrowOnError, "fields">;
/**
 * Reserve a product store state screenshot upload
 *
 * Reserves an App Store Connect review screenshot upload slot for an existing
 * product and returns upload operations that the client can use to upload
 * screenshot bytes directly to Apple.
 *
 * After upload, pass `screenshot_id` and `source_file_checksum` in
 * `POST /store_state` under `store_state.review_information.screenshot`.
 * This endpoint requires the following permission(s): <code>project_configuration:products:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const uploadProductStoreStateScreenshot: <ThrowOnError extends boolean = false>(options: Options<UploadProductStoreStateScreenshotData, ThrowOnError>) => RequestResult<UploadProductStoreStateScreenshotResponses, UploadProductStoreStateScreenshotErrors, ThrowOnError, "fields">;
/**
 * Equalize subscription prices for missing territories
 *
 * Enqueues an asynchronous operation that fills missing App Store subscription
 * territory prices using Apple's equalized price points derived from the
 * current price configured in a base territory.
 *
 * This action does not modify sale availability. It only creates missing
 * subscription prices.
 * This endpoint requires the following permission(s): <code>project_configuration:products:read_write</code>. This endpoint belongs to the <strong>Project Configuration</strong> domain, which has a default rate limit of <strong>60 requests per minute</strong>.
 */
declare const equalizeSubscriptionPrices: <ThrowOnError extends boolean = false>(options: Options<EqualizeSubscriptionPricesData, ThrowOnError>) => RequestResult<EqualizeSubscriptionPricesResponses, EqualizeSubscriptionPricesErrors, ThrowOnError, "fields">;

export { type AmazonApp, type AmazonAppCreate, type App, type AppCreate, type AppStoreApp, type AppStoreAppCreate, type ArchiveEntitlementData, type ArchiveEntitlementError, type ArchiveEntitlementErrors, type ArchiveEntitlementResponse, type ArchiveEntitlementResponses, type ArchiveOfferingData, type ArchiveOfferingError, type ArchiveOfferingErrors, type ArchiveOfferingResponse, type ArchiveOfferingResponses, type ArchiveProductData, type ArchiveProductError, type ArchiveProductErrors, type ArchiveProductResponse, type ArchiveProductResponses, type ArchiveVirtualCurrencyData, type ArchiveVirtualCurrencyError, type ArchiveVirtualCurrencyErrors, type ArchiveVirtualCurrencyResponse, type ArchiveVirtualCurrencyResponses, type AssignCustomerOfferingData, type AssignCustomerOfferingError, type AssignCustomerOfferingErrors, type AssignCustomerOfferingResponses, type AttachProductsToEntitlementData, type AttachProductsToEntitlementError, type AttachProductsToEntitlementErrors, type AttachProductsToEntitlementResponse, type AttachProductsToEntitlementResponses, type AttachProductsToPackageData, type AttachProductsToPackageError, type AttachProductsToPackageErrors, type AttachProductsToPackageResponse, type AttachProductsToPackageResponses, type AuditLog, type AuthenticatedManagementUrl, type CancelSubscriptionData, type CancelSubscriptionError, type CancelSubscriptionErrors, type CancelSubscriptionResponse, type CancelSubscriptionResponses, type ChartData, type ChartFilterOption, type ChartOptions, type ChartSegmentOption, type ClientOptions, type Collaborator, Country, type CreateAppData, type CreateAppError, type CreateAppErrors, type CreateAppResponse, type CreateAppResponses, type CreateAppStoreConnectInAppPurchaseInput, type CreateAppStoreConnectSubscriptionInput, type CreateCustomerData, type CreateCustomerError, type CreateCustomerErrors, type CreateCustomerResponse, type CreateCustomerResponses, type CreateEntitlementData, type CreateEntitlementError, type CreateEntitlementErrors, type CreateEntitlementResponse, type CreateEntitlementResponses, type CreateOfferingData, type CreateOfferingError, type CreateOfferingErrors, type CreateOfferingResponse, type CreateOfferingResponses, type CreatePackagesData, type CreatePackagesError, type CreatePackagesErrors, type CreatePackagesResponse, type CreatePackagesResponses, type CreatePaywallData, type CreatePaywallError, type CreatePaywallErrors, type CreatePaywallResponse, type CreatePaywallResponses, type CreateProductData, type CreateProductError, type CreateProductErrors, type CreateProductInStoreData, type CreateProductInStoreError, type CreateProductInStoreErrors, type CreateProductInStoreResponse, type CreateProductInStoreResponses, type CreateProductResponse, type CreateProductResponses, type CreateProjectData, type CreateProjectError, type CreateProjectErrors, type CreateProjectResponse, type CreateProjectResponses, type CreateVirtualCurrenciesTransactionData, type CreateVirtualCurrenciesTransactionError, type CreateVirtualCurrenciesTransactionErrors, type CreateVirtualCurrenciesTransactionResponse, type CreateVirtualCurrenciesTransactionResponses, type CreateVirtualCurrencyData, type CreateVirtualCurrencyError, type CreateVirtualCurrencyErrors, type CreateVirtualCurrencyResponse, type CreateVirtualCurrencyResponses, type CreateWebhookIntegrationData, type CreateWebhookIntegrationError, type CreateWebhookIntegrationErrors, type CreateWebhookIntegrationInput, type CreateWebhookIntegrationResponse, type CreateWebhookIntegrationResponses, Currency, type Customer, type CustomerAlias, type CustomerAttribute, type CustomerAttributeCustomName, CustomerAttributeReservedName, type CustomerEntitlement, type DeleteAppData, type DeleteAppError, type DeleteAppErrors, type DeleteAppResponse, type DeleteAppResponses, type DeleteCustomerData, type DeleteCustomerError, type DeleteCustomerErrors, type DeleteCustomerResponse, type DeleteCustomerResponses, type DeleteEntitlementData, type DeleteEntitlementError, type DeleteEntitlementErrors, type DeleteEntitlementResponse, type DeleteEntitlementResponses, type DeleteOfferingData, type DeleteOfferingError, type DeleteOfferingErrors, type DeleteOfferingResponse, type DeleteOfferingResponses, type DeletePackageFromOfferingData, type DeletePackageFromOfferingError, type DeletePackageFromOfferingErrors, type DeletePackageFromOfferingResponse, type DeletePackageFromOfferingResponses, type DeletePaywallData, type DeletePaywallError, type DeletePaywallErrors, type DeletePaywallResponse, type DeletePaywallResponses, type DeleteProductData, type DeleteProductError, type DeleteProductErrors, type DeleteProductResponse, type DeleteProductResponses, type DeleteVirtualCurrencyData, type DeleteVirtualCurrencyError, type DeleteVirtualCurrencyErrors, type DeleteVirtualCurrencyResponse, type DeleteVirtualCurrencyResponses, type DeleteWebhookIntegrationData, type DeleteWebhookIntegrationError, type DeleteWebhookIntegrationErrors, type DeleteWebhookIntegrationResponse, type DeleteWebhookIntegrationResponses, type DeletedObject, type DetachProductsFromEntitlementData, type DetachProductsFromEntitlementError, type DetachProductsFromEntitlementErrors, type DetachProductsFromEntitlementResponse, type DetachProductsFromEntitlementResponses, type DetachProductsFromPackageData, type DetachProductsFromPackageError, type DetachProductsFromPackageErrors, type DetachProductsFromPackageResponse, type DetachProductsFromPackageResponses, Duration, EligibilityCriteria, type Entitlement, type EntityReferencesArchivedEntitiesError, Environment, type EqualizeSubscriptionPricesData, type EqualizeSubscriptionPricesError, type EqualizeSubscriptionPricesErrors, type EqualizeSubscriptionPricesResponse, type EqualizeSubscriptionPricesResponses, type Error, type ExperimentEnrollment, type GetAppData, type GetAppError, type GetAppErrors, type GetAppResponse, type GetAppResponses, type GetAppStorekitConfigData, type GetAppStorekitConfigError, type GetAppStorekitConfigErrors, type GetAppStorekitConfigResponse, type GetAppStorekitConfigResponses, type GetAuthorizedSubscriptionManagementUrlData, type GetAuthorizedSubscriptionManagementUrlError, type GetAuthorizedSubscriptionManagementUrlErrors, type GetAuthorizedSubscriptionManagementUrlResponse, type GetAuthorizedSubscriptionManagementUrlResponses, type GetChartDataData, type GetChartDataError, type GetChartDataErrors, type GetChartDataResponse, type GetChartDataResponses, type GetChartOptionsData, type GetChartOptionsError, type GetChartOptionsErrors, type GetChartOptionsResponse, type GetChartOptionsResponses, type GetCustomerData, type GetCustomerError, type GetCustomerErrors, type GetCustomerResponse, type GetCustomerResponses, type GetEntitlementData, type GetEntitlementError, type GetEntitlementErrors, type GetEntitlementResponse, type GetEntitlementResponses, type GetInvoiceData, type GetInvoiceError, type GetInvoiceErrors, type GetOfferingData, type GetOfferingError, type GetOfferingErrors, type GetOfferingResponse, type GetOfferingResponses, type GetOverviewMetricsData, type GetOverviewMetricsError, type GetOverviewMetricsErrors, type GetOverviewMetricsResponse, type GetOverviewMetricsResponses, type GetPackageData, type GetPackageError, type GetPackageErrors, type GetPackageResponse, type GetPackageResponses, type GetPaywallData, type GetPaywallError, type GetPaywallErrors, type GetPaywallResponse, type GetPaywallResponses, type GetPlayStoreOrAppStoreSubscriptionTransactionsData, type GetPlayStoreOrAppStoreSubscriptionTransactionsError, type GetPlayStoreOrAppStoreSubscriptionTransactionsErrors, type GetPlayStoreOrAppStoreSubscriptionTransactionsResponse, type GetPlayStoreOrAppStoreSubscriptionTransactionsResponses, type GetProductData, type GetProductError, type GetProductErrors, type GetProductResponse, type GetProductResponses, type GetProductStoreStateData, type GetProductStoreStateError, type GetProductStoreStateErrors, type GetProductStoreStateOperationData, type GetProductStoreStateOperationError, type GetProductStoreStateOperationErrors, type GetProductStoreStateOperationResponse, type GetProductStoreStateOperationResponses, type GetProductStoreStateResponse, type GetProductStoreStateResponses, type GetProductsFromEntitlementData, type GetProductsFromEntitlementError, type GetProductsFromEntitlementErrors, type GetProductsFromEntitlementResponse, type GetProductsFromEntitlementResponses, type GetProductsFromPackageData, type GetProductsFromPackageError, type GetProductsFromPackageErrors, type GetProductsFromPackageResponse, type GetProductsFromPackageResponses, type GetPurchaseData, type GetPurchaseError, type GetPurchaseErrors, type GetPurchaseResponse, type GetPurchaseResponses, type GetSubscriptionData, type GetSubscriptionError, type GetSubscriptionErrors, type GetSubscriptionResponse, type GetSubscriptionResponses, type GetVirtualCurrencyData, type GetVirtualCurrencyError, type GetVirtualCurrencyErrors, type GetVirtualCurrencyResponse, type GetVirtualCurrencyResponses, type GetWebhookIntegrationData, type GetWebhookIntegrationError, type GetWebhookIntegrationErrors, type GetWebhookIntegrationResponse, type GetWebhookIntegrationResponses, type GrantCustomerEntitlementData, type GrantCustomerEntitlementError, type GrantCustomerEntitlementErrors, type GrantCustomerEntitlementResponse, type GrantCustomerEntitlementResponses, type Invoice, type InvoiceLineItem, type ListAppPublicApiKeysData, type ListAppPublicApiKeysError, type ListAppPublicApiKeysErrors, type ListAppPublicApiKeysResponse, type ListAppPublicApiKeysResponses, type ListApps, type ListAppsData, type ListAppsError, type ListAppsErrors, type ListAppsResponse, type ListAppsResponses, type ListAuditLogs, type ListAuditLogsData, type ListAuditLogsError, type ListAuditLogsErrors, type ListAuditLogsResponse, type ListAuditLogsResponses, type ListCollaborators, type ListCollaboratorsData, type ListCollaboratorsError, type ListCollaboratorsErrors, type ListCollaboratorsResponse, type ListCollaboratorsResponses, type ListCustomerActiveEntitlements, type ListCustomerActiveEntitlementsData, type ListCustomerActiveEntitlementsError, type ListCustomerActiveEntitlementsErrors, type ListCustomerActiveEntitlementsResponse, type ListCustomerActiveEntitlementsResponses, type ListCustomerAliases, type ListCustomerAliasesData, type ListCustomerAliasesError, type ListCustomerAliasesErrors, type ListCustomerAliasesResponse, type ListCustomerAliasesResponses, type ListCustomerAttributes, type ListCustomerAttributesData, type ListCustomerAttributesError, type ListCustomerAttributesErrors, type ListCustomerAttributesResponse, type ListCustomerAttributesResponses, type ListCustomerInvoices, type ListCustomerInvoicesData, type ListCustomerInvoicesError, type ListCustomerInvoicesErrors, type ListCustomerInvoicesResponse, type ListCustomerInvoicesResponses, type ListCustomers, type ListCustomersData, type ListCustomersError, type ListCustomersErrors, type ListCustomersResponse, type ListCustomersResponses, type ListEntitlements, type ListEntitlementsData, type ListEntitlementsError, type ListEntitlementsErrors, type ListEntitlementsResponse, type ListEntitlementsResponses, type ListOfferings, type ListOfferingsData, type ListOfferingsError, type ListOfferingsErrors, type ListOfferingsResponse, type ListOfferingsResponses, type ListPackages, type ListPackagesData, type ListPackagesError, type ListPackagesErrors, type ListPackagesResponse, type ListPackagesResponses, type ListPaywalls, type ListPaywallsData, type ListPaywallsError, type ListPaywallsErrors, type ListPaywallsResponse, type ListPaywallsResponses, type ListProducts, type ListProductsData, type ListProductsError, type ListProductsErrors, type ListProductsResponse, type ListProductsResponses, type ListProjects, type ListProjectsData, type ListProjectsError, type ListProjectsErrors, type ListProjectsResponse, type ListProjectsResponses, type ListPublicApiKeys, type ListPurchaseEntitlementsData, type ListPurchaseEntitlementsError, type ListPurchaseEntitlementsErrors, type ListPurchaseEntitlementsResponse, type ListPurchaseEntitlementsResponses, type ListPurchases, type ListPurchasesData, type ListPurchasesError, type ListPurchasesErrors, type ListPurchasesResponse, type ListPurchasesResponses, type ListSubscriptionEntitlementsData, type ListSubscriptionEntitlementsError, type ListSubscriptionEntitlementsErrors, type ListSubscriptionEntitlementsResponse, type ListSubscriptionEntitlementsResponses, type ListSubscriptionTransaction, type ListSubscriptions, type ListSubscriptionsData, type ListSubscriptionsError, type ListSubscriptionsErrors, type ListSubscriptionsResponse, type ListSubscriptionsResponses, type ListVirtualCurrencies, type ListVirtualCurrenciesBalances, type ListVirtualCurrenciesBalancesData, type ListVirtualCurrenciesBalancesError, type ListVirtualCurrenciesBalancesErrors, type ListVirtualCurrenciesBalancesResponse, type ListVirtualCurrenciesBalancesResponses, type ListVirtualCurrenciesData, type ListVirtualCurrenciesError, type ListVirtualCurrenciesErrors, type ListVirtualCurrenciesResponse, type ListVirtualCurrenciesResponses, type ListWebhookIntegrations, type ListWebhookIntegrationsData, type ListWebhookIntegrationsError, type ListWebhookIntegrationsErrors, type ListWebhookIntegrationsResponse, type ListWebhookIntegrationsResponses, type MacAppStoreApp, type MacAppStoreAppCreate, type MonetaryAmount, type Offering, type OfferingMetadata, type OneTimeProduct, type Options, type OverviewMetric, type OverviewMetrics, Ownership, type Package, type PackageProductAssociation, type PackageProductIdAssociation, type PaddleApp, type PaddleAppCreate, type Paywall, type PaywallComponents, type PaywallComponentsVersion, type PlayStoreApp, type PlayStoreAppCreate, type Product, type ProductSubscriptionInput, ProductType, type ProductsFromEntitlement, type ProductsFromPackage, type Project, type ProjectCreate, type PublicApiKey, type Purchase, type RcBillingApp, type RcBillingAppCreate, RcBillingCurrency, type RefundPlayStoreSubscriptionTransactionData, type RefundPlayStoreSubscriptionTransactionError, type RefundPlayStoreSubscriptionTransactionErrors, type RefundPlayStoreSubscriptionTransactionResponse, type RefundPlayStoreSubscriptionTransactionResponses, type RefundPurchaseData, type RefundPurchaseError, type RefundPurchaseErrors, type RefundPurchaseResponse, type RefundPurchaseResponses, type RefundSubscriptionData, type RefundSubscriptionError, type RefundSubscriptionErrors, type RefundSubscriptionResponse, type RefundSubscriptionResponses, type RevokeCustomerGrantedEntitlementData, type RevokeCustomerGrantedEntitlementError, type RevokeCustomerGrantedEntitlementErrors, type RevokeCustomerGrantedEntitlementResponse, type RevokeCustomerGrantedEntitlementResponses, type RokuApp, type RokuAppCreate, type SearchPurchasesData, type SearchPurchasesError, type SearchPurchasesErrors, type SearchPurchasesResponse, type SearchPurchasesResponses, type SearchSubscriptionsData, type SearchSubscriptionsError, type SearchSubscriptionsErrors, type SearchSubscriptionsResponse, type SearchSubscriptionsResponses, type SetCustomerAttributesData, type SetCustomerAttributesError, type SetCustomerAttributesErrors, type SetCustomerAttributesResponse, type SetCustomerAttributesResponses, type SetProductStoreStateData, type SetProductStoreStateError, type SetProductStoreStateErrors, type SetProductStoreStateResponse, type SetProductStoreStateResponses, type StoreKitConfigFile, type StoreProduct, type StripeApp, type StripeAppCreate, type Subscription, type SubscriptionProduct, type SubscriptionTransaction, type Transfer, type TransferCustomerDataData, type TransferCustomerDataError, type TransferCustomerDataErrors, type TransferCustomerDataResponse, type TransferCustomerDataResponses, type UnarchiveEntitlementData, type UnarchiveEntitlementError, type UnarchiveEntitlementErrors, type UnarchiveEntitlementResponse, type UnarchiveEntitlementResponses, type UnarchiveOfferingData, type UnarchiveOfferingError, type UnarchiveOfferingErrors, type UnarchiveOfferingResponse, type UnarchiveOfferingResponses, type UnarchiveProductData, type UnarchiveProductError, type UnarchiveProductErrors, type UnarchiveProductResponse, type UnarchiveProductResponses, type UnarchiveVirtualCurrencyData, type UnarchiveVirtualCurrencyError, type UnarchiveVirtualCurrencyErrors, type UnarchiveVirtualCurrencyResponse, type UnarchiveVirtualCurrencyResponses, type UpdateAppData, type UpdateAppError, type UpdateAppErrors, type UpdateAppResponse, type UpdateAppResponses, type UpdateEntitlementData, type UpdateEntitlementError, type UpdateEntitlementErrors, type UpdateEntitlementResponse, type UpdateEntitlementResponses, type UpdateOfferingData, type UpdateOfferingError, type UpdateOfferingErrors, type UpdateOfferingResponse, type UpdateOfferingResponses, type UpdatePackageData, type UpdatePackageError, type UpdatePackageErrors, type UpdatePackageResponse, type UpdatePackageResponses, type UpdateProductData, type UpdateProductError, type UpdateProductErrors, type UpdateProductResponse, type UpdateProductResponses, type UpdateVirtualCurrenciesBalanceData, type UpdateVirtualCurrenciesBalanceError, type UpdateVirtualCurrenciesBalanceErrors, type UpdateVirtualCurrenciesBalanceResponse, type UpdateVirtualCurrenciesBalanceResponses, type UpdateVirtualCurrencyData, type UpdateVirtualCurrencyError, type UpdateVirtualCurrencyErrors, type UpdateVirtualCurrencyResponse, type UpdateVirtualCurrencyResponses, type UpdateWebhookIntegrationData, type UpdateWebhookIntegrationError, type UpdateWebhookIntegrationErrors, type UpdateWebhookIntegrationInput, type UpdateWebhookIntegrationResponse, type UpdateWebhookIntegrationResponses, type UploadProductStoreStateScreenshotData, type UploadProductStoreStateScreenshotError, type UploadProductStoreStateScreenshotErrors, type UploadProductStoreStateScreenshotResponse, type UploadProductStoreStateScreenshotResponses, type VirtualCurrency, type VirtualCurrencyBalance, type VirtualCurrencyProductGrant, type VirtualCurrencyProductGrantInput, WebhookEventType, type WebhookIntegration, archiveEntitlement, archiveOffering, archiveProduct, archiveVirtualCurrency, assignCustomerOffering, attachProductsToEntitlement, attachProductsToPackage, cancelSubscription, createApp, createCustomer, createEntitlement, createOffering, createPackages, createPaywall, createProduct, createProductInStore, createProject, createVirtualCurrenciesTransaction, createVirtualCurrency, createWebhookIntegration, deleteApp, deleteCustomer, deleteEntitlement, deleteOffering, deletePackageFromOffering, deletePaywall, deleteProduct, deleteVirtualCurrency, deleteWebhookIntegration, detachProductsFromEntitlement, detachProductsFromPackage, equalizeSubscriptionPrices, getApp, getAppStorekitConfig, getAuthorizedSubscriptionManagementUrl, getChartData, getChartOptions, getCustomer, getEntitlement, getInvoice, getOffering, getOverviewMetrics, getPackage, getPaywall, getPlayStoreOrAppStoreSubscriptionTransactions, getProduct, getProductStoreState, getProductStoreStateOperation, getProductsFromEntitlement, getProductsFromPackage, getPurchase, getSubscription, getVirtualCurrency, getWebhookIntegration, grantCustomerEntitlement, listAppPublicApiKeys, listApps, listAuditLogs, listCollaborators, listCustomerActiveEntitlements, listCustomerAliases, listCustomerAttributes, listCustomerInvoices, listCustomers, listEntitlements, listOfferings, listPackages, listPaywalls, listProducts, listProjects, listPurchaseEntitlements, listPurchases, listSubscriptionEntitlements, listSubscriptions, listVirtualCurrencies, listVirtualCurrenciesBalances, listWebhookIntegrations, refundPlayStoreSubscriptionTransaction, refundPurchase, refundSubscription, revokeCustomerGrantedEntitlement, searchPurchases, searchSubscriptions, setCustomerAttributes, setProductStoreState, transferCustomerData, unarchiveEntitlement, unarchiveOffering, unarchiveProduct, unarchiveVirtualCurrency, updateApp, updateEntitlement, updateOffering, updatePackage, updateProduct, updateVirtualCurrenciesBalance, updateVirtualCurrency, updateWebhookIntegration, uploadProductStoreStateScreenshot };
