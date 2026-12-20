import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { DASHBOARD_WINDOW_DESCRIPTION, dashboardWindowShape, toDashboardWindow } from '../../src/utils/dashboard-window-schema.js';

describe('utils/dashboard-window-schema', () => {
    const schema = z.object(dashboardWindowShape);

    it('accepts no window, both bounds, or one bound (the client rejects a single bound)', () => {
        expect(schema.parse({})).toEqual({});
        expect(schema.parse({ start: 1682000000, end: 1682003600 })).toEqual({ start: 1682000000, end: 1682003600 });
        expect(schema.parse({ start: 0 })).toEqual({ start: 0 });
    });

    it.each([{ start: -1 }, { end: 1.5 }, { start: '1682000000' }])('rejects %j', (args) => {
        expect(schema.safeParse(args).success).toBe(false);
    });

    it('describes both bounds as Unix seconds with the last-hour default', () => {
        for (const field of [dashboardWindowShape.start, dashboardWindowShape.end]) {
            expect(field.description).toContain('Unix timestamp in SECONDS');
            expect(field.description).toContain('last hour ending now');
        }
        expect(DASHBOARD_WINDOW_DESCRIPTION).toContain('Unix SECONDS (not milliseconds)');
    });

    it('forwards a window only when at least one bound is given', () => {
        expect(toDashboardWindow({})).toBeUndefined();
        expect(toDashboardWindow({ start: 1, end: 2 })).toEqual({ start: 1, end: 2 });
        expect(toDashboardWindow({ end: 2 })).toEqual({ start: undefined, end: 2 });
    });
});
