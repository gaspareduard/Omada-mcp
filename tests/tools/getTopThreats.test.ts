import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RequestHandler } from '../../src/omadaClient/request.js';
import { SecurityOperations } from '../../src/omadaClient/security.js';
import { registerGetTopThreatsTool } from '../../src/tools/getTopThreats.js';
import type { OmadaApiResponse } from '../../src/types/index.js';
import * as loggerModule from '../../src/utils/logger.js';
import { toolHarness } from '../helpers/toolHarness.js';

const NOW_MS = 1_700_000_000_750;
const NOW_S = 1_700_000_000;

describe('tools/getTopThreats', () => {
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

    function setup(result: unknown = { geo: [{ country: 'US', count: 4 }], classification: [] }) {
        const get = vi.fn(async () => ({ errorCode: 0, result }));
        const request = { get, ensureSuccess: (response: OmadaApiResponse<unknown>) => response.result } as unknown as RequestHandler;
        const client = new SecurityOperations(request, (path) => `/openapi/v1/controller${path}`);
        return { get, tool: toolHarness(registerGetTopThreatsTool, client) };
    }

    it('queries the last 24 hours in seconds by default and returns the geo/classification object', async () => {
        const { get, tool } = setup();

        const result = await tool.invoke();

        expect(get).toHaveBeenCalledExactlyOnceWith(
            '/openapi/v1/controller/security/threat-management/top',
            { startTime: NOW_S - 86_400, endTime: NOW_S },
            undefined
        );
        expect(result).toEqual({ geo: [{ country: 'US', count: 4 }], classification: [] });
    });

    it('passes an explicit seconds window and custom headers', async () => {
        const { get, tool } = setup({ geo: [], classification: [] });
        const headers = { 'X-Test': '1' };

        await tool.invoke({ startTime: 1_682_000_000, endTime: 1_682_086_400, customHeaders: headers });

        expect(get).toHaveBeenCalledExactlyOnceWith(
            '/openapi/v1/controller/security/threat-management/top',
            { startTime: 1_682_000_000, endTime: 1_682_086_400 },
            headers
        );
    });

    it.each([
        [{ endTime: 1_682_086_400 }, 'Provide both startTime and endTime in Unix seconds.'],
        [{ startTime: 1_682_000_000_000, endTime: 1_682_086_400_000 }, 'looks like Unix milliseconds'],
        [{ startTime: 1_682_086_400, endTime: 1_682_000_000 }, 'is after endTime'],
    ])('rejects invalid window %j before any request', async (window, message) => {
        const { get, tool } = setup();

        await expect(tool.invoke(window)).rejects.toThrow(message);
        expect(get).not.toHaveBeenCalled();
        expect(loggerModule.logger.error).toHaveBeenCalledWith('Tool failed', expect.objectContaining({ tool: 'getTopThreats' }));
    });

    it('rejects non-integer bounds in the schema', () => {
        const { tool } = setup();

        expect(tool.schema().safeParse({ startTime: 1.5, endTime: 2 }).success).toBe(false);
    });
});
