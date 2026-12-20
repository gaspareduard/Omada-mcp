import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

import type { OmadaClient } from '../omadaClient/index.js';
import { customHeadersSchema, toToolResult, wrapToolHandler } from '../server/common.js';
import { createPaginationSchema } from '../utils/pagination-schema.js';

export function registerListSiteThreatManagementTool(server: McpServer, client: OmadaClient): void {
    const inputSchema = z.object({
        ...createPaginationSchema(100),
        siteId: z.string().min(1).optional(),
        startTime: z
            .number()
            .int()
            .optional()
            .describe(
                'Window start as a Unix timestamp in SECONDS (e.g. 1682000000). Provide both startTime and endTime, or neither for the last 24 hours.'
            ),
        endTime: z
            .number()
            .int()
            .optional()
            .describe(
                'Window end as a Unix timestamp in SECONDS (e.g. 1682086400). Provide both startTime and endTime, or neither for the last 24 hours.'
            ),
        archived: z.boolean().default(false).describe('List archived threats instead of active ones. Default false.'),
        severity: z
            .number()
            .int()
            .min(0)
            .max(4)
            .optional()
            .describe('Only threats of this severity: 0 Critical, 1 Major, 2 Moderate, 3 Minor, 4 Low.'),
        sortTime: z.enum(['asc', 'desc']).optional().describe('Sort by detection time.'),
        searchKey: z.string().optional().describe('Fuzzy match on threat description, classification or classification description.'),
        customHeaders: customHeadersSchema,
    });

    server.registerTool(
        'listSiteThreatManagement',
        {
            description:
                'List site-level IPS threat-management events (one page). The time window is in Unix SECONDS: pass both startTime and endTime, or neither for the last 24 hours ending now; millisecond values and reversed windows are rejected. Lists active threats unless archived is true; filter by severity (0 Critical to 4 Low) or searchKey, sort by time.',
            inputSchema: inputSchema.shape,
        },
        wrapToolHandler('listSiteThreatManagement', async (args) =>
            toToolResult(
                await client.listSiteThreatManagement(
                    {
                        page: args.page,
                        pageSize: args.pageSize,
                        startTime: args.startTime,
                        endTime: args.endTime,
                        archived: args.archived,
                        severity: args.severity,
                        sortTime: args.sortTime,
                        searchKey: args.searchKey,
                    },
                    args.siteId,
                    args.customHeaders
                )
            )
        )
    );
}
