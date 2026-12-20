import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

import type { OmadaClient } from '../omadaClient/index.js';
import { customHeadersSchema, toToolResult, wrapToolHandler } from '../server/common.js';
import { eventAlertLogInputShape, toEventAlertLogResult } from '../utils/log-records.js';
import { createPaginationSchema } from '../utils/pagination-schema.js';
import { resolveMillisecondWindow } from '../utils/time-window.js';

export function registerListSiteAlertsTool(server: McpServer, client: OmadaClient): void {
    const inputSchema = z.object({
        ...createPaginationSchema(100),
        siteId: z
            .string()
            .min(1)
            .optional()
            .describe('Site ID to target. If omitted, uses the default site from OMADA_SITE_ID config. Use listSites to discover site IDs.'),
        ...eventAlertLogInputShape,
        module: z
            .enum(['System', 'Device', 'Client'])
            .optional()
            .describe('Only return alerts from this module (System, Device or Client; case-sensitive).'),
        resolved: z.boolean().optional().describe('true returns only resolved alerts, false only unresolved alerts; omit for both.'),
        customHeaders: customHeadersSchema,
    });

    server.registerTool(
        'listSiteAlerts',
        {
            description:
                'List alert logs for a site (device failures, threshold breaches, security events). Newest first. Queries the last 24 hours unless windowHours or both millisecond startTime/endTime (inclusive) are given; the applied window is returned as window, and an empty page only covers that window. Records carry logKey (event type code), module, content, time and level. alertLogStat totals are not narrowed by module.',
            inputSchema: inputSchema.shape,
        },
        wrapToolHandler('listSiteAlerts', async (args) => {
            const window = resolveMillisecondWindow(args, { defaultHours: 24 });
            const page = await client.listSiteAlerts(
                {
                    page: args.page,
                    pageSize: args.pageSize,
                    startTime: window.startTime,
                    endTime: window.endTime,
                    module: args.module,
                    resolved: args.resolved,
                },
                args.siteId,
                args.customHeaders
            );
            return toToolResult(toEventAlertLogResult(page, window, args.searchKey));
        })
    );
}
