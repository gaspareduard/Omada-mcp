import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { OmadaClient } from '../omadaClient/index.js';
import { siteInputSchema, toToolResult, wrapToolHandler } from '../server/common.js';
import { exposeLogKeys } from '../utils/log-records.js';

export function registerGetLogSettingForSiteTool(server: McpServer, client: OmadaClient): void {
    server.registerTool(
        'getLogSettingForSite',
        {
            description:
                'Get site-level log notification settings (v1), including alert recipients and notification rules. Each notification rule exposes its event type code as logKey.',
            inputSchema: siteInputSchema.shape,
        },
        wrapToolHandler('getLogSettingForSite', async ({ siteId, customHeaders }) =>
            toToolResult(exposeLogKeys(await client.getLogSettingForSite(siteId, customHeaders), 'logNotifications'))
        )
    );
}
