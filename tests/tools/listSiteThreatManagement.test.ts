import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InsightOperations } from '../../src/omadaClient/insight.js';
import type { RequestHandler } from '../../src/omadaClient/request.js';
import type { SiteOperations } from '../../src/omadaClient/site.js';
import { registerListSiteThreatManagementTool } from '../../src/tools/listSiteThreatManagement.js';
import type { OmadaApiResponse } from '../../src/types/index.js';
import * as loggerModule from '../../src/utils/logger.js';
import { toolHarness } from '../helpers/toolHarness.js';

const NOW_MS = 1_700_000_000_250;
const NOW_S = 1_700_000_000;

describe('tools/listSiteThreatManagement', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(NOW_MS));
        vi.spyOn(loggerModule.logger, 'info').mockImplementation(() => undefined);
        vi.spyOn(loggerModule.logger, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    function setup() {
        const get = vi.fn(async () => ({ errorCode: 0, result: { data: [{ id: 't1' }], totalRows: 1, currentPage: 1, currentSize: 1 } }));
        const request = { get, ensureSuccess: (response: OmadaApiResponse<unknown>) => response.result } as unknown as RequestHandler;
        const resolveSiteId = vi.fn(async (siteId?: string) => siteId ?? 'default-site');
        const site = { resolveSiteId } as unknown as SiteOperations;
        const client = new InsightOperations(request, site, (path) => `/openapi/v1/controller${path}`);
        return { get, resolveSiteId, tool: toolHarness(registerListSiteThreatManagementTool, client) };
    }

    it('defaults to active threats in the last 24 hours (seconds) with page 1 and pageSize 100', async () => {
        const { get, tool } = setup();

        const result = await tool.invoke();

        expect(get).toHaveBeenCalledExactlyOnceWith(
            '/openapi/v1/controller/sites/default-site/ips/grid/threat-management',
            { archived: false, page: 1, pageSize: 100, 'filters.startTime': NOW_S - 86_400, 'filters.endTime': NOW_S },
            undefined
        );
        expect(result).toEqual({ data: [{ id: 't1' }], totalRows: 1, currentPage: 1, currentSize: 1 });
    });

    it('passes the explicit window, archived, severity, sort, search, site and headers through', async () => {
        const { get, tool } = setup();
        const headers = { 'X-Test': '1' };

        await tool.invoke({
            siteId: 'site-9',
            page: 3,
            pageSize: 20,
            startTime: 1_682_000_000,
            endTime: 1_682_086_400,
            archived: true,
            severity: 4,
            sortTime: 'asc',
            searchKey: 'scan',
            customHeaders: headers,
        });

        expect(get).toHaveBeenCalledExactlyOnceWith(
            '/openapi/v1/controller/sites/site-9/ips/grid/threat-management',
            {
                archived: true,
                page: 3,
                pageSize: 20,
                'filters.startTime': 1_682_000_000,
                'filters.endTime': 1_682_086_400,
                'filters.severity': 4,
                'sorts.time': 'asc',
                searchKey: 'scan',
            },
            headers
        );
    });

    it.each([
        [{ startTime: 1_682_000_000 }, 'Provide both startTime and endTime in Unix seconds.'],
        [{ startTime: 1_682_000_000_000, endTime: 1_682_086_400_000 }, 'looks like Unix milliseconds'],
        [{ startTime: 1_682_086_400, endTime: 1_682_000_000 }, 'is after endTime'],
    ])('rejects invalid window %j before any request', async (window, message) => {
        const { get, resolveSiteId, tool } = setup();

        await expect(tool.invoke(window)).rejects.toThrow(message);
        expect(resolveSiteId).not.toHaveBeenCalled();
        expect(get).not.toHaveBeenCalled();
        expect(loggerModule.logger.error).toHaveBeenCalledWith('Tool failed', expect.objectContaining({ tool: 'listSiteThreatManagement' }));
    });

    it('validates severity and sortTime in the schema', () => {
        const { tool } = setup();
        const schema = tool.schema();

        expect(schema.safeParse({ severity: 5 }).success).toBe(false);
        expect(schema.safeParse({ severity: -1 }).success).toBe(false);
        expect(schema.safeParse({ sortTime: 'newest' }).success).toBe(false);
        expect(schema.safeParse({ archived: 'no' }).success).toBe(false);
        expect(schema.safeParse({ severity: 0, sortTime: 'desc', archived: true }).success).toBe(true);
    });
});
