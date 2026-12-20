import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

import type { OmadaClient } from '../omadaClient/index.js';
import { siteInputSchema, toToolResult, wrapToolHandler } from '../server/common.js';

const inputSchema = z.object({
    type: z
        .union([z.literal(1), z.literal(2), z.literal(3)])
        .default(3)
        .describe('Device type whose SSIDs to list: 1 AP, 2 wireless router, 3 AP and wireless router (default).'),
    ...siteInputSchema.shape,
});

export function registerListAllSsidsTool(server: McpServer, client: OmadaClient): void {
    server.registerTool(
        'listAllSsids',
        {
            description:
                'List all wireless SSIDs in a site, grouped by WLAN group. Returns an array of { wlanId, wlanName, ssidList } covering APs and wireless routers by default (type 3); pass type 1 for APs only or 2 for wireless routers only. Use getSsidDetail for full per-SSID settings.',
            inputSchema: inputSchema.shape,
        },
        wrapToolHandler('listAllSsids', async ({ type, siteId, customHeaders }) =>
            toToolResult(await client.listAllSsids(siteId, customHeaders, type))
        )
    );
}
