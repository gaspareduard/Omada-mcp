import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

import type { OmadaClient } from '../omadaClient/index.js';
import { customHeadersSchema, toToolResult, wrapToolHandler } from '../server/common.js';
import { exposeLogKeys } from '../utils/log-records.js';

export function registerGetLogSettingForGlobalV2Tool(server: McpServer, client: OmadaClient): void {
    server.registerTool(
        'getLogSettingForGlobalV2',
        {
            description:
                'Get global log notification settings (v2), with extended notification configuration options. Each notification rule exposes its event type code as logKey.',
            inputSchema: z.object({ customHeaders: customHeadersSchema }).shape,
        },
        wrapToolHandler('getLogSettingForGlobalV2', async ({ customHeaders }) =>
            toToolResult(
                exposeLogKeys(exposeLogKeys(await client.getLogSettingForGlobalV2(customHeaders), 'alertNotifications'), 'eventNotifications')
            )
        )
    );
}
