import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

import type { OmadaClient } from '../omadaClient/index.js';
import { customHeadersSchema, toToolResult, wrapToolHandler } from '../server/common.js';

export function registerGetTopThreatsTool(server: McpServer, client: OmadaClient): void {
    const inputSchema = z.object({
        startTime: z
            .number()
            .int()
            .optional()
            .describe('Window start as a Unix timestamp in SECONDS. Provide both startTime and endTime, or neither for the last 24 hours.'),
        endTime: z
            .number()
            .int()
            .optional()
            .describe('Window end as a Unix timestamp in SECONDS. Provide both startTime and endTime, or neither for the last 24 hours.'),
        customHeaders: customHeadersSchema,
    });

    server.registerTool(
        'getTopThreats',
        {
            description:
                'Get the top threats across all sites from the global threat-management view, grouped by source geography and by classification. Returns an object { geo: [...], classification: [...] }. The time window is in Unix SECONDS: pass both startTime and endTime, or neither for the last 24 hours ending now.',
            inputSchema: inputSchema.shape,
        },
        wrapToolHandler('getTopThreats', async ({ startTime, endTime, customHeaders }) =>
            toToolResult(await client.getTopThreats({ startTime, endTime }, customHeaders))
        )
    );
}
