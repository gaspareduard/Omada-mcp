import { z } from 'zod';

/**
 * Optional Unix-seconds window for Omada dashboard reads whose controller contract
 * requires `start` and `end` (07-monitor.json). The client resolves an omitted window
 * to the last hour ending now and rejects one missing bound, millisecond values and
 * reversed windows before any request.
 */
export const dashboardWindowShape = {
    start: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe(
            'Start of the window as a Unix timestamp in SECONDS (10 digits, e.g. 1682000000), not milliseconds. Give both start and end, or neither to use the last hour ending now.'
        ),
    end: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe(
            'End of the window as a Unix timestamp in SECONDS (10 digits, e.g. 1682003600), not milliseconds. Give both start and end, or neither to use the last hour ending now.'
        ),
};

/** Sentence appended to dashboard tool descriptions. */
export const DASHBOARD_WINDOW_DESCRIPTION =
    'Optional start/end are Unix SECONDS (not milliseconds); give both or neither. Without them the last hour ending now is queried.';

/**
 * Forward a window to the client only when the caller gave at least one bound,
 * so the client applies its default (or rejects a single bound).
 */
export function toDashboardWindow(args: { start?: number; end?: number }): { start?: number; end?: number } | undefined {
    if (args.start === undefined && args.end === undefined) {
        return undefined;
    }
    return { start: args.start, end: args.end };
}
