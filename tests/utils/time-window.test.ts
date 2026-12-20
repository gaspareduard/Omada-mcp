import { describe, expect, it } from 'vitest';

import {
    assertMillisecondWindow,
    assertSecondWindow,
    MAX_SECOND_TIMESTAMP,
    MIN_MILLISECOND_TIMESTAMP,
    resolveMillisecondWindow,
    resolveSecondWindow,
} from '../../src/utils/time-window.js';

const NOW = Date.UTC(2026, 11, 20, 12); // 1797768000000
const NOW_S = NOW / 1000;

describe('utils/time-window', () => {
    describe('assertMillisecondWindow', () => {
        it('accepts an inclusive window, equal bounds and a zero start', () => {
            expect(() => assertMillisecondWindow({ startTime: NOW - 1000, endTime: NOW })).not.toThrow();
            expect(() => assertMillisecondWindow({ startTime: NOW, endTime: NOW })).not.toThrow();
            expect(() => assertMillisecondWindow({ startTime: 0, endTime: NOW })).not.toThrow();
        });

        it.each([{}, { startTime: NOW }, { endTime: NOW }])('requires both bounds: %o', (window) => {
            expect(() => assertMillisecondWindow(window, 'Event log queries')).toThrow(
                'Event log queries requires both startTime and endTime in Unix milliseconds.'
            );
        });

        it.each([
            [{ startTime: -1, endTime: NOW }, /startTime must be a non-negative integer/],
            [{ startTime: NOW, endTime: NOW + 0.5 }, /endTime must be a non-negative integer/],
            [{ startTime: Number.NaN, endTime: NOW }, /startTime must be a non-negative integer/],
            [{ startTime: NOW_S - 60, endTime: NOW }, /startTime 1797767940 looks like Unix seconds; pass milliseconds, e.g. 1797767940000/],
            [{ startTime: 0, endTime: NOW_S }, /endTime 1797768000 looks like Unix seconds/],
            [{ startTime: NOW, endTime: NOW - 1 }, /is after endTime .* swap the bounds/],
        ])('rejects %o', (window, message) => {
            expect(() => assertMillisecondWindow(window)).toThrow(message);
        });

        it('uses the boundary constant for seconds detection', () => {
            expect(() => assertMillisecondWindow({ startTime: MIN_MILLISECOND_TIMESTAMP - 1, endTime: NOW })).toThrow(/looks like Unix seconds/);
            expect(() => assertMillisecondWindow({ startTime: MIN_MILLISECOND_TIMESTAMP, endTime: NOW })).not.toThrow();
        });
    });

    describe('resolveMillisecondWindow', () => {
        it('defaults to the last defaultHours ending now', () => {
            expect(resolveMillisecondWindow({}, { defaultHours: 24, now: NOW })).toEqual({
                startTime: NOW - 86_400_000,
                endTime: NOW,
                unit: 'unix-milliseconds',
                timezone: 'UTC',
                bounds: 'inclusive',
                source: 'default',
                windowHours: 24,
            });
        });

        it('uses windowHours when given', () => {
            expect(resolveMillisecondWindow({ windowHours: 168 }, { defaultHours: 24, now: NOW })).toMatchObject({
                startTime: NOW - 604_800_000,
                endTime: NOW,
                source: 'windowHours',
                windowHours: 168,
            });
        });

        it('falls back to the clock when now is not given', () => {
            const window = resolveMillisecondWindow({}, { defaultHours: 1 });
            expect(window.endTime - window.startTime).toBe(3_600_000);
            expect(window.endTime).toBeGreaterThan(MIN_MILLISECOND_TIMESTAMP);
        });

        it('passes explicit bounds through', () => {
            const window = resolveMillisecondWindow({ startTime: NOW - 5, endTime: NOW }, { defaultHours: 24, now: 1 });
            expect(window).toEqual({
                startTime: NOW - 5,
                endTime: NOW,
                unit: 'unix-milliseconds',
                timezone: 'UTC',
                bounds: 'inclusive',
                source: 'explicit',
            });
        });

        it('rejects a single bound, mixing windowHours with bounds and invalid explicit bounds', () => {
            expect(() => resolveMillisecondWindow({ startTime: NOW }, { defaultHours: 24 })).toThrow(
                'Provide both startTime and endTime in Unix milliseconds, or neither to query the last windowHours (default 24) ending now.'
            );
            expect(() => resolveMillisecondWindow({ endTime: NOW }, { defaultHours: 24 })).toThrow(/Provide both startTime and endTime/);
            expect(() => resolveMillisecondWindow({ startTime: NOW - 1, endTime: NOW, windowHours: 2 }, { defaultHours: 24 })).toThrow(
                'Use either windowHours or startTime/endTime, not both.'
            );
            expect(() => resolveMillisecondWindow({ startTime: NOW_S - 1, endTime: NOW_S }, { defaultHours: 24 })).toThrow(/looks like Unix seconds/);
        });
    });

    describe('assertSecondWindow', () => {
        it('accepts a valid seconds window and equal bounds', () => {
            expect(() => assertSecondWindow({ start: NOW_S - 3600, end: NOW_S })).not.toThrow();
            expect(() => assertSecondWindow({ start: 0, end: 0 })).not.toThrow();
        });

        it.each([
            [{}, 'Provide both start and end in Unix seconds.'],
            [{ start: NOW_S }, 'Provide both start and end in Unix seconds.'],
            [{ start: -1, end: NOW_S }, /start must be a non-negative integer Unix timestamp in seconds/],
            [{ start: 1.5, end: NOW_S }, /start must be a non-negative integer/],
            [{ start: NOW - 1000, end: NOW }, /start 1797767999000 looks like Unix milliseconds; pass seconds, e.g. 1797767999/],
            [{ start: NOW_S, end: NOW_S - 1 }, /start \(1797768000\) is after end \(1797767999\)/],
        ])('rejects %o', (window, message) => {
            expect(() => assertSecondWindow(window)).toThrow(message);
        });

        it('uses custom parameter names in messages', () => {
            expect(() => assertSecondWindow({ start: NOW, end: NOW }, { start: 'startTime', end: 'endTime' })).toThrow(
                /startTime .* looks like Unix milliseconds/
            );
            expect(() => assertSecondWindow({ end: NOW_S }, { start: 'startTime', end: 'endTime' })).toThrow(
                'Provide both startTime and endTime in Unix seconds.'
            );
        });

        it('uses the boundary constant for milliseconds detection', () => {
            expect(() => assertSecondWindow({ start: 0, end: MAX_SECOND_TIMESTAMP - 1 })).not.toThrow();
            expect(() => assertSecondWindow({ start: 0, end: MAX_SECOND_TIMESTAMP })).toThrow(/looks like Unix milliseconds/);
        });
    });

    describe('resolveSecondWindow', () => {
        it('defaults to the last defaultSeconds ending now', () => {
            expect(resolveSecondWindow({}, { defaultSeconds: 3600, now: NOW })).toEqual({ start: NOW_S - 3600, end: NOW_S });
        });

        it('floors the clock to whole seconds and falls back to Date.now', () => {
            expect(resolveSecondWindow({}, { defaultSeconds: 60, now: NOW + 999 })).toEqual({ start: NOW_S - 60, end: NOW_S });
            const window = resolveSecondWindow({}, { defaultSeconds: 60 });
            expect(window.end - window.start).toBe(60);
            expect(window.end).toBeLessThan(MAX_SECOND_TIMESTAMP);
        });

        it('passes explicit bounds through and validates them', () => {
            expect(resolveSecondWindow({ start: 10, end: 20 }, { defaultSeconds: 3600 })).toEqual({ start: 10, end: 20 });
            expect(() => resolveSecondWindow({ start: 10 }, { defaultSeconds: 3600 })).toThrow('Provide both start and end in Unix seconds.');
            expect(() => resolveSecondWindow({ end: 10 }, { defaultSeconds: 3600, names: { start: 'startTime', end: 'endTime' } })).toThrow(
                'Provide both startTime and endTime in Unix seconds.'
            );
        });
    });
});
