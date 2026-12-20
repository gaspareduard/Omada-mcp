import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

import type { OmadaClient } from '../omadaClient/index.js';
import { customHeadersSchema, toToolResult, wrapToolHandler } from '../server/common.js';
import { createPaginationSchema } from '../utils/pagination-schema.js';

const inputSchema = {
    ...createPaginationSchema(),
    channel: z
        .union([z.literal(0), z.literal(1), z.literal(2)])
        .default(0)
        .describe('Firmware release channel: 0 stable (default), 1 release candidate (RC), 2 beta.'),
    customHeaders: customHeadersSchema,
};

export function registerListUpgradeOverviewFirmwaresTool(server: McpServer, client: OmadaClient): void {
    server.registerTool(
        'listUpgradeOverviewFirmwares',
        {
            description:
                'List the firmware pool in the controller upgrade overview (one page): the latest firmware per device model for a release channel (0 stable by default, 1 RC, 2 beta).',
            inputSchema,
        },
        wrapToolHandler('listUpgradeOverviewFirmwares', async ({ page, pageSize, channel, customHeaders }) =>
            toToolResult(await client.listUpgradeOverviewFirmwares(page, pageSize, channel, customHeaders))
        )
    );
}
