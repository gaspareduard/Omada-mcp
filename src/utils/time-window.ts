/**
 * Time-window helpers for Omada Open API reads.
 *
 * Several endpoints require a time window as query parameters. Some take Unix
 * milliseconds (event and alert logs), others Unix seconds (dashboard and threat
 * statistics). The controller answers a missing bound with HTTP 400 and a wrong
 * unit or a reversed window with a silently empty result, so tools validate and
 * resolve the window before any request is made.
 */

/** 2001-09-09T01:46:40Z in milliseconds. Smaller non-zero values are almost certainly seconds. */
export const MIN_MILLISECOND_TIMESTAMP = 1_000_000_000_000;
/** Year 5138 in seconds. Values at or above this are almost certainly milliseconds. */
export const MAX_SECOND_TIMESTAMP = 100_000_000_000;

const HOUR_MS = 3_600_000;

export interface MillisecondWindow {
    startTime: number;
    endTime: number;
}

export interface ResolvedMillisecondWindow extends MillisecondWindow {
    unit: 'unix-milliseconds';
    timezone: 'UTC';
    bounds: 'inclusive';
    source: 'default' | 'windowHours' | 'explicit';
    windowHours?: number;
}

export interface SecondWindow {
    start: number;
    end: number;
}

export interface WindowParameterNames {
    start: string;
    end: string;
}

function assertNonNegativeInteger(name: string, value: number, unit: string): void {
    if (!Number.isSafeInteger(value) || value < 0) {
        throw new Error(`${name} must be a non-negative integer Unix timestamp in ${unit}.`);
    }
}

/**
 * Validate a millisecond window. Both bounds are required; `startTime` may be 0
 * to mean "all retained history"; any other value below 2001 is rejected as a
 * likely seconds value.
 */
export function assertMillisecondWindow(
    window: { startTime?: number; endTime?: number },
    subject = 'This query'
): asserts window is MillisecondWindow {
    const { startTime, endTime } = window;
    if (startTime === undefined || endTime === undefined) {
        throw new Error(`${subject} requires both startTime and endTime in Unix milliseconds.`);
    }
    for (const [name, value] of [
        ['startTime', startTime],
        ['endTime', endTime],
    ] as const) {
        assertNonNegativeInteger(name, value, 'milliseconds');
        const zeroStart = name === 'startTime' && value === 0;
        if (value < MIN_MILLISECOND_TIMESTAMP && !zeroStart) {
            throw new Error(`${name} ${value} looks like Unix seconds; pass milliseconds, e.g. ${value * 1000}.`);
        }
    }
    if (startTime > endTime) {
        throw new Error(
            `startTime (${startTime}) is after endTime (${endTime}); swap the bounds. The controller returns no records for a reversed window.`
        );
    }
}

/**
 * Resolve the window a millisecond-based list tool should query: explicit bounds
 * when both are given, otherwise the last `windowHours` (or `defaultHours`) ending now.
 */
export function resolveMillisecondWindow(
    args: { startTime?: number; endTime?: number; windowHours?: number },
    options: { defaultHours: number; now?: number }
): ResolvedMillisecondWindow {
    const meta = { unit: 'unix-milliseconds', timezone: 'UTC', bounds: 'inclusive' } as const;
    if (args.startTime !== undefined || args.endTime !== undefined) {
        if (args.windowHours !== undefined) {
            throw new Error('Use either windowHours or startTime/endTime, not both.');
        }
        if (args.startTime === undefined || args.endTime === undefined) {
            throw new Error(
                `Provide both startTime and endTime in Unix milliseconds, or neither to query the last windowHours (default ${options.defaultHours}) ending now.`
            );
        }
        const window = { startTime: args.startTime, endTime: args.endTime };
        assertMillisecondWindow(window);
        return { ...window, ...meta, source: 'explicit' };
    }
    const windowHours = args.windowHours ?? options.defaultHours;
    const endTime = options.now ?? Date.now();
    return {
        startTime: endTime - windowHours * HOUR_MS,
        endTime,
        ...meta,
        source: args.windowHours === undefined ? 'default' : 'windowHours',
        windowHours,
    };
}

/**
 * Validate a seconds window. Both bounds are required; values that look like
 * milliseconds and reversed windows are rejected.
 */
export function assertSecondWindow(
    window: { start?: number; end?: number },
    names: WindowParameterNames = { start: 'start', end: 'end' }
): asserts window is SecondWindow {
    const { start, end } = window;
    if (start === undefined || end === undefined) {
        throw new Error(`Provide both ${names.start} and ${names.end} in Unix seconds.`);
    }
    for (const [name, value] of [
        [names.start, start],
        [names.end, end],
    ] as const) {
        assertNonNegativeInteger(name, value, 'seconds');
        if (value >= MAX_SECOND_TIMESTAMP) {
            throw new Error(`${name} ${value} looks like Unix milliseconds; pass seconds, e.g. ${Math.floor(value / 1000)}.`);
        }
    }
    if (start > end) {
        throw new Error(
            `${names.start} (${start}) is after ${names.end} (${end}); swap the bounds. The controller returns no data for a reversed window.`
        );
    }
}

/**
 * Resolve a seconds window: explicit bounds when both are given, otherwise the
 * last `defaultSeconds` ending now.
 */
export function resolveSecondWindow(
    args: { start?: number; end?: number },
    options: { defaultSeconds: number; now?: number; names?: WindowParameterNames }
): SecondWindow {
    const names = options.names ?? { start: 'start', end: 'end' };
    if (args.start === undefined && args.end === undefined) {
        const end = Math.floor((options.now ?? Date.now()) / 1000);
        return { start: end - options.defaultSeconds, end };
    }
    const window = { start: args.start, end: args.end };
    assertSecondWindow(window, names);
    return window;
}
