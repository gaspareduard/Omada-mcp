import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MonitorOperations } from '../../src/omadaClient/monitor.js';
import type { RequestHandler } from '../../src/omadaClient/request.js';
import type { SiteOperations } from '../../src/omadaClient/site.js';
import type { OmadaApiResponse } from '../../src/types/index.js';

describe('MonitorOperations', () => {
    let monitorOps: MonitorOperations;
    let mockRequest: RequestHandler;
    let mockSite: SiteOperations;
    let mockBuildPath: (path: string) => string;
    const now = 1792845296789;

    afterEach(() => vi.restoreAllMocks());

    beforeEach(() => {
        vi.spyOn(Date, 'now').mockReturnValue(now);
        mockRequest = {
            get: vi.fn(),
            fetchPaginated: vi.fn(),
            ensureSuccess: vi.fn((response: OmadaApiResponse<unknown>) => {
                if (response.errorCode === 0) {
                    return response.result;
                }
                throw new Error(response.msg ?? 'API Error');
            }),
        } as unknown as RequestHandler;

        mockSite = {
            resolveSiteId: vi.fn(async (siteId?: string) => siteId ?? 'default-site'),
        } as unknown as SiteOperations;

        mockBuildPath = vi.fn((path: string) => `/openapi/v1/test-omadac${path}`);

        monitorOps = new MonitorOperations(mockRequest, mockSite, mockBuildPath);
    });

    describe('getDashboardWifiSummary', () => {
        it('defaults existing callers to the last hour in Unix seconds', async () => {
            const mockResponse: OmadaApiResponse<unknown> = {
                errorCode: 0,
                result: { totalAps: 5, connectedAps: 4 },
            };

            vi.mocked(mockRequest.get).mockResolvedValue(mockResponse);

            const headers = { 'X-Request-Id': 'wifi-summary' };
            const result = await monitorOps.getDashboardWifiSummary('site-123', headers);

            expect(mockSite.resolveSiteId).toHaveBeenCalledWith('site-123');
            expect(mockRequest.get).toHaveBeenCalledWith(
                '/openapi/v1/test-omadac/sites/site-123/dashboard/wifi-summary',
                { start: 1792841696, end: 1792845296 },
                headers
            );
            expect(result).toEqual({ totalAps: 5, connectedAps: 4 });
        });

        it('should use default site when siteId is not provided', async () => {
            const mockResponse: OmadaApiResponse<unknown> = { errorCode: 0, result: {} };
            vi.mocked(mockRequest.get).mockResolvedValue(mockResponse);

            await monitorOps.getDashboardWifiSummary();

            expect(mockSite.resolveSiteId).toHaveBeenCalledWith(undefined);
            expect(mockRequest.get).toHaveBeenCalledWith(
                '/openapi/v1/test-omadac/sites/default-site/dashboard/wifi-summary',
                { start: 1792841696, end: 1792845296 },
                undefined
            );
        });

        it.each([
            { start: 1682000000, end: 1682007200 },
            { start: 0, end: 60 },
        ])('forwards an explicit seconds window without replacing it: %j', async (window) => {
            vi.mocked(mockRequest.get).mockResolvedValue({ errorCode: 0, result: { channelUtilization: 35 } });
            const headers = { 'X-Request-Id': 'explicit-window' };

            await expect(monitorOps.getDashboardWifiSummary('site/123', headers, window)).resolves.toEqual({ channelUtilization: 35 });
            expect(mockRequest.get).toHaveBeenCalledWith('/openapi/v1/test-omadac/sites/site%2F123/dashboard/wifi-summary', window, headers);
        });

        it('propagates a rejected summary instead of inventing dashboard evidence', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue({ errorCode: 403, msg: 'denied' });
            await expect(monitorOps.getDashboardWifiSummary()).rejects.toThrow('denied');
        });
    });

    describe.each([
        { method: 'getDashboardSwitchSummary', path: 'switch-summary', result: { totalSwitches: 3 } },
        { method: 'getDashboardTrafficActivities', path: 'traffic-activities', result: { data: [] } },
        { method: 'getDashboardTopCpuUsage', path: 'top-device-cpu-usage', result: [{ mac: '00:11:22:33:44:55', cpu: 85 }] },
        { method: 'getDashboardTopMemoryUsage', path: 'top-device-memory-usage', result: [{ mac: '00:11:22:33:44:55', mem: 90 }] },
        { method: 'getDashboardMostActiveSwitches', path: 'most-active-switches', result: [{ mac: 'aa:bb:cc:dd:ee:ff', traffic: 1000 }] },
        { method: 'getDashboardMostActiveEaps', path: 'most-active-eaps', result: [{ mac: 'aa:bb:cc:11:22:33', traffic: 500 }] },
        { method: 'getDashboardWifiSummary', path: 'wifi-summary', result: { totalAps: 5 } },
    ] as const)('$method (required seconds window)', ({ method, path, result }) => {
        const call = (siteId?: string, headers?: Record<string, string>, window?: { start?: number; end?: number }): Promise<unknown> =>
            monitorOps[method](siteId, headers, window);

        it('always sends start/end, defaulting to the last hour ending now in Unix seconds', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue({ errorCode: 0, result });

            await expect(call()).resolves.toEqual(result);

            expect(mockSite.resolveSiteId).toHaveBeenCalledWith(undefined);
            expect(mockRequest.get).toHaveBeenCalledWith(
                `/openapi/v1/test-omadac/sites/default-site/dashboard/${path}`,
                { start: 1792841696, end: 1792845296 },
                undefined
            );
        });

        it('treats an empty window object as the default window', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue({ errorCode: 0, result });

            await call('site-123', undefined, {});

            expect(mockRequest.get).toHaveBeenCalledWith(
                `/openapi/v1/test-omadac/sites/site-123/dashboard/${path}`,
                { start: 1792841696, end: 1792845296 },
                undefined
            );
        });

        it.each([
            { start: 1682000000, end: 1682007200 },
            { start: 0, end: 60 },
            { start: 1682000000, end: 1682000000 },
        ])('forwards an explicit seconds window unchanged: %j', async (window) => {
            vi.mocked(mockRequest.get).mockResolvedValue({ errorCode: 0, result });
            const headers = { 'X-Request-Id': 'explicit-window' };

            await call('site/123', headers, window);

            expect(mockRequest.get).toHaveBeenCalledWith(`/openapi/v1/test-omadac/sites/site%2F123/dashboard/${path}`, window, headers);
        });

        it.each([
            [{ start: 1682000000 }, 'Provide both start and end in Unix seconds.'],
            [{ end: 1682000000 }, 'Provide both start and end in Unix seconds.'],
            [{ start: 1682000000000, end: 1682003600000 }, 'start 1682000000000 looks like Unix milliseconds; pass seconds, e.g. 1682000000.'],
            [{ start: 1682003600, end: 1682000000 }, 'start (1682003600) is after end (1682000000); swap the bounds.'],
            [{ start: -1, end: 1682000000 }, 'start must be a non-negative integer Unix timestamp in seconds.'],
            [{ start: 1.5, end: 1682000000 }, 'start must be a non-negative integer Unix timestamp in seconds.'],
        ])('rejects %j before resolving the site or calling the controller', async (window, message) => {
            await expect(call('site-123', undefined, window)).rejects.toThrow(message);
            expect(mockSite.resolveSiteId).not.toHaveBeenCalled();
            expect(mockRequest.get).not.toHaveBeenCalled();
        });

        it('propagates controller errors', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue({ errorCode: -1, msg: 'denied' });
            await expect(call()).rejects.toThrow('denied');
        });
    });

    describe.each([
        { method: 'getDashboardTopCpuUsage' },
        { method: 'getDashboardTopMemoryUsage' },
        { method: 'getDashboardMostActiveSwitches' },
        { method: 'getDashboardMostActiveEaps' },
    ] as const)('$method null result', ({ method }) => {
        it('returns an empty array when the controller result is null', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue({ errorCode: 0, result: null });
            await expect(monitorOps[method]('site-123')).resolves.toEqual([]);
        });
    });

    describe.each([
        { method: 'getTrafficDistribution', path: 'traffic-distribution' },
        { method: 'getRetryAndDroppedRate', path: 'retry-dropped-rate' },
        { method: 'getIspLoad', path: 'isp-load' },
    ] as const)('$method (validated seconds window)', ({ method, path }) => {
        it('sends the validated seconds window', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue({ errorCode: 0, result: { ok: true } });
            const headers = { 'X-Request-Id': 'window' };

            await expect(monitorOps[method]('site-123', 1682000000, 1682003600, headers)).resolves.toEqual({ ok: true });

            expect(mockRequest.get).toHaveBeenCalledWith(
                `/openapi/v1/test-omadac/sites/site-123/dashboard/${path}`,
                { start: 1682000000, end: 1682003600 },
                headers
            );
        });

        it.each([
            [1682000000000, 1682003600000, 'start 1682000000000 looks like Unix milliseconds; pass seconds, e.g. 1682000000.'],
            [1682003600, 1682000000, 'start (1682003600) is after end (1682000000); swap the bounds.'],
            [1682000000, Number.NaN, 'end must be a non-negative integer Unix timestamp in seconds.'],
        ])('rejects start=%s end=%s before resolving the site', async (start, end, message) => {
            await expect(monitorOps[method]('site-123', start, end)).rejects.toThrow(message);
            expect(mockSite.resolveSiteId).not.toHaveBeenCalled();
            expect(mockRequest.get).not.toHaveBeenCalled();
        });

        it('rejects a missing bound from an untyped caller', async () => {
            await expect(monitorOps[method](undefined, 1682000000, undefined as unknown as number)).rejects.toThrow(
                'Provide both start and end in Unix seconds.'
            );
            expect(mockRequest.get).not.toHaveBeenCalled();
        });
    });

    describe('getDashboardPoEUsage', () => {
        it('should fetch PoE usage', async () => {
            const mockResponse: OmadaApiResponse<unknown> = { errorCode: 0, result: { totalPower: 100 } };
            vi.mocked(mockRequest.get).mockResolvedValue(mockResponse);

            const result = await monitorOps.getDashboardPoEUsage('site-123');

            expect(result).toEqual({ totalPower: 100 });
        });
    });

    describe('getDashboardOverview', () => {
        it('should fetch dashboard overview', async () => {
            const mockResponse: OmadaApiResponse<unknown> = { errorCode: 0, result: { devices: 10, clients: 50 } };
            vi.mocked(mockRequest.get).mockResolvedValue(mockResponse);

            const result = await monitorOps.getDashboardOverview('site-123');

            expect(result).toEqual({ devices: 10, clients: 50 });
        });
    });

    describe('getChannels', () => {
        it('should fetch channel information', async () => {
            const mockResponse: OmadaApiResponse<unknown> = { errorCode: 0, result: { channels: [] } };
            vi.mocked(mockRequest.get).mockResolvedValue(mockResponse);

            const result = await monitorOps.getChannels('site-123');

            expect(result).toEqual({ channels: [] });
        });
    });

    describe('getInterference', () => {
        it('should fetch interference data', async () => {
            const mockResponse: OmadaApiResponse<unknown> = { errorCode: 0, result: [] };
            vi.mocked(mockRequest.get).mockResolvedValue(mockResponse);

            const result = await monitorOps.getInterference('site-123');

            expect(result).toEqual([]);
        });
    });

    describe('getGridDashboardTunnelStats', () => {
        it('should fetch tunnel stats by type', async () => {
            const mockResponse: OmadaApiResponse<unknown> = { errorCode: 0, result: { total: 2 } };
            vi.mocked(mockRequest.get).mockResolvedValue(mockResponse);

            const result = await monitorOps.getGridDashboardTunnelStats('site-123', 0);

            expect(result).toEqual({ total: 2 });
        });
    });

    describe('getGridDashboardIpsecTunnelStats', () => {
        it('should fetch IPsec tunnel stats', async () => {
            const mockResponse: OmadaApiResponse<unknown> = { errorCode: 0, result: { connected: 1 } };
            vi.mocked(mockRequest.get).mockResolvedValue(mockResponse);

            const result = await monitorOps.getGridDashboardIpsecTunnelStats('site-123');

            expect(result).toEqual({ connected: 1 });
        });
    });

    describe('getGridDashboardOpenVpnTunnelStats', () => {
        it('should fetch OpenVPN tunnel stats by type', async () => {
            const mockResponse: OmadaApiResponse<unknown> = { errorCode: 0, result: { connected: 3 } };
            vi.mocked(mockRequest.get).mockResolvedValue(mockResponse);

            const result = await monitorOps.getGridDashboardOpenVpnTunnelStats('site-123', 0);

            expect(result).toEqual({ connected: 3 });
        });
    });
});
