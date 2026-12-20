import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OmadaClient } from '../../src/omadaClient/index.js';
import { MonitorOperations } from '../../src/omadaClient/monitor.js';
import type { RequestHandler } from '../../src/omadaClient/request.js';
import type { SiteOperations } from '../../src/omadaClient/site.js';
import type { OmadaApiResponse } from '../../src/types/index.js';
import * as loggerModule from '../../src/utils/logger.js';
import { toolHarness } from './toolHarness.js';

type MonitorWindowMethod =
    | 'getDashboardSwitchSummary'
    | 'getDashboardTrafficActivities'
    | 'getDashboardTopCpuUsage'
    | 'getDashboardTopMemoryUsage'
    | 'getDashboardMostActiveSwitches'
    | 'getDashboardMostActiveEaps'
    | 'getDashboardWifiSummary';

export interface DashboardWindowToolCase {
    name: string;
    register: (server: McpServer, client: OmadaClient) => void;
    /** OmadaClient method the tool calls. */
    clientMethod: string;
    /** MonitorOperations method the OmadaClient method delegates to. */
    monitorMethod: MonitorWindowMethod;
    /** Dashboard path segment the controller request targets. */
    path: string;
    deprecated?: boolean;
}

/** 2026-12-20T12:00:00.000Z */
const NOW = Date.UTC(2026, 11, 20, 12, 0, 0);
const NOW_SECONDS = NOW / 1000;

/**
 * Shared contract for dashboard tools whose controller endpoint requires a
 * Unix-seconds start/end window (07-monitor.json).
 */
export function describeDashboardWindowTool(testCase: DashboardWindowToolCase): void {
    const { name, register, clientMethod, monitorMethod, path } = testCase;

    describe(`tools/${name}`, () => {
        beforeEach(() => {
            vi.useFakeTimers({ toFake: ['Date'] });
            vi.setSystemTime(NOW);
            vi.spyOn(loggerModule.logger, 'info').mockImplementation(() => undefined);
            vi.spyOn(loggerModule.logger, 'error').mockImplementation(() => undefined);
        });

        afterEach(() => {
            vi.useRealTimers();
            vi.restoreAllMocks();
        });

        it('registers with an optional seconds window and documents the default', () => {
            const server = { registerTool: vi.fn() } as unknown as McpServer;
            register(server, {} as OmadaClient);
            expect(server.registerTool).toHaveBeenCalledWith(name, expect.any(Object), expect.any(Function));
            const [, definition] = vi.mocked(server.registerTool).mock.calls[0] as unknown as [string, { description: string }];
            expect(definition.description).toContain('Unix SECONDS (not milliseconds)');
            expect(definition.description).toContain('last hour ending now');
            if (testCase.deprecated) {
                expect(definition.description).toMatch(/^\[DEPRECATED\] Use getDashboardTrafficActivities instead\./);
            } else {
                expect(definition.description).not.toMatch(/^\[DEPRECATED\]/);
            }
        });

        it('omits the window when neither bound is given so the client applies its default', async () => {
            const method = vi.fn().mockResolvedValue({ ok: true });
            const tool = toolHarness(register, { [clientMethod]: method });

            await expect(tool.invoke({ siteId: 'site-1' })).resolves.toEqual({ ok: true });

            expect(method).toHaveBeenCalledWith('site-1', undefined, undefined);
        });

        it('passes an explicit window and custom headers through', async () => {
            const method = vi.fn().mockResolvedValue([{ mac: 'AA-BB-CC-DD-EE-FF' }]);
            const tool = toolHarness(register, { [clientMethod]: method });
            const customHeaders = { 'X-Request-Id': 'abc' };

            await expect(tool.invoke({ start: 1682000000, end: 1682003600, customHeaders })).resolves.toEqual([{ mac: 'AA-BB-CC-DD-EE-FF' }]);

            expect(method).toHaveBeenCalledWith(undefined, customHeaders, { start: 1682000000, end: 1682003600 });
        });

        it('forwards a single bound so the client can reject it', async () => {
            const method = vi.fn().mockResolvedValue({});
            const tool = toolHarness(register, { [clientMethod]: method });

            await tool.invoke({ end: 1682003600 });

            expect(method).toHaveBeenCalledWith(undefined, undefined, { start: undefined, end: 1682003600 });
        });

        it.each([
            { start: -1, end: 10 },
            { start: 1.5, end: 10 },
            { start: '1682000000', end: 1682003600 },
        ])('rejects invalid schema input %j', (args) => {
            const tool = toolHarness(register, {});
            expect(tool.schema().safeParse(args).success).toBe(false);
        });

        describe('through MonitorOperations', () => {
            function wiredTool(): { tool: ReturnType<typeof toolHarness>; get: ReturnType<typeof vi.fn>; resolveSiteId: ReturnType<typeof vi.fn> } {
                const get = vi.fn().mockResolvedValue({ errorCode: 0, result: { data: [] } });
                const resolveSiteId = vi.fn(async (siteId?: string) => siteId ?? 'default-site');
                const request = {
                    get,
                    ensureSuccess: (response: OmadaApiResponse<unknown>) => {
                        if (response.errorCode !== 0) throw new Error(response.msg ?? 'API Error');
                        return response.result;
                    },
                } as unknown as RequestHandler;
                const monitor = new MonitorOperations(request, { resolveSiteId } as unknown as SiteOperations, (p) => `/openapi/v1/c${p}`);
                const client = {
                    [clientMethod]: (siteId?: string, headers?: Record<string, string>, window?: { start?: number; end?: number }) =>
                        monitor[monitorMethod](siteId, headers, window),
                };
                return { tool: toolHarness(register, client), get, resolveSiteId };
            }

            it('sends the last hour ending now in Unix seconds by default', async () => {
                const { tool, get } = wiredTool();

                await tool.invoke({});

                expect(get).toHaveBeenCalledWith(
                    `/openapi/v1/c/sites/default-site/dashboard/${path}`,
                    { start: NOW_SECONDS - 3600, end: NOW_SECONDS },
                    undefined
                );
            });

            it('sends an explicit seconds window unchanged', async () => {
                const { tool, get } = wiredTool();

                await tool.invoke({ siteId: 'site-1', start: 1682000000, end: 1682086400 });

                expect(get).toHaveBeenCalledWith(`/openapi/v1/c/sites/site-1/dashboard/${path}`, { start: 1682000000, end: 1682086400 }, undefined);
            });

            it.each([
                [{ start: 1682000000 }, 'Provide both start and end in Unix seconds.'],
                [{ start: 1682000000000, end: 1682003600000 }, 'start 1682000000000 looks like Unix milliseconds; pass seconds, e.g. 1682000000.'],
                [{ start: 1682003600, end: 1682000000 }, 'start (1682003600) is after end (1682000000); swap the bounds.'],
            ])('rejects %j before any controller request', async (args, message) => {
                const { tool, get, resolveSiteId } = wiredTool();

                await expect(tool.invoke(args)).rejects.toThrow(message);

                expect(resolveSiteId).not.toHaveBeenCalled();
                expect(get).not.toHaveBeenCalled();
                expect(loggerModule.logger.error).toHaveBeenCalledWith(
                    'Tool failed',
                    expect.objectContaining({ tool: name, error: expect.stringContaining(message) })
                );
            });
        });
    });
}
