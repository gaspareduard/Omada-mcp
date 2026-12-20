import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OmadaClient } from '../../src/omadaClient/index.js';
import { MonitorOperations } from '../../src/omadaClient/monitor.js';
import type { RequestHandler } from '../../src/omadaClient/request.js';
import type { SiteOperations } from '../../src/omadaClient/site.js';
import { registerGetTrafficDistributionTool } from '../../src/tools/getTrafficDistribution.js';
import * as loggerModule from '../../src/utils/logger.js';
import { toolHarness } from '../helpers/toolHarness.js';

describe('tools/getTrafficDistribution', () => {
    let mockServer: McpServer;
    let mockClient: OmadaClient;
    let toolHandler: (args: unknown, extra: { sessionId?: string }) => Promise<unknown>;

    beforeEach(() => {
        mockServer = {
            registerTool: vi.fn((name, schema, handler) => {
                toolHandler = handler;
            }),
        } as unknown as McpServer;

        mockClient = {
            getTrafficDistribution: vi.fn(),
        } as unknown as OmadaClient;

        vi.spyOn(loggerModule.logger, 'info').mockImplementation(() => {
            // Mock implementation
        });
        vi.spyOn(loggerModule.logger, 'error').mockImplementation(() => {
            // Mock implementation
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('registerGetTrafficDistributionTool', () => {
        it('should register the getTrafficDistribution tool with correct schema', () => {
            registerGetTrafficDistributionTool(mockServer, mockClient);
            expect(mockServer.registerTool).toHaveBeenCalledWith('getTrafficDistribution', expect.any(Object), expect.any(Function));
        });

        it('should execute successfully without siteId', async () => {
            const mockData = { distribution: [{ category: 'video', bytes: 1000 }] };
            (mockClient.getTrafficDistribution as ReturnType<typeof vi.fn>).mockResolvedValue(mockData);

            registerGetTrafficDistributionTool(mockServer, mockClient);

            const result = await toolHandler({ start: 1682000000, end: 1682086400 }, { sessionId: 'test-session' });

            expect(mockClient.getTrafficDistribution).toHaveBeenCalledWith(undefined, 1682000000, 1682086400, undefined);
            expect(result).toEqual({
                structuredContent: mockData,
                content: [{ type: 'text', text: JSON.stringify(mockData, null, 2) }],
            });
        });

        it('should execute successfully with siteId', async () => {
            const mockData = { distribution: [{ category: 'gaming', bytes: 500 }] };
            (mockClient.getTrafficDistribution as ReturnType<typeof vi.fn>).mockResolvedValue(mockData);

            registerGetTrafficDistributionTool(mockServer, mockClient);

            const result = await toolHandler({ siteId: 'test-site', start: 1682000000, end: 1682086400 }, { sessionId: 'test-session' });

            expect(mockClient.getTrafficDistribution).toHaveBeenCalledWith('test-site', 1682000000, 1682086400, undefined);
            expect(result).toEqual({
                structuredContent: mockData,
                content: [{ type: 'text', text: JSON.stringify(mockData, null, 2) }],
            });
        });

        it('should handle errors', async () => {
            const error = new Error('API error');
            (mockClient.getTrafficDistribution as ReturnType<typeof vi.fn>).mockRejectedValue(error);

            registerGetTrafficDistributionTool(mockServer, mockClient);

            await expect(toolHandler({ start: 1682000000, end: 1682086400 }, { sessionId: 'test-session' })).rejects.toThrow('API error');

            expect(loggerModule.logger.error).toHaveBeenCalledWith('Tool failed', {
                tool: 'getTrafficDistribution',
                sessionId: 'test-session',
                error: 'API error',
            });
        });
    });

    describe('seconds window validation through MonitorOperations', () => {
        function wiredTool(): { tool: ReturnType<typeof toolHarness>; get: ReturnType<typeof vi.fn> } {
            const get = vi.fn().mockResolvedValue({ errorCode: 0, result: { ok: true } });
            const request = { get, ensureSuccess: (response: { result: unknown }) => response.result } as unknown as RequestHandler;
            const site = { resolveSiteId: vi.fn(async (siteId?: string) => siteId ?? 'default-site') } as unknown as SiteOperations;
            const monitor = new MonitorOperations(request, site, (path) => `/openapi/v1/c${path}`);
            return {
                tool: toolHarness(registerGetTrafficDistributionTool, { getTrafficDistribution: monitor.getTrafficDistribution.bind(monitor) }),
                get,
            };
        }

        it('sends a valid seconds window', async () => {
            const { tool, get } = wiredTool();
            await expect(tool.invoke({ start: 1682000000, end: 1682003600 })).resolves.toEqual({ ok: true });
            expect(get).toHaveBeenCalledWith(
                '/openapi/v1/c/sites/default-site/dashboard/traffic-distribution',
                { start: 1682000000, end: 1682003600 },
                undefined
            );
        });

        it.each([
            [{ start: 1682000000000, end: 1682003600000 }, 'start 1682000000000 looks like Unix milliseconds; pass seconds, e.g. 1682000000.'],
            [{ start: 1682003600, end: 1682000000 }, 'start (1682003600) is after end (1682000000); swap the bounds.'],
        ])('rejects %j before any controller request', async (args, message) => {
            const { tool, get } = wiredTool();
            await expect(tool.invoke(args)).rejects.toThrow(message);
            expect(get).not.toHaveBeenCalled();
        });

        it('requires both bounds in the schema', () => {
            const { tool } = wiredTool();
            expect(tool.schema().safeParse({ start: 1682000000 }).success).toBe(false);
            expect(tool.schema().safeParse({ end: 1682000000 }).success).toBe(false);
        });
    });
});
