/**
 * Helpers for Omada log and log-notification records.
 *
 * The `key` field in EventLogOpenApiVO, AlertLogOpenApiVO and the
 * LogNotification/AuditLogNotification VOs is an event-type code such as
 * `OSG_DHCP_S`, not a credential. `src/utils/redact.ts` masks any field named
 * exactly `key`, which is needed for real secrets such as VRRP authentication
 * keys, so log tools rename the field to `logKey` before redaction runs. A value
 * that does not match the event-code pattern keeps the name `key` and stays masked.
 */

import { z } from 'zod';

import type { ResolvedMillisecondWindow } from './time-window.js';

/** Upper-case event-type code, e.g. `OSG_DHCP_S` or `PRIMARY_SECOND_SWITCHING`. */
const LOG_KEY_PATTERN = /^[A-Z][A-Z0-9_]{0,127}$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return false;
    }
    const prototype: unknown = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
}

function exposeRecordKey(record: unknown): unknown {
    if (!isPlainObject(record)) {
        return record;
    }
    const { key, ...rest } = record;
    if (typeof key !== 'string' || !LOG_KEY_PATTERN.test(key)) {
        return record;
    }
    return { ...rest, logKey: key };
}

/**
 * Return a copy of `container` whose `[listField]` records expose an event-type
 * `key` as `logKey`. Containers that are not objects, or whose list field is not
 * an array, are returned unchanged. The input is never mutated.
 */
export function exposeLogKeys<T>(container: T, listField = 'data'): T {
    if (!isPlainObject(container)) {
        return container;
    }
    const list = container[listField];
    if (!Array.isArray(list)) {
        return container;
    }
    return { ...container, [listField]: list.map(exposeRecordKey) } as T;
}

/** Warning returned when a caller passes the deprecated, ignored searchKey to an event/alert log tool. */
export const SEARCH_KEY_IGNORED_WARNING =
    'searchKey is not supported by the Omada event/alert log API and was ignored; results are not keyword-filtered. Use module, resolved (alerts) or a narrower window.';

/** Shared input fields for the event/alert log list tools: the time window and the deprecated searchKey. */
export const eventAlertLogInputShape = {
    startTime: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe(
            'Window start, inclusive, as a Unix timestamp in MILLISECONDS (13 digits, e.g. 1700000000000). Provide both startTime and endTime, or neither.'
        ),
    endTime: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe('Window end, inclusive, as a Unix timestamp in MILLISECONDS (13 digits). Provide both startTime and endTime, or neither.'),
    windowHours: z
        .number()
        .int()
        .min(1)
        .max(720)
        .optional()
        .describe('Look back this many hours from now. Defaults to 24 when no bounds are given. Cannot be combined with startTime/endTime.'),
    searchKey: z
        .string()
        .optional()
        .describe(
            '[DEPRECATED] Ignored and not sent: the Omada Open API has no keyword filter for event/alert logs. Use module, resolved (alerts) or a narrower window. Will be removed in a future release.'
        ),
};

/**
 * Build the tool result for an event/alert log page: records expose `logKey`,
 * the applied window is echoed, and a warning is added when searchKey was ignored.
 */
export function toEventAlertLogResult(page: object, window: ResolvedMillisecondWindow, searchKey: string | undefined): Record<string, unknown> {
    return {
        ...exposeLogKeys(page),
        window,
        ...(searchKey !== undefined ? { warnings: [SEARCH_KEY_IGNORED_WARNING] } : {}),
    };
}
