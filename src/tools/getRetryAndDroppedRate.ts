import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

import type { OmadaClient } from '../omadaClient/index.js';
import { siteInputSchema, toToolResult, wrapToolHandler } from '../server/common.js';

const inputSchema = siteInputSchema.extend({
    start: z
        .number()
        .int()
        .positive()
        .describe(
            'Start of the time range as a Unix timestamp in SECONDS (10 digits, e.g. Math.floor(Date.now() / 1000) - 3600 for the last hour), not milliseconds. Must be paired with end.'
        ),
    end: z
        .number()
        .int()
        .positive()
        .describe(
            'End of the time range as a Unix timestamp in SECONDS (10 digits, e.g. Math.floor(Date.now() / 1000)), not milliseconds. Must be paired with start.'
        ),
});

export function registerGetRetryAndDroppedRateTool(server: McpServer, client: OmadaClient): void {
    server.registerTool(
        'getRetryAndDroppedRate',
        {
            description:
                'Get wireless retry rate and dropped packet rate over a time range. High retry rates indicate RF interference or weak signal; high drop rates indicate capacity or hardware issues. Useful for diagnosing WiFi quality problems. start and end are Unix timestamps in seconds (not milliseconds); millisecond values and a reversed window are rejected before the request because the controller would return silently empty data.',
            inputSchema: inputSchema.shape,
        },
        wrapToolHandler('getRetryAndDroppedRate', async ({ siteId, start, end, customHeaders }) =>
            toToolResult(await client.getRetryAndDroppedRate(siteId, start, end, customHeaders))
        )
    );
}
