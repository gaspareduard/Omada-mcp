import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { registerListSiteAlertsTool } from '../../src/tools/listSiteAlerts.js';
import { logger } from '../../src/utils/logger.js';
import { toolHarness } from '../helpers/toolHarness.js';

const NOW = 1797790124000;
const DAY_MS = 86_400_000;

describe('tools/listSiteAlerts', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(NOW);
        vi.spyOn(logger, 'info').mockImplementation(() => undefined);
        vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    function setup(page: object = { totalRows: 0, currentPage: 1, currentSize: 100, data: [] }) {
        const client = { listSiteAlerts: vi.fn(async () => page) };
        return { client, tool: toolHarness(registerListSiteAlertsTool, client) };
    }

    it('registers listSiteAlerts with a description of the default window and logKey', () => {
        const registerTool = vi.fn();
        registerListSiteAlertsTool({ registerTool } as unknown as McpServer, setup().client as never);
        expect(registerTool).toHaveBeenCalledWith('listSiteAlerts', expect.any(Object), expect.any(Function));
        const description = (registerTool.mock.calls[0][1] as { description: string }).description;
        expect(description).toContain('last 24 hours');
        expect(description).toContain('logKey');
    });

    it('queries the last 24 hours by default and echoes the window', async () => {
        const { client, tool } = setup();
        const result = await tool.invoke();

        expect(client.listSiteAlerts).toHaveBeenCalledExactlyOnceWith(
            { page: 1, pageSize: 100, startTime: NOW - DAY_MS, endTime: NOW, module: undefined, resolved: undefined },
            undefined,
            undefined
        );
        expect(result.window).toEqual({
            startTime: NOW - DAY_MS,
            endTime: NOW,
            unit: 'unix-milliseconds',
            timezone: 'UTC',
            bounds: 'inclusive',
            source: 'default',
            windowHours: 24,
        });
        expect(result).not.toHaveProperty('warnings');
    });

    it('looks back windowHours from now', async () => {
        const { client, tool } = setup();
        const result = await tool.invoke({ windowHours: 168 });

        expect(client.listSiteAlerts).toHaveBeenCalledWith(
            expect.objectContaining({ startTime: NOW - 7 * DAY_MS, endTime: NOW }),
            undefined,
            undefined
        );
        expect(result.window).toMatchObject({ source: 'windowHours', windowHours: 168 });
    });

    it('passes explicit inclusive millisecond bounds, siteId and headers', async () => {
        const { client, tool } = setup();
        const headers = { 'X-Request-Id': 'logs' };
        const result = await tool.invoke({
            page: 2,
            pageSize: 50,
            startTime: 1700000000000,
            endTime: 1700086400000,
            siteId: 'site-1',
            customHeaders: headers,
        });

        expect(client.listSiteAlerts).toHaveBeenCalledExactlyOnceWith(
            { page: 2, pageSize: 50, startTime: 1700000000000, endTime: 1700086400000, module: undefined, resolved: undefined },
            'site-1',
            headers
        );
        expect(result.window).toEqual({
            startTime: 1700000000000,
            endTime: 1700086400000,
            unit: 'unix-milliseconds',
            timezone: 'UTC',
            bounds: 'inclusive',
            source: 'explicit',
        });
    });

    it.each([
        ['a single bound', { startTime: 1700000000000 }, /Provide both startTime and endTime/],
        ['only endTime', { endTime: 1700000000000 }, /Provide both startTime and endTime/],
        ['bounds with windowHours', { startTime: 1700000000000, endTime: 1700086400000, windowHours: 2 }, /not both/],
        ['a reversed window', { startTime: 1700086400000, endTime: 1700000000000 }, /is after endTime/],
        ['seconds', { startTime: 1700000000, endTime: 1700086400 }, /looks like Unix seconds/],
    ])('rejects %s without calling the controller', async (_label, args, message) => {
        const { client, tool } = setup();
        await expect(tool.invoke(args)).rejects.toThrow(message);
        expect(client.listSiteAlerts).not.toHaveBeenCalled();
    });

    it('forwards the module filter and resolved=false', async () => {
        const { client, tool } = setup();
        await tool.invoke({ module: 'Client', resolved: false });
        expect(client.listSiteAlerts).toHaveBeenCalledWith(expect.objectContaining({ module: 'Client', resolved: false }), undefined, undefined);
    });

    it('rejects module values the site API does not accept', () => {
        const schema = setup().tool.schema();
        expect(schema.safeParse({ module: 'Client' }).success).toBe(true);
        expect(schema.safeParse({ module: 'Wireless' }).success).toBe(false);
        expect(schema.safeParse({ module: 'device' }).success).toBe(false);
        expect(schema.safeParse({ windowHours: 721 }).success).toBe(false);
        expect(schema.safeParse({ startTime: -1, endTime: 1 }).success).toBe(false);
    });

    it('ignores searchKey, does not forward it and returns a warning', async () => {
        const { client, tool } = setup();
        const result = await tool.invoke({ searchKey: 'AP1' });

        const [options] = client.listSiteAlerts.mock.calls[0] as unknown as [Record<string, unknown>];
        expect(options).not.toHaveProperty('searchKey');
        expect(result.warnings).toEqual([expect.stringContaining('searchKey is not supported')]);
    });

    it('exposes the event type code as logKey and keeps page metadata', async () => {
        const { tool } = setup({
            totalRows: 1,
            currentPage: 1,
            currentSize: 100,
            data: [{ id: 'e1', key: 'OSG_DHCP_S', module: 'Device', content: 'DHCP Server allocated IP address', time: NOW - 1000 }],
            alertLogStat: { totalLogNum: 1 },
        });
        const result = await tool.invoke();

        expect(result).toMatchObject({ totalRows: 1, alertLogStat: { totalLogNum: 1 } });
        expect(result.data).toEqual([
            { id: 'e1', logKey: 'OSG_DHCP_S', module: 'Device', content: 'DHCP Server allocated IP address', time: NOW - 1000 },
        ]);
    });

    it('logs and rethrows controller errors', async () => {
        const { client, tool } = setup();
        client.listSiteAlerts.mockRejectedValue(new Error('API error'));
        await expect(tool.invoke()).rejects.toThrow('API error');
        expect(logger.error).toHaveBeenCalledWith('Tool failed', expect.objectContaining({ tool: 'listSiteAlerts', error: 'API error' }));
    });
});
