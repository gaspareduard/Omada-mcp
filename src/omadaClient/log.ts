import type { CustomHeaders, OmadaApiResponse, PaginatedResult } from '../types/index.js';
import { assertMillisecondWindow } from '../utils/time-window.js';

import type { RequestHandler } from './request.js';
import type { SiteOperations } from './site.js';

export interface LogQueryOptions {
    page: number;
    pageSize: number;
    /** Unix milliseconds; provide both bounds when filtering audit logs. */
    startTime?: number;
    endTime?: number;
    searchKey?: string;
}

/** Event/alert module filter values for site logs (case-sensitive). */
export type SiteLogModule = 'System' | 'Device' | 'Client';
/** Event/alert module filter values for global logs (case-sensitive). */
export type GlobalLogModule = 'System' | 'Device';

/**
 * Query for event logs. The controller requires both bounds (Unix milliseconds,
 * inclusive) and has no keyword filter.
 */
export interface EventLogQueryOptions<M extends string = SiteLogModule | GlobalLogModule> {
    page: number;
    pageSize: number;
    startTime: number;
    endTime: number;
    module?: M;
}

/** Query for alert logs: event-log filters plus the optional resolved state. */
export interface AlertLogQueryOptions<M extends string = SiteLogModule | GlobalLogModule> extends EventLogQueryOptions<M> {
    resolved?: boolean;
}

/**
 * Log operations for the Omada API.
 * Covers site events, alerts, and audit logs.
 */
export class LogOperations {
    constructor(
        private readonly request: RequestHandler,
        private readonly site: SiteOperations,
        private readonly buildPath: (path: string, version?: string) => string
    ) {}

    /**
     * Build query parameters shared by the event and alert log reads. Validates the
     * window before any site resolution or request: the controller answers a missing
     * bound with HTTP 400 and a seconds value with a silently empty page. The Open API
     * has no keyword filter, so searchKey is never sent.
     */
    private buildEventAlertParams(options: AlertLogQueryOptions<string>): Record<string, unknown> {
        assertMillisecondWindow(options, 'Event and alert log queries');
        const params: Record<string, unknown> = {
            page: options.page,
            pageSize: options.pageSize,
            'filters.timeStart': options.startTime,
            'filters.timeEnd': options.endTime,
        };
        if (options.module !== undefined) {
            params['filters.module'] = options.module;
        }
        if (options.resolved !== undefined) {
            params['filters.resolved'] = options.resolved;
        }
        return params;
    }

    /**
     * List site event logs.
     * OperationId: getEventLogsForSite
     */
    public async listSiteEvents(
        options: EventLogQueryOptions<SiteLogModule>,
        siteId?: string,
        customHeaders?: CustomHeaders
    ): Promise<PaginatedResult<unknown>> {
        const params = this.buildEventAlertParams(options);
        const resolvedSiteId = await this.site.resolveSiteId(siteId);
        const path = this.buildPath(`/sites/${encodeURIComponent(resolvedSiteId)}/logs/events`);
        const response = await this.request.get<OmadaApiResponse<PaginatedResult<unknown>>>(path, params, customHeaders);
        return this.request.ensureSuccess(response);
    }

    /**
     * List site alert logs.
     * OperationId: getAlertLogsForSite
     */
    public async listSiteAlerts(
        options: AlertLogQueryOptions<SiteLogModule>,
        siteId?: string,
        customHeaders?: CustomHeaders
    ): Promise<PaginatedResult<unknown>> {
        const params = this.buildEventAlertParams(options);
        const resolvedSiteId = await this.site.resolveSiteId(siteId);
        const path = this.buildPath(`/sites/${encodeURIComponent(resolvedSiteId)}/logs/alerts`);
        const response = await this.request.get<OmadaApiResponse<PaginatedResult<unknown>>>(path, params, customHeaders);
        return this.request.ensureSuccess(response);
    }

    /**
     * List site audit logs.
     * OperationId: getAuditLogsForSite
     */
    public async listSiteAuditLogs(options: LogQueryOptions, siteId?: string, customHeaders?: CustomHeaders): Promise<PaginatedResult<unknown>> {
        const resolvedSiteId = await this.site.resolveSiteId(siteId);
        const path = this.buildPath(`/sites/${encodeURIComponent(resolvedSiteId)}/audit-logs`);

        const params: Record<string, unknown> = {
            page: options.page,
            pageSize: options.pageSize,
        };

        if ((options.startTime === undefined) !== (options.endTime === undefined)) {
            throw new Error('Audit log time filters require both startTime and endTime in Unix milliseconds.');
        }
        if (options.startTime !== undefined) {
            // Pass JSON to the HTTP client so it is URL-encoded exactly once.
            params['filters.times'] = JSON.stringify([{ timeStart: options.startTime, timeEnd: options.endTime }]);
        }
        if (options.searchKey) {
            params.searchKey = options.searchKey;
        }

        const response = await this.request.get<OmadaApiResponse<PaginatedResult<unknown>>>(path, params, customHeaders);
        return this.request.ensureSuccess(response);
    }

    /**
     * List global event logs (all sites).
     * OperationId: getEventLogsForGlobal
     */
    public async listGlobalEvents(options: EventLogQueryOptions<GlobalLogModule>, customHeaders?: CustomHeaders): Promise<PaginatedResult<unknown>> {
        const params = this.buildEventAlertParams(options);
        const path = this.buildPath('/logs/events');
        const response = await this.request.get<OmadaApiResponse<PaginatedResult<unknown>>>(path, params, customHeaders);
        return this.request.ensureSuccess(response);
    }

    /**
     * List global alert logs (all sites).
     * OperationId: getAlertLogsForGlobal
     */
    public async listGlobalAlerts(options: AlertLogQueryOptions<GlobalLogModule>, customHeaders?: CustomHeaders): Promise<PaginatedResult<unknown>> {
        const params = this.buildEventAlertParams(options);
        const path = this.buildPath('/logs/alerts');
        const response = await this.request.get<OmadaApiResponse<PaginatedResult<unknown>>>(path, params, customHeaders);
        return this.request.ensureSuccess(response);
    }

    /**
     * List global audit logs (all sites).
     * OperationId: getAuditLogsForGlobal
     */
    public async listGlobalAuditLogs(options: LogQueryOptions, customHeaders?: CustomHeaders): Promise<PaginatedResult<unknown>> {
        const path = this.buildPath('/audit-logs');

        const params: Record<string, unknown> = {
            page: options.page,
            pageSize: options.pageSize,
        };

        if ((options.startTime === undefined) !== (options.endTime === undefined)) {
            throw new Error('Audit log time filters require both startTime and endTime in Unix milliseconds.');
        }
        if (options.startTime !== undefined) {
            // Pass JSON to the HTTP client so it is URL-encoded exactly once.
            params['filters.times'] = JSON.stringify([{ timeStart: options.startTime, timeEnd: options.endTime }]);
        }
        if (options.searchKey) {
            params.searchKey = options.searchKey;
        }

        const response = await this.request.get<OmadaApiResponse<PaginatedResult<unknown>>>(path, params, customHeaders);
        return this.request.ensureSuccess(response);
    }

    // Logs, Events & Alerts tools (issue #42)

    /**
     * Get site log notification settings (v1).
     * OperationId: getLogSettingForSite
     */
    public async getLogSettingForSite(siteId?: string, customHeaders?: CustomHeaders): Promise<unknown> {
        const resolvedSiteId = await this.site.resolveSiteId(siteId);
        const path = this.buildPath(`/sites/${encodeURIComponent(resolvedSiteId)}/site/log-notification`);
        const response = await this.request.get<OmadaApiResponse<unknown>>(path, undefined, customHeaders);
        return this.request.ensureSuccess(response);
    }

    /**
     * Get site log notification settings (v2).
     * OperationId: getLogSettingForSiteV2
     */
    public async getLogSettingForSiteV2(siteId?: string, customHeaders?: CustomHeaders): Promise<unknown> {
        const resolvedSiteId = await this.site.resolveSiteId(siteId);
        const path = this.buildPath(`/sites/${encodeURIComponent(resolvedSiteId)}/site/log-notification`, 'v2');
        const response = await this.request.get<OmadaApiResponse<unknown>>(path, undefined, customHeaders);
        return this.request.ensureSuccess(response);
    }

    /**
     * Get site audit notification settings.
     * OperationId: getAuditLogSettingForSite
     */
    public async getAuditLogSettingForSite(siteId?: string, customHeaders?: CustomHeaders): Promise<unknown> {
        const resolvedSiteId = await this.site.resolveSiteId(siteId);
        const path = this.buildPath(`/sites/${encodeURIComponent(resolvedSiteId)}/site/audit-notification`);
        const response = await this.request.get<OmadaApiResponse<unknown>>(path, undefined, customHeaders);
        return this.request.ensureSuccess(response);
    }

    /**
     * Get global log notification settings (v1).
     * OperationId: getLogSettingForGlobal
     */
    public async getLogSettingForGlobal(customHeaders?: CustomHeaders): Promise<unknown> {
        const path = this.buildPath('/log-notification');
        const response = await this.request.get<OmadaApiResponse<unknown>>(path, undefined, customHeaders);
        return this.request.ensureSuccess(response);
    }

    /**
     * Get global log notification settings (v2).
     * OperationId: getLogSettingForGlobalV2
     */
    public async getLogSettingForGlobalV2(customHeaders?: CustomHeaders): Promise<unknown> {
        const path = this.buildPath('/log-notification', 'v2');
        const response = await this.request.get<OmadaApiResponse<unknown>>(path, undefined, customHeaders);
        return this.request.ensureSuccess(response);
    }

    /**
     * Get global audit notification settings.
     * OperationId: getAuditLogSettingForGlobal
     */
    public async getAuditLogSettingForGlobal(customHeaders?: CustomHeaders): Promise<unknown> {
        const path = this.buildPath('/audit-notification');
        const response = await this.request.get<OmadaApiResponse<unknown>>(path, undefined, customHeaders);
        return this.request.ensureSuccess(response);
    }

    /**
     * Get global audit logs (paginated, optional filters).
     * OperationId: getAuditLogsForGlobal
     */
    public async getAuditLogsForGlobal(
        page: number,
        pageSize: number,
        options?: {
            sortTime?: string;
            filterResult?: number;
            filterLevel?: string;
            filterAuditTypes?: string;
            filterTimes?: string;
            searchKey?: string;
        },
        customHeaders?: CustomHeaders
    ): Promise<unknown> {
        const path = this.buildPath('/audit-logs');
        const params: Record<string, unknown> = { page, pageSize };
        if (options?.sortTime !== undefined) params['sorts.time'] = options.sortTime;
        if (options?.filterResult !== undefined) params['filters.result'] = options.filterResult;
        if (options?.filterLevel !== undefined) params['filters.level'] = options.filterLevel;
        if (options?.filterAuditTypes !== undefined) params['filters.auditTypes'] = options.filterAuditTypes;
        if (options?.filterTimes !== undefined) params['filters.times'] = options.filterTimes;
        if (options?.searchKey !== undefined) params.searchKey = options.searchKey;
        const response = await this.request.get<OmadaApiResponse<unknown>>(path, params, customHeaders);
        return this.request.ensureSuccess(response);
    }
}
