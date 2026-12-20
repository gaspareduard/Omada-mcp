/**
 * Spec-conformance regression test for issue #34.
 *
 * Each case builds the real Operations class over a mocked RequestHandler, calls the
 * client method with only the arguments it requires (no optional filters), captures the
 * single outgoing request and checks it against the operation in docs/openapi/<NN-tag>.json:
 *
 *   (a) every query parameter the spec marks `required: true` is sent (not undefined/null),
 *   (b) every query key that is sent is documented for that operation,
 *   (c) the request path matches the spec path template and the HTTP method is GET.
 *
 * Omitting a required parameter makes the controller answer HTTP 400 with a Tomcat HTML
 * page; an undocumented parameter is silently ignored (e.g. searchKey on event logs).
 * axios drops undefined and null values when serialising, so both count as absent.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ClientOperations } from '../../src/omadaClient/client.js';
import { DeviceOperations } from '../../src/omadaClient/device.js';
import { InsightOperations } from '../../src/omadaClient/insight.js';
import { LogOperations } from '../../src/omadaClient/log.js';
import { MonitorOperations } from '../../src/omadaClient/monitor.js';
import { NetworkOperations } from '../../src/omadaClient/network.js';
import type { RequestHandler } from '../../src/omadaClient/request.js';
import { SecurityOperations } from '../../src/omadaClient/security.js';
import type { SiteOperations } from '../../src/omadaClient/site.js';

// ---------------------------------------------------------------------------
// OpenAPI spec access (individual tag files only, never 00-all.json)
// ---------------------------------------------------------------------------

interface SchemaObject {
    $ref?: string;
    type?: string;
    properties?: Record<string, unknown>;
    required?: string[];
}

interface ParameterObject {
    $ref?: string;
    name: string;
    in: string;
    required?: boolean;
    schema?: SchemaObject;
}

interface OperationObject {
    operationId?: string;
    parameters?: ParameterObject[];
}

interface SpecDocument {
    paths: Record<string, Record<string, unknown>>;
    components?: {
        schemas?: Record<string, SchemaObject>;
        parameters?: Record<string, ParameterObject>;
    };
}

interface QueryParamSpec {
    /** Documented query keys as they appear on the wire. */
    documented: Set<string>;
    /** Query keys that must be present. */
    required: string[];
}

interface SpecOperation {
    method: string;
    path: string;
    query: QueryParamSpec;
}

const specDir = fileURLToPath(new URL('../../docs/openapi/', import.meta.url));
const specCache = new Map<string, SpecDocument>();

function loadSpec(file: string): SpecDocument {
    if (file.startsWith('00-')) {
        throw new Error('Use the individual tag files, not 00-all.json.');
    }
    let spec = specCache.get(file);
    if (!spec) {
        spec = JSON.parse(readFileSync(`${specDir}${file}`, 'utf8')) as SpecDocument;
        specCache.set(file, spec);
    }
    return spec;
}

function resolveRef<T>(spec: SpecDocument, ref: string): T {
    const parts = ref.replace(/^#\//, '').split('/');
    let node: unknown = spec;
    for (const part of parts) {
        node = (node as Record<string, unknown> | undefined)?.[part];
    }
    if (node === undefined) {
        throw new Error(`Unresolvable $ref ${ref}`);
    }
    return node as T;
}

const HTTP_METHODS = new Set(['get', 'put', 'post', 'delete', 'patch', 'head', 'options']);

function findOperation(file: string, operationId: string): SpecOperation {
    const spec = loadSpec(file);
    const matches: SpecOperation[] = [];
    for (const [path, item] of Object.entries(spec.paths)) {
        const shared = (item.parameters as ParameterObject[] | undefined) ?? [];
        for (const [method, raw] of Object.entries(item)) {
            if (!HTTP_METHODS.has(method)) {
                continue;
            }
            const op = raw as OperationObject;
            if (op.operationId !== operationId) {
                continue;
            }
            const params = [...shared, ...(op.parameters ?? [])].map((p) => (p.$ref ? resolveRef<ParameterObject>(spec, p.$ref) : p));
            matches.push({ method: method.toUpperCase(), path, query: describeQuery(spec, params) });
        }
    }
    if (matches.length !== 1) {
        throw new Error(`Expected exactly one operation ${operationId} in ${file}, found ${matches.length}.`);
    }
    return matches[0];
}

/**
 * Collect the wire-level query keys. An object-typed query parameter uses the OpenAPI
 * default serialisation (style: form, explode: true): its properties become the keys.
 */
function describeQuery(spec: SpecDocument, params: ParameterObject[]): QueryParamSpec {
    const documented = new Set<string>();
    const required: string[] = [];
    for (const param of params.filter((p) => p.in === 'query')) {
        const schema = param.schema?.$ref ? resolveRef<SchemaObject>(spec, param.schema.$ref) : param.schema;
        if (schema?.type === 'object' && schema.properties) {
            for (const prop of Object.keys(schema.properties)) {
                documented.add(prop);
                if (param.required && schema.required?.includes(prop)) {
                    required.push(prop);
                }
            }
            continue;
        }
        documented.add(param.name);
        if (param.required) {
            required.push(param.name);
        }
    }
    return { documented, required };
}

function pathTemplateToRegExp(template: string): RegExp {
    const escaped = template
        .split(/\{[^}]+\}/)
        .map((segment) => segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('[^/?]+');
    return new RegExp(`^${escaped}$`);
}

// ---------------------------------------------------------------------------
// Request capture
// ---------------------------------------------------------------------------

interface CapturedRequest {
    method: string;
    path: string;
    /** Query keys actually serialised (undefined/null dropped, path query string merged). */
    query: Record<string, unknown>;
}

const NOW_MS = Date.UTC(2026, 2, 1, 12, 0, 0);
const NOW_S = Math.floor(NOW_MS / 1000);
const HOUR_MS = 3_600_000;

interface Ops {
    log: LogOperations;
    monitor: MonitorOperations;
    client: ClientOperations;
    insight: InsightOperations;
    security: SecurityOperations;
    device: DeviceOperations;
    network: NetworkOperations;
}

interface ConformanceCase {
    operationId: string;
    specFile: string;
    method: string;
    call: (ops: Ops) => Promise<unknown>;
    /**
     * Keys the controller is known to accept although the spec does not document them.
     * Each entry must be justified in a comment at the case.
     */
    knownUndocumented?: string[];
}

const cases: ConformanceCase[] = [
    // 10-log.json — event/alert logs (issue #34: missing filters.timeStart/timeEnd, undocumented searchKey)
    {
        operationId: 'getEventLogsForSite',
        specFile: '10-log.json',
        method: 'log.listSiteEvents',
        call: (o) => o.log.listSiteEvents({ page: 1, pageSize: 10, startTime: NOW_MS - 24 * HOUR_MS, endTime: NOW_MS }),
    },
    {
        operationId: 'getAlertLogsForSite',
        specFile: '10-log.json',
        method: 'log.listSiteAlerts',
        call: (o) => o.log.listSiteAlerts({ page: 1, pageSize: 10, startTime: NOW_MS - 24 * HOUR_MS, endTime: NOW_MS }),
    },
    {
        operationId: 'getEventLogsForGlobal',
        specFile: '10-log.json',
        method: 'log.listGlobalEvents',
        call: (o) => o.log.listGlobalEvents({ page: 1, pageSize: 10, startTime: NOW_MS - 24 * HOUR_MS, endTime: NOW_MS }),
    },
    {
        operationId: 'getAlertLogsForGlobal',
        specFile: '10-log.json',
        method: 'log.listGlobalAlerts',
        call: (o) => o.log.listGlobalAlerts({ page: 1, pageSize: 10, startTime: NOW_MS - 24 * HOUR_MS, endTime: NOW_MS }),
    },

    // 07-monitor.json — dashboard reads (required start/end were never sent)
    {
        operationId: 'getWifiSummary',
        specFile: '07-monitor.json',
        method: 'monitor.getDashboardWifiSummary',
        call: (o) => o.monitor.getDashboardWifiSummary(),
    },
    {
        operationId: 'getSwitchSummary',
        specFile: '07-monitor.json',
        method: 'monitor.getDashboardSwitchSummary',
        call: (o) => o.monitor.getDashboardSwitchSummary(),
    },
    {
        operationId: 'getTrafficActivities',
        specFile: '07-monitor.json',
        method: 'monitor.getDashboardTrafficActivities',
        call: (o) => o.monitor.getDashboardTrafficActivities(),
    },
    {
        operationId: 'getTopCpuUsageWithTimeRange',
        specFile: '07-monitor.json',
        method: 'monitor.getDashboardTopCpuUsage',
        call: (o) => o.monitor.getDashboardTopCpuUsage(),
    },
    {
        operationId: 'getTopMemoryUsageWithTimeRange',
        specFile: '07-monitor.json',
        method: 'monitor.getDashboardTopMemoryUsage',
        call: (o) => o.monitor.getDashboardTopMemoryUsage(),
    },
    {
        operationId: 'getActiveSwitches',
        specFile: '07-monitor.json',
        method: 'monitor.getDashboardMostActiveSwitches',
        call: (o) => o.monitor.getDashboardMostActiveSwitches(),
    },
    {
        operationId: 'getActiveAps',
        specFile: '07-monitor.json',
        method: 'monitor.getDashboardMostActiveEaps',
        call: (o) => o.monitor.getDashboardMostActiveEaps(),
    },
    {
        operationId: 'getTrafficDistribution',
        specFile: '07-monitor.json',
        method: 'monitor.getTrafficDistribution',
        call: (o) => o.monitor.getTrafficDistribution(undefined, NOW_S - 3600, NOW_S),
    },
    {
        operationId: 'getRetryAndDroppedRate',
        specFile: '07-monitor.json',
        method: 'monitor.getRetryAndDroppedRate',
        call: (o) => o.monitor.getRetryAndDroppedRate(undefined, NOW_S - 3600, NOW_S),
    },
    {
        operationId: 'getIspLoad',
        specFile: '07-monitor.json',
        method: 'monitor.getIspLoad',
        call: (o) => o.monitor.getIspLoad(undefined, NOW_S - 3600, NOW_S),
    },
    {
        operationId: 'getGridDashboardTunnelStats',
        specFile: '07-monitor.json',
        method: 'monitor.getGridDashboardTunnelStats',
        call: (o) => o.monitor.getGridDashboardTunnelStats(undefined, 0),
    },
    {
        operationId: 'getGridDashboardOpenVpnTunnelStats',
        specFile: '07-monitor.json',
        method: 'monitor.getGridDashboardOpenVpnTunnelStats',
        call: (o) => o.monitor.getGridDashboardOpenVpnTunnelStats(undefined, 0),
    },

    // 05-client.json
    {
        operationId: 'getPastClientNum',
        specFile: '05-client.json',
        method: 'client.getPastClientNum',
        call: (o) => o.client.getPastClientNum(NOW_S - 3600, NOW_S),
    },

    // 09-insight.json
    {
        operationId: 'getThreatList',
        specFile: '09-insight.json',
        method: 'insight.listSiteThreatManagement',
        call: (o) => o.insight.listSiteThreatManagement({ page: 1, pageSize: 10 }),
    },
    {
        operationId: 'getThreatDetail',
        specFile: '09-insight.json',
        method: 'insight.getThreatDetail',
        call: (o) => o.insight.getThreatDetail('threat-1'),
    },

    // 13-global-security.json
    {
        operationId: 'getGlobalThreatList',
        specFile: '13-global-security.json',
        method: 'security.getThreatList',
        call: (o) => o.security.getThreatList({ archived: false, page: 1, pageSize: 10, startTime: NOW_S - 86_400, endTime: NOW_S }),
    },
    {
        operationId: 'getGlobalTopThreatList',
        specFile: '13-global-security.json',
        method: 'security.getTopThreats',
        call: (o) => o.security.getTopThreats(),
    },
    {
        operationId: 'getThreatCount',
        specFile: '13-global-security.json',
        method: 'security.getThreatSeverity',
        call: (o) => o.security.getThreatSeverity(NOW_S - 86_400, NOW_S),
    },

    // 12-global-setting.json
    {
        operationId: 'getWebhookLogsForGlobal',
        specFile: '12-global-setting.json',
        method: 'security.getWebhookLogsForGlobal',
        call: (o) => o.security.getWebhookLogsForGlobal(1, 10, 'webhook-1', NOW_MS - 24 * HOUR_MS, NOW_MS),
    },

    // 03-device.json
    {
        operationId: 'getGridFirmwarePoolList',
        specFile: '03-device.json',
        method: 'device.listUpgradeOverviewFirmwares',
        call: (o) => o.device.listUpgradeOverviewFirmwares(1, 10),
    },
    // searchKey is embedded in the path string rather than the params object; the capture
    // merges the path query string, so it is checked like any other query key.
    { operationId: 'searchGlobalDevice', specFile: '03-device.json', method: 'device.searchDevices', call: (o) => o.device.searchDevices('ap') },

    // 04-site-setting.json
    { operationId: 'getSsidsBySite', specFile: '04-site-setting.json', method: 'network.getSsidsBySite', call: (o) => o.network.getSsidsBySite(3) },
    { operationId: 'getSsidsBySite', specFile: '04-site-setting.json', method: 'network.listAllSsids', call: (o) => o.network.listAllSsids() },
    {
        operationId: 'getPPSKProfiles',
        specFile: '04-site-setting.json',
        method: 'network.getPPSKProfiles',
        call: (o) => o.network.getPPSKProfiles(0),
    },
    {
        operationId: 'getDnsCacheList',
        specFile: '04-site-setting.json',
        method: 'network.getDnsCacheDataList',
        call: (o) => o.network.getDnsCacheDataList(),
        // Known spec exception: the spec documents a single object query parameter `arg4`
        // (DnsCacheQueryVO: currentPage, currentPageSize, type, none required). The
        // controller accepts page/pageSize instead, so those two keys are allowed here.
        knownUndocumented: ['page', 'pageSize'],
    },
];

describe('spec conformance: required and documented query parameters (issue #34)', () => {
    let request: {
        get: ReturnType<typeof vi.fn>;
        fetchPaginated: ReturnType<typeof vi.fn>;
        request: ReturnType<typeof vi.fn>;
        ensureSuccess: ReturnType<typeof vi.fn>;
    };
    let ops: Ops;

    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(NOW_MS);

        const ok = { errorCode: 0, msg: 'Success.', result: [] };
        request = {
            get: vi.fn().mockResolvedValue(ok),
            fetchPaginated: vi.fn().mockResolvedValue([]),
            request: vi.fn().mockResolvedValue(ok),
            ensureSuccess: vi.fn((response: { result: unknown }) => response.result),
        };
        const site = { resolveSiteId: vi.fn(async (siteId?: string) => siteId ?? 'site-1') } as unknown as SiteOperations;
        const buildPath = (path: string, version = 'v1'): string => `/openapi/${version}/omadac-test${path}`;
        const handler = request as unknown as RequestHandler;

        ops = {
            log: new LogOperations(handler, site, buildPath),
            monitor: new MonitorOperations(handler, site, buildPath),
            client: new ClientOperations(handler, site, buildPath),
            insight: new InsightOperations(handler, site, buildPath),
            security: new SecurityOperations(handler, buildPath),
            device: new DeviceOperations(handler, site, buildPath),
            network: new NetworkOperations(handler, site, buildPath),
        };
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    function captureSingleRequest(): CapturedRequest {
        const captured: Array<{ method: string; url: string; params: unknown }> = [
            ...request.get.mock.calls.map((c) => ({ method: 'GET', url: c[0] as string, params: c[1] })),
            ...request.fetchPaginated.mock.calls.map((c) => ({ method: 'GET', url: c[0] as string, params: c[1] })),
            ...request.request.mock.calls.map((c) => {
                const config = c[0] as { method?: string; url: string; params?: unknown };
                return { method: (config.method ?? 'GET').toUpperCase(), url: config.url, params: config.params };
            }),
        ];
        expect(captured, 'exactly one controller request').toHaveLength(1);

        const [{ method, url, params }] = captured;
        const [path, queryString = ''] = url.split('?');
        const query: Record<string, unknown> = {};
        for (const [key, value] of new URLSearchParams(queryString)) {
            query[key] = value;
        }
        for (const [key, value] of Object.entries((params as Record<string, unknown> | undefined) ?? {})) {
            if (value !== undefined && value !== null) {
                query[key] = value;
            }
        }
        return { method, path, query };
    }

    it.each(cases.map((c) => [`${c.operationId} via ${c.method}`, c] as const))('%s', async (_label, testCase) => {
        const spec = findOperation(testCase.specFile, testCase.operationId);

        await testCase.call(ops);
        const sent = captureSingleRequest();

        // (c) the route and method are the documented ones
        expect(sent.method).toBe(spec.method);
        expect(sent.path).toMatch(pathTemplateToRegExp(spec.path));

        // (a) every spec-required query parameter is present
        const missing = spec.query.required.filter((name) => !(name in sent.query));
        expect(missing, `required query parameters missing for ${testCase.operationId}`).toEqual([]);

        // (b) every sent key is documented (or an explicitly justified exception)
        const allowed = new Set([...spec.query.documented, ...(testCase.knownUndocumented ?? [])]);
        const undocumented = Object.keys(sent.query).filter((key) => !allowed.has(key));
        expect(undocumented, `undocumented query parameters sent for ${testCase.operationId}`).toEqual([]);

        // A known exception must stay necessary; otherwise remove it.
        for (const key of testCase.knownUndocumented ?? []) {
            expect(spec.query.documented.has(key), `${key} is now documented; drop the exception`).toBe(false);
        }
    });

    describe('spec helpers', () => {
        it('rejects 00-all.json and ambiguous or missing operationIds', () => {
            expect(() => findOperation('00-all.json', 'getWifiSummary')).toThrow(/individual tag files/);
            expect(() => findOperation('07-monitor.json', 'doesNotExist')).toThrow(/found 0/);
        });

        it('expands object query parameters into their properties and resolves $refs', () => {
            const spec: SpecDocument = {
                paths: {},
                components: {
                    schemas: { Q: { type: 'object', properties: { a: {}, b: {} }, required: ['a'] } },
                    parameters: { P: { name: 'p', in: 'query', required: true } },
                },
            };
            const query = describeQuery(spec, [
                { name: 'arg', in: 'query', required: true, schema: { $ref: '#/components/schemas/Q' } },
                resolveRef<ParameterObject>(spec, '#/components/parameters/P'),
                { name: 'opt', in: 'query' },
                { name: 'siteId', in: 'path', required: true },
            ]);
            expect([...query.documented].sort()).toEqual(['a', 'b', 'opt', 'p']);
            expect(query.required.sort()).toEqual(['a', 'p']);
            expect(() => resolveRef(spec, '#/components/schemas/Missing')).toThrow(/Unresolvable/);
        });

        it('builds anchored path regexes from templates', () => {
            const re = pathTemplateToRegExp('/openapi/v1/{omadacId}/sites/{siteId}/logs/events');
            expect(re.test('/openapi/v1/omadac-test/sites/site-1/logs/events')).toBe(true);
            expect(re.test('/openapi/v1/omadac-test/sites/site-1/logs/events/extra')).toBe(false);
            expect(re.test('/openapi/v1/omadac-test/logs/events')).toBe(false);
        });
    });
});
