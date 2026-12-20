import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { eventAlertLogInputShape, exposeLogKeys, SEARCH_KEY_IGNORED_WARNING, toEventAlertLogResult } from '../../src/utils/log-records.js';
import { redactSecrets } from '../../src/utils/redact.js';
import type { ResolvedMillisecondWindow } from '../../src/utils/time-window.js';

describe('exposeLogKeys', () => {
    it('renames event-type code keys to logKey in the data list', () => {
        const page = {
            totalRows: 2,
            data: [
                { id: '1', key: 'OSG_DHCP_S', module: 'Device', content: 'DHCP', time: 1 },
                { id: '2', key: 'PRIMARY_SECOND_SWITCHING', module: 'System', content: 'x', time: 2 },
            ],
            eventLogStat: { totalLogNum: 2 },
        };

        expect(exposeLogKeys(page)).toEqual({
            totalRows: 2,
            data: [
                { id: '1', module: 'Device', content: 'DHCP', time: 1, logKey: 'OSG_DHCP_S' },
                { id: '2', module: 'System', content: 'x', time: 2, logKey: 'PRIMARY_SECOND_SWITCHING' },
            ],
            eventLogStat: { totalLogNum: 2 },
        });
    });

    it('survives redaction as logKey while a non-matching key stays masked', () => {
        const exposed = exposeLogKeys({ data: [{ key: 'OSW_DET_LOOP' }, { key: 'not-a-code' }] });
        expect(redactSecrets(exposed)).toEqual({ data: [{ logKey: 'OSW_DET_LOOP' }, { key: '********' }] });
    });

    it.each([
        ['lower-case', 'osg_dhcp_s'],
        ['leading digit', '1ABC'],
        ['credential-like', 'Abc123+/='],
        ['empty', ''],
        ['too long', `A${'B'.repeat(128)}`],
        ['number', 42],
        ['missing', undefined],
    ])('keeps the key field when the value is %s', (_label, key) => {
        const record = key === undefined ? { id: 'x' } : { id: 'x', key };
        expect(exposeLogKeys({ data: [record] })).toEqual({ data: [record] });
    });

    it('accepts the longest allowed code', () => {
        const code = `A${'B'.repeat(127)}`;
        expect(exposeLogKeys({ data: [{ key: code }] })).toEqual({ data: [{ logKey: code }] });
    });

    it('uses a custom list field and leaves other lists alone', () => {
        const settings = {
            webhookConfig: { webhookEnable: false },
            alertNotifications: [{ key: 'OSW_PB', enable: true }],
            eventNotifications: [{ key: 'OSG_DHCP_S', enable: false }],
        };
        expect(exposeLogKeys(settings, 'alertNotifications')).toEqual({
            webhookConfig: { webhookEnable: false },
            alertNotifications: [{ enable: true, logKey: 'OSW_PB' }],
            eventNotifications: [{ key: 'OSG_DHCP_S', enable: false }],
        });
    });

    it('does not mutate the input', () => {
        const record = { key: 'OSG_DHCP_S', id: '1' };
        const page = { data: [record] };
        const exposed = exposeLogKeys(page);
        expect(page).toEqual({ data: [{ key: 'OSG_DHCP_S', id: '1' }] });
        expect(record).toEqual({ key: 'OSG_DHCP_S', id: '1' });
        expect(exposed).not.toBe(page);
    });

    it('leaves non-object records unchanged', () => {
        const list = ['OSG_DHCP_S', 3, null, ['KEY'], new Date(0)];
        expect(exposeLogKeys({ data: list })).toEqual({ data: list });
    });

    it('accepts null-prototype records', () => {
        const record = Object.assign(Object.create(null) as Record<string, unknown>, { key: 'OSG_DHCP_S' });
        expect(exposeLogKeys({ data: [record] })).toEqual({ data: [{ logKey: 'OSG_DHCP_S' }] });
    });

    it.each([
        ['null', null],
        ['undefined', undefined],
        ['a string', 'OSG_DHCP_S'],
        ['a number', 7],
        ['an array', [{ key: 'OSG_DHCP_S' }]],
    ])('passes %s through unchanged', (_label, value) => {
        expect(exposeLogKeys(value)).toBe(value);
    });

    it.each([
        ['missing', { totalRows: 0 }],
        ['not an array', { data: { key: 'OSG_DHCP_S' } }],
    ])('returns the same container when the list field is %s', (_label, container) => {
        expect(exposeLogKeys(container)).toBe(container);
    });
});

describe('toEventAlertLogResult', () => {
    const window: ResolvedMillisecondWindow = {
        startTime: 1,
        endTime: 2,
        unit: 'unix-milliseconds',
        timezone: 'UTC',
        bounds: 'inclusive',
        source: 'explicit',
    };

    it('exposes logKey and echoes the window without warnings', () => {
        expect(toEventAlertLogResult({ totalRows: 1, data: [{ key: 'OSG_DHCP_S' }] }, window, undefined)).toEqual({
            totalRows: 1,
            data: [{ logKey: 'OSG_DHCP_S' }],
            window,
        });
    });

    it('adds the searchKey warning when a searchKey was given, even an empty one', () => {
        expect(toEventAlertLogResult({ data: [] }, window, '')).toEqual({ data: [], window, warnings: [SEARCH_KEY_IGNORED_WARNING] });
    });
});

describe('eventAlertLogInputShape', () => {
    const schema = z.object(eventAlertLogInputShape);

    it('accepts an empty object without applying a windowHours default', () => {
        expect(schema.parse({})).toEqual({});
    });

    it.each([{ startTime: -1 }, { endTime: 1.5 }, { windowHours: 0 }, { windowHours: 721 }, { searchKey: 3 }])('rejects %j', (input) => {
        expect(schema.safeParse(input).success).toBe(false);
    });

    it('marks searchKey as deprecated', () => {
        expect(eventAlertLogInputShape.searchKey.description).toMatch(/^\[DEPRECATED\]/);
    });
});
