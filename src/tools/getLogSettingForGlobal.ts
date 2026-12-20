import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

import type { OmadaClient } from '../omadaClient/index.js';
import { customHeadersSchema, toToolResult, wrapToolHandler } from '../server/common.js';
import { exposeLogKeys } from '../utils/log-records.js';

export function registerGetLogSettingForGlobalTool(server: McpServer, client: OmadaClient): void {
    server.registerTool(
        'getLogSettingForGlobal',
        {
            description:
                'Get global log notification settings (v1), including global alert recipients and notification rules. Each notification rule exposes its event type code as logKey.',
            inputSchema: z.object({ customHeaders: customHeadersSchema }).shape,
        },
        wrapToolHandler('getLogSettingForGlobal', async ({ customHeaders }) =>
            toToolResult(exposeLogKeys(await client.getLogSettingForGlobal(customHeaders), 'logNotifications'))
        )
    );
}
