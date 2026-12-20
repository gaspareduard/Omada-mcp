import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

import type { OmadaClient } from '../omadaClient/index.js';
import { customHeadersSchema, toToolResult, wrapToolHandler } from '../server/common.js';
import { eventAlertLogInputShape, toEventAlertLogResult } from '../utils/log-records.js';
import { createPaginationSchema } from '../utils/pagination-schema.js';
import { resolveMillisecondWindow } from '../utils/time-window.js';

export function registerListGlobalAlertsTool(server: McpServer, client: OmadaClient): void {
    const inputSchema = z.object({
        ...createPaginationSchema(100),
        ...eventAlertLogInputShape,
        module: z.enum(['System', 'Device']).optional().describe('Only return alerts from this module (System or Device; case-sensitive).'),
        resolved: z.boolean().optional().describe('true returns only resolved alerts, false only unresolved alerts; omit for both.'),
        customHeaders: customHeadersSchema,
    });

    server.registerTool(
        'listGlobalAlerts',
        {
            description:
                'List controller-level alert logs across all sites. Newest first. Queries the last 24 hours unless windowHours or both millisecond startTime/endTime (inclusive) are given; the applied window is returned as window, and an empty page only covers that window. Records carry logKey (event type code), module, content, time and level. alertLogStat totals are not narrowed by module.',
            inputSchema: inputSchema.shape,
        },
        wrapToolHandler('listGlobalAlerts', async (args) => {
            const window = resolveMillisecondWindow(args, { defaultHours: 24 });
            const page = await client.listGlobalAlerts(
                {
                    page: args.page,
                    pageSize: args.pageSize,
                    startTime: window.startTime,
                    endTime: window.endTime,
                    module: args.module,
                    resolved: args.resolved,
                },
                args.customHeaders
            );
            return toToolResult(toEventAlertLogResult(page, window, args.searchKey));
        })
    );
}
