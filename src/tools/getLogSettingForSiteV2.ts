import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { OmadaClient } from '../omadaClient/index.js';
import { siteInputSchema, toToolResult, wrapToolHandler } from '../server/common.js';
import { exposeLogKeys } from '../utils/log-records.js';

export function registerGetLogSettingForSiteV2Tool(server: McpServer, client: OmadaClient): void {
    server.registerTool(
        'getLogSettingForSiteV2',
        {
            description:
                'Get site-level log notification settings (v2), with extended notification configuration options. Each notification rule exposes its event type code as logKey.',
            inputSchema: siteInputSchema.shape,
        },
        wrapToolHandler('getLogSettingForSiteV2', async ({ siteId, customHeaders }) =>
            toToolResult(
                exposeLogKeys(exposeLogKeys(await client.getLogSettingForSiteV2(siteId, customHeaders), 'alertNotifications'), 'eventNotifications')
            )
        )
    );
}
