import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

import type { OmadaClient } from '../omadaClient/index.js';
import { customHeadersSchema, toToolResult, wrapToolHandler } from '../server/common.js';
import { exposeLogKeys } from '../utils/log-records.js';

export function registerGetAuditLogSettingForGlobalTool(server: McpServer, client: OmadaClient): void {
    server.registerTool(
        'getAuditLogSettingForGlobal',
        {
            description:
                'Get global audit log notification settings for the controller. Each notification rule exposes its event type code as logKey.',
            inputSchema: z.object({ customHeaders: customHeadersSchema }).shape,
        },
        wrapToolHandler('getAuditLogSettingForGlobal', async ({ customHeaders }) =>
            toToolResult(exposeLogKeys(await client.getAuditLogSettingForGlobal(customHeaders), 'auditLogNotifications'))
        )
    );
}
