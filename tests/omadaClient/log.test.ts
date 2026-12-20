import axios from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LogOperations } from '../../src/omadaClient/log.js';
import type { RequestHandler } from '../../src/omadaClient/request.js';
import type { SiteOperations } from '../../src/omadaClient/site.js';
import type { OmadaApiResponse, PaginatedResult } from '../../src/types/index.js';

describe('LogOperations', () => {
    let logOps: LogOperations;
    let mockRequest: RequestHandler;
    let mockSite: SiteOperations;
    let mockBuildPath: (path: string, version?: string) => string;

    const makePaginatedResponse = (data: unknown[] = []): OmadaApiResponse<PaginatedResult<unknown>> => ({
        errorCode: 0,
        result: { data, totalRows: data.length, currentPage: 1, currentSize: data.length },
    });

    beforeEach(() => {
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

        mockBuildPath = vi.fn((path: string, version = 'v1') => `/openapi/${version}/test-omadac${path}`);

        logOps = new LogOperations(mockRequest, mockSite, mockBuildPath);
    });

    const START = 1678060800000;
    const END = 1678665599999;
    type EventAlertMethod = 'listSiteEvents' | 'listSiteAlerts' | 'listGlobalEvents' | 'listGlobalAlerts';
    const eventAlertMethods: EventAlertMethod[] = ['listSiteEvents', 'listSiteAlerts', 'listGlobalEvents', 'listGlobalAlerts'];

    /** Call any event/alert method with loosely typed options (to exercise runtime validation). */
    function callEventAlert(method: EventAlertMethod, options: Record<string, unknown>): Promise<unknown> {
        const loose = options as never;
        switch (method) {
            case 'listSiteEvents':
                return logOps.listSiteEvents(loose, 'site-123');
            case 'listSiteAlerts':
                return logOps.listSiteAlerts(loose, 'site-123');
            case 'listGlobalEvents':
                return logOps.listGlobalEvents(loose);
            default:
                return logOps.listGlobalAlerts(loose);
        }
    }

    it.each([
        ['listSiteEvents', 'events'],
        ['listSiteAlerts', 'alerts'],
    ] as const)('%s sends the documented millisecond filters and forwards site/header scope', async (method, route) => {
        vi.mocked(mockRequest.get).mockResolvedValue(makePaginatedResponse());
        const headers = { 'X-Request-Id': 'site-logs' };

        await logOps[method]({ page: 2, pageSize: 20, startTime: START, endTime: END }, 'site/123', headers);

        expect(mockSite.resolveSiteId).toHaveBeenCalledWith('site/123');
        expect(mockRequest.get).toHaveBeenCalledExactlyOnceWith(
            `/openapi/v1/test-omadac/sites/site%2F123/logs/${route}`,
            { page: 2, pageSize: 20, 'filters.timeStart': START, 'filters.timeEnd': END },
            headers
        );
    });

    it.each([
        ['listGlobalEvents', 'events'],
        ['listGlobalAlerts', 'alerts'],
    ] as const)('%s uses the documented global route and retains a zero start timestamp', async (method, route) => {
        vi.mocked(mockRequest.get).mockResolvedValue(makePaginatedResponse([{ id: 'g-1' }]));
        const headers = { 'X-Request-Id': 'global-logs' };

        const result = await logOps[method]({ page: 1, pageSize: 20, startTime: 0, endTime: END }, headers);

        expect(mockSite.resolveSiteId).not.toHaveBeenCalled();
        expect(mockRequest.get).toHaveBeenCalledExactlyOnceWith(
            `/openapi/v1/test-omadac/logs/${route}`,
            { page: 1, pageSize: 20, 'filters.timeStart': 0, 'filters.timeEnd': END },
            headers
        );
        expect(result.data).toEqual([{ id: 'g-1' }]);
    });

    describe.each(eventAlertMethods)('%s window validation', (method) => {
        it.each([
            ['no bounds', {}],
            ['start only', { startTime: START }],
            ['end only', { endTime: END }],
        ])('rejects %s before site resolution or dispatch', async (_label, window) => {
            await expect(callEventAlert(method, { page: 1, pageSize: 10, ...window })).rejects.toThrow(
                /Event and alert log queries requires both startTime and endTime/
            );
            expect(mockSite.resolveSiteId).not.toHaveBeenCalled();
            expect(mockRequest.get).not.toHaveBeenCalled();
        });

        it.each([
            ['seconds bounds', { startTime: 1678060800, endTime: 1678665599 }, /looks like Unix seconds/],
            ['a reversed window', { startTime: END, endTime: START }, /is after endTime/],
            ['a fractional bound', { startTime: START + 0.5, endTime: END }, /non-negative integer/],
            ['a negative bound', { startTime: -1, endTime: END }, /non-negative integer/],
        ])('rejects %s before dispatch', async (_label, window, message) => {
            await expect(callEventAlert(method, { page: 1, pageSize: 10, ...window })).rejects.toThrow(message);
            expect(mockSite.resolveSiteId).not.toHaveBeenCalled();
            expect(mockRequest.get).not.toHaveBeenCalled();
        });

        it('accepts equal bounds', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue(makePaginatedResponse());
            await callEventAlert(method, { page: 1, pageSize: 10, startTime: START, endTime: START });
            expect(mockRequest.get).toHaveBeenCalledWith(
                expect.any(String),
                { page: 1, pageSize: 10, 'filters.timeStart': START, 'filters.timeEnd': START },
                undefined
            );
        });

        it('never sends searchKey even when a caller passes one', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue(makePaginatedResponse());
            await callEventAlert(method, { page: 1, pageSize: 10, startTime: START, endTime: END, searchKey: 'device' });
            const [, params] = vi.mocked(mockRequest.get).mock.calls[0];
            expect(params).not.toHaveProperty('searchKey');
        });

        it('forwards the module filter', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue(makePaginatedResponse());
            await callEventAlert(method, { page: 1, pageSize: 10, startTime: START, endTime: END, module: 'Device' });
            expect(mockRequest.get).toHaveBeenCalledWith(
                expect.any(String),
                { page: 1, pageSize: 10, 'filters.timeStart': START, 'filters.timeEnd': END, 'filters.module': 'Device' },
                undefined
            );
        });

        it('propagates controller errors', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue({ errorCode: -1, msg: 'boom' });
            await expect(callEventAlert(method, { page: 1, pageSize: 10, startTime: START, endTime: END })).rejects.toThrow('boom');
        });
    });

    it.each([true, false])('site and global alerts forward module and resolved=%s', async (resolved) => {
        vi.mocked(mockRequest.get).mockResolvedValue(makePaginatedResponse());

        await logOps.listSiteAlerts({ page: 1, pageSize: 10, startTime: START, endTime: END, module: 'Client', resolved }, 'site-123');
        await logOps.listGlobalAlerts({ page: 1, pageSize: 10, startTime: START, endTime: END, module: 'System', resolved });

        expect(mockRequest.get).toHaveBeenNthCalledWith(
            1,
            '/openapi/v1/test-omadac/sites/site-123/logs/alerts',
            { page: 1, pageSize: 10, 'filters.timeStart': START, 'filters.timeEnd': END, 'filters.module': 'Client', 'filters.resolved': resolved },
            undefined
        );
        expect(mockRequest.get).toHaveBeenNthCalledWith(
            2,
            '/openapi/v1/test-omadac/logs/alerts',
            { page: 1, pageSize: 10, 'filters.timeStart': START, 'filters.timeEnd': END, 'filters.module': 'System', 'filters.resolved': resolved },
            undefined
        );
    });

    it.each(['site', 'global'])('serializes %s audit ranges as one JSON query value, encoded once by Axios', async (scope) => {
        vi.mocked(mockRequest.get).mockResolvedValue(makePaginatedResponse());
        const headers = { 'X-Request-Id': 'audit' };
        const options = { page: 1, pageSize: 20, startTime: 0, endTime: 1678665599999, searchKey: 'admin' };
        if (scope === 'site') await logOps.listSiteAuditLogs(options, 'site/123', headers);
        else await logOps.listGlobalAuditLogs(options, headers);

        const path = scope === 'site' ? '/openapi/v1/test-omadac/sites/site%2F123/audit-logs' : '/openapi/v1/test-omadac/audit-logs';
        const filter = '[{"timeStart":0,"timeEnd":1678665599999}]';
        expect(mockRequest.get).toHaveBeenCalledExactlyOnceWith(
            path,
            { page: 1, pageSize: 20, 'filters.times': filter, searchKey: 'admin' },
            headers
        );
        const [, params] = vi.mocked(mockRequest.get).mock.calls[0];
        const query = new URL(axios.getUri({ url: path, params }), 'https://controller.invalid').searchParams;
        expect(query.get('filters.times')).toBe(filter);
        expect(JSON.parse(query.get('filters.times') ?? '')).toEqual([{ timeStart: 0, timeEnd: 1678665599999 }]);
    });

    it.each([{ startTime: 0 }, { endTime: 1678665599999 }])('rejects incomplete audit windows before dispatch: %j', async (window) => {
        const options = { page: 1, pageSize: 20, ...window };
        await expect(logOps.listSiteAuditLogs(options, 'site-123')).rejects.toThrow('require both startTime and endTime');
        await expect(logOps.listGlobalAuditLogs(options)).rejects.toThrow('require both startTime and endTime');
        expect(mockRequest.get).not.toHaveBeenCalled();
    });

    describe('listSiteAuditLogs', () => {
        it('should list site audit logs', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue(makePaginatedResponse([{ id: 'audit-1', action: 'login' }]));

            const result = await logOps.listSiteAuditLogs({ page: 1, pageSize: 10 }, 'site-123');

            expect(mockRequest.get).toHaveBeenCalledWith('/openapi/v1/test-omadac/sites/site-123/audit-logs', { page: 1, pageSize: 10 }, undefined);
            expect(result.data).toHaveLength(1);
        });
    });

    describe('listGlobalAuditLogs', () => {
        it('should list global audit logs', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue(makePaginatedResponse([{ id: 'global-audit-1' }]));

            const result = await logOps.listGlobalAuditLogs({ page: 1, pageSize: 10 });

            expect(mockRequest.get).toHaveBeenCalledWith('/openapi/v1/test-omadac/audit-logs', { page: 1, pageSize: 10 }, undefined);
            expect(result.data).toHaveLength(1);
        });
    });

    const makeSimpleResponse = (result: unknown = {}): { errorCode: number; result: unknown } => ({
        errorCode: 0,
        result,
    });

    describe('getLogSettingForSite', () => {
        it('should get site log notification settings (v1)', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue(makeSimpleResponse({ enabled: true }));
            await logOps.getLogSettingForSite();
            expect(mockRequest.get).toHaveBeenCalledWith('/openapi/v1/test-omadac/sites/default-site/site/log-notification', undefined, undefined);
        });
    });

    describe('getLogSettingForSiteV2', () => {
        it('should get site log notification settings (v2)', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue(makeSimpleResponse({}));
            await logOps.getLogSettingForSiteV2();
            expect(mockRequest.get).toHaveBeenCalledWith('/openapi/v2/test-omadac/sites/default-site/site/log-notification', undefined, undefined);
        });
    });

    describe('getAuditLogSettingForSite', () => {
        it('should get site audit log notification settings', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue(makeSimpleResponse({}));
            await logOps.getAuditLogSettingForSite();
            expect(mockRequest.get).toHaveBeenCalledWith('/openapi/v1/test-omadac/sites/default-site/site/audit-notification', undefined, undefined);
        });
    });

    describe('getLogSettingForGlobal', () => {
        it('should get global log notification settings (v1)', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue(makeSimpleResponse({}));
            await logOps.getLogSettingForGlobal();
            expect(mockRequest.get).toHaveBeenCalledWith('/openapi/v1/test-omadac/log-notification', undefined, undefined);
        });
    });

    describe('getLogSettingForGlobalV2', () => {
        it('should get global log notification settings (v2)', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue(makeSimpleResponse({}));
            await logOps.getLogSettingForGlobalV2();
            expect(mockRequest.get).toHaveBeenCalledWith('/openapi/v2/test-omadac/log-notification', undefined, undefined);
        });
    });

    describe('getAuditLogSettingForGlobal', () => {
        it('should get global audit log notification settings', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue(makeSimpleResponse({}));
            await logOps.getAuditLogSettingForGlobal();
            expect(mockRequest.get).toHaveBeenCalledWith('/openapi/v1/test-omadac/audit-notification', undefined, undefined);
        });
    });

    describe('getAuditLogsForGlobal', () => {
        it('should get global audit logs with pagination only', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue(makeSimpleResponse({ data: [] }));
            await logOps.getAuditLogsForGlobal(1, 10);
            expect(mockRequest.get).toHaveBeenCalledWith('/openapi/v1/test-omadac/audit-logs', { page: 1, pageSize: 10 }, undefined);
        });

        it('should pass optional filters', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue(makeSimpleResponse({ data: [] }));
            await logOps.getAuditLogsForGlobal(1, 10, { sortTime: 'desc', filterLevel: 'warning', searchKey: 'admin' });
            expect(mockRequest.get).toHaveBeenCalledWith(
                '/openapi/v1/test-omadac/audit-logs',
                { page: 1, pageSize: 10, 'sorts.time': 'desc', 'filters.level': 'warning', searchKey: 'admin' },
                undefined
            );
        });

        it('preserves the existing explicit JSON filter API', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue(makeSimpleResponse({ data: [] }));
            const filterTimes = '[{"timeStart":1678060800000,"timeEnd":1678665599999}]';
            await logOps.getAuditLogsForGlobal(1, 20, { filterTimes, filterResult: 0, filterAuditTypes: 'Log' });
            expect(mockRequest.get).toHaveBeenCalledWith(
                '/openapi/v1/test-omadac/audit-logs',
                { page: 1, pageSize: 20, 'filters.times': filterTimes, 'filters.result': 0, 'filters.auditTypes': 'Log' },
                undefined
            );
        });
    });

    describe('listSiteAuditLogs - optional params', () => {
        it('should pass optional startTime, endTime, searchKey', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue(makePaginatedResponse([{ id: 'audit-1' }]));
            await logOps.listSiteAuditLogs(
                { page: 1, pageSize: 10, startTime: 1640000000000, endTime: 1640100000000, searchKey: 'test' },
                'site-123'
            );
            expect(mockRequest.get).toHaveBeenCalledWith(
                '/openapi/v1/test-omadac/sites/site-123/audit-logs',
                { page: 1, pageSize: 10, 'filters.times': '[{"timeStart":1640000000000,"timeEnd":1640100000000}]', searchKey: 'test' },
                undefined
            );
        });
    });

    describe('listGlobalAuditLogs - optional params', () => {
        it('should pass optional startTime, endTime, searchKey', async () => {
            vi.mocked(mockRequest.get).mockResolvedValue(makePaginatedResponse([{ id: 'audit-1' }]));

            const result = await logOps.listGlobalAuditLogs({
                page: 1,
                pageSize: 10,
                startTime: 1640000000000,
                endTime: 1640100000000,
                searchKey: 'admin',
            });

            expect(mockRequest.get).toHaveBeenCalledWith(
                '/openapi/v1/test-omadac/audit-logs',
                { page: 1, pageSize: 10, 'filters.times': '[{"timeStart":1640000000000,"timeEnd":1640100000000}]', searchKey: 'admin' },
                undefined
            );
            expect(result.data).toHaveLength(1);
        });
    });
});
