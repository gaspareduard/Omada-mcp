import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

import type { OmadaClient } from '../omadaClient/index.js';
import { siteInputSchema, toToolResult, wrapToolHandler } from '../server/common.js';

const inputSchema = siteInputSchema.extend({
    start: z
        .number()
        .int()
        .min(0)
        .describe('Start of the time range as a Unix timestamp in SECONDS (10 digits, e.g. 1682000000), not milliseconds. Must be paired with end.'),
    end: z
        .number()
        .int()
        .min(0)
        .describe('End of the time range as a Unix timestamp in SECONDS (10 digits, e.g. 1682086400), not milliseconds. Must be paired with start.'),
});

export function registerGetPastClientNumTool(server: McpServer, client: OmadaClient): void {
    server.registerTool(
        'getPastClientNum',
        {
            description:
                "Get historical client count trend over a time range. Returns a time-series of client counts to show how connected devices changed over the specified period. Requires start and end as Unix SECONDS (not milliseconds); millisecond values and a reversed window are rejected. Note: the controller reads this endpoint's bounds as milliseconds despite the OpenAPI spec (verified on controller 6.3.0.111), so the server converts the seconds you pass to milliseconds on the wire.",
            inputSchema: inputSchema.shape,
        },
        wrapToolHandler('getPastClientNum', async ({ start, end, siteId, customHeaders }) =>
            toToolResult(await client.getPastClientNum(start, end, siteId, customHeaders))
        )
    );
}
