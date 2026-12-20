import type { CustomHeaders, OmadaApiResponse, PaginatedResult } from '../types/index.js';
import { resolveSecondWindow } from '../utils/time-window.js';
import type { RequestHandler } from './request.js';
import type { SiteOperations } from './site.js';

export interface SiteThreatListOptions {
    page: number;
    pageSize: number;
    /** Window start, Unix seconds. Provide both bounds or neither (default: the last 24 hours ending now). */
    startTime?: number;
    /** Window end, Unix seconds. */
    endTime?: number;
    /** Query archived threats instead of active ones. Default false. */
    archived?: boolean;
    /** Severity filter: 0 Critical, 1 Major, 2 Moderate, 3 Minor, 4 Low. */
    severity?: number;
    /** Sort by time. */
    sortTime?: 'asc' | 'desc';
    /** Fuzzy match on threat description, classification or classification description. */
    searchKey?: string;
}

/** Default site threat-management window: the last 24 hours, in seconds. */
export const SITE_THREAT_DEFAULT_WINDOW_SECONDS = 86_400;

/**
 * Insight operations for the Omada API.
 * Covers site-level threat management, WIDS, rogue APs, and VPN stats.
 */
export class InsightOperations {
    constructor(
        private readonly request: RequestHandler,
        private readonly site: SiteOperations,
        private readonly buildPath: (path: string) => string
    ) {}

    /**
     * List site-level threat management events.
     * OperationId: getThreatList (09-insight.json)
     *
     * The controller requires archived, page, pageSize, filters.startTime and
     * filters.endTime (Unix seconds); a missing one is answered with HTTP 400.
     * The window is validated before the site is resolved so bad input never
     * reaches the controller.
     */
    public async listSiteThreatManagement(
        options: SiteThreatListOptions,
        siteId?: string,
        customHeaders?: CustomHeaders
    ): Promise<PaginatedResult<unknown>> {
        const window = resolveSecondWindow(
            { start: options.startTime, end: options.endTime },
            { defaultSeconds: SITE_THREAT_DEFAULT_WINDOW_SECONDS, names: { start: 'startTime', end: 'endTime' } }
        );
        const resolvedSiteId = await this.site.resolveSiteId(siteId);
        const path = this.buildPath(`/sites/${encodeURIComponent(resolvedSiteId)}/ips/grid/threat-management`);

        const params: Record<string, unknown> = {
            archived: options.archived ?? false,
            page: options.page,
            pageSize: options.pageSize,
            'filters.startTime': window.start,
            'filters.endTime': window.end,
        };

        if (options.severity !== undefined) {
            params['filters.severity'] = options.severity;
        }
        if (options.sortTime) {
            params['sorts.time'] = options.sortTime;
        }
        if (options.searchKey) {
            params.searchKey = options.searchKey;
        }

        const response = await this.request.get<OmadaApiResponse<PaginatedResult<unknown>>>(path, params, customHeaders);
        return this.request.ensureSuccess(response);
    }

    /**
     * Get WIDS (Wireless Intrusion Detection System) information for a site.
     * OperationId: getWids
     */
    public async getWids(siteId?: string, customHeaders?: CustomHeaders): Promise<unknown> {
        const resolvedSiteId = await this.site.resolveSiteId(siteId);
        const path = this.buildPath(`/sites/${encodeURIComponent(resolvedSiteId)}/insight/wids`);
        const response = await this.request.get<OmadaApiResponse<unknown>>(path, undefined, customHeaders);
        return this.request.ensureSuccess(response);
    }

    /**
     * Get WIDS blacklist for a site.
     * OperationId: getWidsBlacklist
     */
    public async getWidsBlacklist(siteId?: string, customHeaders?: CustomHeaders): Promise<unknown[]> {
        const resolvedSiteId = await this.site.resolveSiteId(siteId);
        const path = this.buildPath(`/sites/${encodeURIComponent(resolvedSiteId)}/insight/wids/blacklist`);
        return await this.request.fetchPaginated<unknown>(path, {}, customHeaders);
    }

    /**
     * Get rogue APs detected in a site.
     * OperationId: getRogueAps
     */
    public async getRogueAps(siteId?: string, customHeaders?: CustomHeaders): Promise<unknown[]> {
        const resolvedSiteId = await this.site.resolveSiteId(siteId);
        const path = this.buildPath(`/sites/${encodeURIComponent(resolvedSiteId)}/insight/rogueaps`);
        return await this.request.fetchPaginated<unknown>(path, {}, customHeaders);
    }

    /**
     * Get VPN tunnel statistics for a site.
     * OperationId: getVpnTunnelStats
     */
    public async getVpnTunnelStats(page: number, pageSize: number, siteId?: string, customHeaders?: CustomHeaders): Promise<unknown> {
        const resolvedSiteId = await this.site.resolveSiteId(siteId);
        const path = this.buildPath(`/sites/${encodeURIComponent(resolvedSiteId)}/setting/vpn/stats/tunnel`);
        const response = await this.request.get<OmadaApiResponse<unknown>>(path, { page, pageSize }, customHeaders);
        return this.request.ensureSuccess(response);
    }

    /**
     * Get IPsec VPN statistics for a site.
     * OperationId: getIpsecVpnStats
     */
    public async getIpsecVpnStats(page: number, pageSize: number, siteId?: string, customHeaders?: CustomHeaders): Promise<unknown> {
        const resolvedSiteId = await this.site.resolveSiteId(siteId);
        const path = this.buildPath(`/sites/${encodeURIComponent(resolvedSiteId)}/setting/vpn/stats/ipsec`);
        const response = await this.request.get<OmadaApiResponse<unknown>>(path, { page, pageSize }, customHeaders);
        return this.request.ensureSuccess(response);
    }

    /**
     * Get insight client list for a site.
     * OperationId: getInsightClients
     */
    public async listInsightClients(
        page: number,
        pageSize: number,
        siteId?: string,
        customHeaders?: CustomHeaders
    ): Promise<PaginatedResult<unknown>> {
        const resolvedSiteId = await this.site.resolveSiteId(siteId);
        const path = this.buildPath(`/sites/${encodeURIComponent(resolvedSiteId)}/insight/clients`);
        const response = await this.request.get<OmadaApiResponse<PaginatedResult<unknown>>>(path, { page, pageSize }, customHeaders);
        return this.request.ensureSuccess(response);
    }

    /**
     * Get routing table for a site.
     * OperationId: getGridRouting
     */
    public async getRoutingTable(type: string, siteId?: string, customHeaders?: CustomHeaders): Promise<unknown[]> {
        const resolvedSiteId = await this.site.resolveSiteId(siteId);
        const path = this.buildPath(`/sites/${encodeURIComponent(resolvedSiteId)}/insight/routing/${encodeURIComponent(type)}`);
        return await this.request.fetchPaginated<unknown>(path, {}, customHeaders);
    }

    /**
     * Get threat detail by ID for a site.
     * OperationId: getThreatDetail
     *
     * @param threatId - The ID of the threat to retrieve
     * @param time - Unix timestamp in seconds to scope the threat lookup. Defaults to current time if not provided.
     * @param siteId - Optional site ID (uses default if not provided)
     */
    public async getThreatDetail(threatId: string, time?: number, siteId?: string, customHeaders?: CustomHeaders): Promise<unknown> {
        const resolvedSiteId = await this.site.resolveSiteId(siteId);
        const path = this.buildPath(`/sites/${encodeURIComponent(resolvedSiteId)}/ips/threat/${encodeURIComponent(threatId)}`);
        const effectiveTime = time ?? Math.floor(Date.now() / 1000);
        const params: Record<string, unknown> = { time: effectiveTime };
        const response = await this.request.get<OmadaApiResponse<unknown>>(path, params, customHeaders);
        return this.request.ensureSuccess(response);
    }
}
