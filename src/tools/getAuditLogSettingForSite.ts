import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { OmadaClient } from '../omadaClient/index.js';
import { siteInputSchema, toToolResult, wrapToolHandler } from '../server/common.js';
import { exposeLogKeys } from '../utils/log-records.js';

export function registerGetAuditLogSettingForSiteTool(server: McpServer, client: OmadaClient): void {
    server.registerTool(
        'getAuditLogSettingForSite',
        {
            description:
                'Get site-level audit log notification settings, including audit event recipients and filter rules. Each notification rule exposes its event type code as logKey.',
            inputSchema: siteInputSchema.shape,
        },
        wrapToolHandler('getAuditLogSettingForSite', async ({ siteId, customHeaders }) =>
            toToolResult(exposeLogKeys(await client.getAuditLogSettingForSite(siteId, customHeaders), 'auditLogNotifications'))
        )
    );
}
