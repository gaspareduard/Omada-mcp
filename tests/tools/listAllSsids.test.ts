import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NetworkOperations } from '../../src/omadaClient/network.js';
import type { RequestHandler } from '../../src/omadaClient/request.js';
import type { SiteOperations } from '../../src/omadaClient/site.js';
import { registerListAllSsidsTool } from '../../src/tools/listAllSsids.js';
import type { OmadaApiResponse } from '../../src/types/index.js';
import * as loggerModule from '../../src/utils/logger.js';
import { toolHarness } from '../helpers/toolHarness.js';

const WLAN_GROUPS = [
    { wlanId: 'w1', wlanName: 'Default', ssidList: [{ ssidId: 's1', ssidName: 'Corp' }] },
    { wlanId: 'gateway', wlanName: 'gateway', ssidList: [] },
];

describe('tools/listAllSsids', () => {
    beforeEach(() => {
        vi.spyOn(loggerModule.logger, 'info').mockImplementation(() => undefined);
        vi.spyOn(loggerModule.logger, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    function setup(result: unknown = WLAN_GROUPS) {
        const get = vi.fn(async () => ({ errorCode: 0, result }));
        const fetchPaginated = vi.fn();
        const request = {
            get,
            fetchPaginated,
            ensureSuccess: (response: OmadaApiResponse<unknown>) => response.result,
        } as unknown as RequestHandler;
        const site = { resolveSiteId: vi.fn(async (siteId?: string) => siteId ?? 'default-site') } as unknown as SiteOperations;
        const client = new NetworkOperations(request, site, (path) => `/openapi/v1/controller${path}`);
        return { get, fetchPaginated, tool: toolHarness(registerListAllSsidsTool, client) };
    }

    it('sends type 3 by default with one GET and returns the WLAN-group array', async () => {
        const { get, fetchPaginated, tool } = setup();

        const result = await tool.invoke();

        expect(get).toHaveBeenCalledExactlyOnceWith('/openapi/v1/controller/sites/default-site/wireless-network/ssids', { type: 3 }, undefined);
        expect(fetchPaginated).not.toHaveBeenCalled();
        expect(result).toEqual(WLAN_GROUPS);
    });

    it.each([1, 2, 3])('passes type %i, site and headers through', async (type) => {
        const { get, tool } = setup();
        const headers = { 'X-Test': '1' };

        await tool.invoke({ type, siteId: 'site-7', customHeaders: headers });

        expect(get).toHaveBeenCalledExactlyOnceWith('/openapi/v1/controller/sites/site-7/wireless-network/ssids', { type }, headers);
    });

    it('rejects device types outside 1..3', () => {
        const { tool } = setup();
        const schema = tool.schema();

        expect(schema.safeParse({ type: 0 }).success).toBe(false);
        expect(schema.safeParse({ type: 4 }).success).toBe(false);
        expect(schema.safeParse({ type: '3' }).success).toBe(false);
    });

    it('surfaces an unexpected non-array response as a tool error', async () => {
        const { tool } = setup({ data: [], totalRows: 0 });

        await expect(tool.invoke()).rejects.toThrow('Unexpected SSID list response');
        expect(loggerModule.logger.error).toHaveBeenCalledWith('Tool failed', expect.objectContaining({ tool: 'listAllSsids' }));
    });
});
