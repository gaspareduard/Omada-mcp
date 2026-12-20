import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { OmadaClient } from '../omadaClient/index.js';
import { siteInputSchema, toToolResult, wrapToolHandler } from '../server/common.js';
import { DASHBOARD_WINDOW_DESCRIPTION, dashboardWindowShape, toDashboardWindow } from '../utils/dashboard-window-schema.js';

const inputSchema = siteInputSchema.extend(dashboardWindowShape);

export function registerGetWanUsageStatsTool(server: McpServer, client: OmadaClient): void {
    server.registerTool(
        'getWanUsageStats',
        {
            description: `[DEPRECATED] Use getDashboardTrafficActivities instead. Same GET .../dashboard/traffic-activities endpoint. Get WAN traffic usage statistics and activity data for the site. ${DASHBOARD_WINDOW_DESCRIPTION}`,
            inputSchema: inputSchema.shape,
        },
        wrapToolHandler('getWanUsageStats', async ({ siteId, customHeaders, start, end }) =>
            toToolResult(await client.getWanUsageStats(siteId, customHeaders, toDashboardWindow({ start, end })))
        )
    );
}
