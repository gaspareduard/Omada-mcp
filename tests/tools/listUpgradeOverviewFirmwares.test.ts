import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OmadaClient } from '../../src/omadaClient/index.js';
import { registerListUpgradeOverviewFirmwaresTool } from '../../src/tools/listUpgradeOverviewFirmwares.js';
import * as loggerModule from '../../src/utils/logger.js';
import { toolHarness } from '../helpers/toolHarness.js';

describe('tools/listUpgradeOverviewFirmwares', () => {
    beforeEach(() => {
        vi.spyOn(loggerModule.logger, 'info').mockImplementation(() => undefined);
        vi.spyOn(loggerModule.logger, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    function setup(result: unknown = { data: [{ latestVersion: '1.4' }], totalRows: 1 }) {
        const client = { listUpgradeOverviewFirmwares: vi.fn(async () => result) };
        return { client, tool: toolHarness(registerListUpgradeOverviewFirmwaresTool, client) };
    }

    it('registers with the correct name', () => {
        const registerTool = vi.fn();
        registerListUpgradeOverviewFirmwaresTool({ registerTool } as unknown as McpServer, {} as OmadaClient);
        expect(registerTool).toHaveBeenCalledWith('listUpgradeOverviewFirmwares', expect.any(Object), expect.any(Function));
    });

    it('defaults to the stable channel, page 1 and pageSize 10', async () => {
        const { client, tool } = setup();

        const result = await tool.invoke();

        expect(client.listUpgradeOverviewFirmwares).toHaveBeenCalledExactlyOnceWith(1, 10, 0, undefined);
        expect(result).toEqual({ data: [{ latestVersion: '1.4' }], totalRows: 1 });
    });

    it.each([0, 1, 2])('passes channel %i, pagination and headers through', async (channel) => {
        const { client, tool } = setup();
        const headers = { 'X-Test': '1' };

        await tool.invoke({ channel, page: 2, pageSize: 50, customHeaders: headers });

        expect(client.listUpgradeOverviewFirmwares).toHaveBeenCalledExactlyOnceWith(2, 50, channel, headers);
    });

    it('rejects channels outside 0..2', () => {
        const { tool } = setup();
        const schema = tool.schema();

        expect(schema.safeParse({ channel: 3 }).success).toBe(false);
        expect(schema.safeParse({ channel: -1 }).success).toBe(false);
        expect(schema.safeParse({ channel: '1' }).success).toBe(false);
    });

    it('propagates client errors', async () => {
        const { client, tool } = setup();
        client.listUpgradeOverviewFirmwares.mockRejectedValueOnce(new Error('API error'));

        await expect(tool.invoke()).rejects.toThrow('API error');
    });
});
