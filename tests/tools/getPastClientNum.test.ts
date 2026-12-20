import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClientOperations } from '../../src/omadaClient/client.js';
import type { OmadaClient } from '../../src/omadaClient/index.js';
import type { RequestHandler } from '../../src/omadaClient/request.js';
import type { SiteOperations } from '../../src/omadaClient/site.js';
import { registerGetPastClientNumTool } from '../../src/tools/getPastClientNum.js';
import * as loggerModule from '../../src/utils/logger.js';
import { toolHarness } from '../helpers/toolHarness.js';

describe('tools/getPastClientNum', () => {
    beforeEach(() => {
        vi.spyOn(loggerModule.logger, 'info').mockImplementation(() => undefined);
        vi.spyOn(loggerModule.logger, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('registers and documents seconds input with the controller milliseconds quirk', () => {
        const server = { registerTool: vi.fn() } as unknown as McpServer;
        registerGetPastClientNumTool(server, {} as OmadaClient);
        expect(server.registerTool).toHaveBeenCalledWith('getPastClientNum', expect.any(Object), expect.any(Function));
        const [, definition] = vi.mocked(server.registerTool).mock.calls[0] as unknown as [string, { description: string }];
        expect(definition.description).toContain('Unix SECONDS (not milliseconds)');
        expect(definition.description).toContain('reads this endpoint');
        expect(definition.description).toContain('6.3.0.111');
    });

    it('passes seconds and siteId to the client and returns the raw result', async () => {
        const getPastClientNum = vi.fn().mockResolvedValue([{ timestamp: 1700000000, clientCount: 42 }]);
        const tool = toolHarness(registerGetPastClientNumTool, { getPastClientNum });

        await expect(tool.invoke({ start: 1700000000, end: 1700086400, siteId: 'site-1' })).resolves.toEqual([
            { timestamp: 1700000000, clientCount: 42 },
        ]);
        expect(getPastClientNum).toHaveBeenCalledWith(1700000000, 1700086400, 'site-1', undefined);
    });

    it.each([
        { start: 1700000000 },
        { end: 1700000000 },
        { start: -1, end: 1700000000 },
        { start: 1.5, end: 1700000000 },
    ])('rejects invalid schema input %j', (args) => {
        expect(toolHarness(registerGetPastClientNumTool, {}).schema().safeParse(args).success).toBe(false);
    });

    describe('through ClientOperations', () => {
        function wiredTool(): { tool: ReturnType<typeof toolHarness>; get: ReturnType<typeof vi.fn> } {
            const get = vi.fn().mockResolvedValue({ errorCode: 0, result: { total: 65 } });
            const request = { get, ensureSuccess: (response: { result: unknown }) => response.result } as unknown as RequestHandler;
            const site = { resolveSiteId: vi.fn(async (siteId?: string) => siteId ?? 'default-site') } as unknown as SiteOperations;
            const clientOps = new ClientOperations(request, site, (path) => `/openapi/v1/c${path}`);
            return { tool: toolHarness(registerGetPastClientNumTool, { getPastClientNum: clientOps.getPastClientNum.bind(clientOps) }), get };
        }

        it('sends seconds input as milliseconds on the wire', async () => {
            const { tool, get } = wiredTool();

            await expect(tool.invoke({ start: 1700000000, end: 1700086400 })).resolves.toEqual({ total: 65 });

            expect(get).toHaveBeenCalledWith(
                '/openapi/v1/c/sites/default-site/dashboard/past-client-num',
                { start: 1700000000000, end: 1700086400000 },
                undefined
            );
        });

        it.each([
            [{ start: 1700000000000, end: 1700086400000 }, 'start 1700000000000 looks like Unix milliseconds; pass seconds, e.g. 1700000000.'],
            [{ start: 1700086400, end: 1700000000 }, 'start (1700086400) is after end (1700000000); swap the bounds.'],
        ])('rejects %j before any controller request', async (args, message) => {
            const { tool, get } = wiredTool();

            await expect(tool.invoke(args)).rejects.toThrow(message);

            expect(get).not.toHaveBeenCalled();
            expect(loggerModule.logger.error).toHaveBeenCalledWith(
                'Tool failed',
                expect.objectContaining({ tool: 'getPastClientNum', error: expect.stringContaining(message) })
            );
        });
    });
});
