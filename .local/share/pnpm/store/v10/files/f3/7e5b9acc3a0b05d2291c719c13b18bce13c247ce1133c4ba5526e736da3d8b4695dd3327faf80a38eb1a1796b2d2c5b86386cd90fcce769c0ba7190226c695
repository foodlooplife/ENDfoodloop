import { a as Config, C as Client } from '../types.gen-DM1z6LPn.cjs';
export { A as Auth, b as ClientOptions, c as CreateClientConfig, O as Options, Q as QuerySerializerOptions, d as RequestOptions, R as RequestResult, e as ResolvedRequestOptions, f as ResponseStyle, T as TDataShape, g as createConfig, h as formDataBodySerializer, j as jsonBodySerializer, m as mergeHeaders, u as urlSearchParamsBodySerializer } from '../types.gen-DM1z6LPn.cjs';

type Slot = 'body' | 'headers' | 'path' | 'query';
type Field = {
    in: Exclude<Slot, 'body'>;
    /**
     * Field name. This is the name we want the user to see and use.
     */
    key: string;
    /**
     * Field mapped name. This is the name we want to use in the request.
     * If omitted, we use the same value as `key`.
     */
    map?: string;
} | {
    in: Extract<Slot, 'body'>;
    /**
     * Key isn't required for bodies.
     */
    key?: string;
    map?: string;
} | {
    /**
     * Field name. This is the name we want the user to see and use.
     */
    key: string;
    /**
     * Field mapped name. This is the name we want to use in the request.
     * If `in` is omitted, `map` aliases `key` to the transport layer.
     */
    map: Slot;
};
interface Fields {
    allowExtra?: Partial<Record<Slot, boolean>>;
    args?: ReadonlyArray<Field>;
}
type FieldsConfig = ReadonlyArray<Field | Fields>;
interface Params {
    body: unknown;
    headers: Record<string, unknown>;
    path: Record<string, unknown>;
    query: Record<string, unknown>;
}
declare const buildClientParams: (args: ReadonlyArray<unknown>, fields: FieldsConfig) => Params;

/**
 * JSON-friendly union that mirrors what Pinia Colada can hash.
 */
type JsonValue = null | string | number | boolean | JsonValue[] | {
    [key: string]: JsonValue;
};
/**
 * Normalizes any accepted value into a JSON-friendly shape for query keys.
 */
declare const serializeQueryKeyValue: (value: unknown) => JsonValue | undefined;

declare const createClient: (config?: Config) => Client;

export { Client, Config, buildClientParams, createClient, serializeQueryKeyValue };
