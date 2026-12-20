import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { OmadaClient } from '../omadaClient/index.js';
import { siteInputSchema, toToolResult, wrapToolHandler } from '../server/common.js';
import { DASHBOARD_WINDOW_DESCRIPTION, dashboardWindowShape, toDashboardWindow } from '../utils/dashboard-window-schema.js';

const inputSchema = siteInputSchema.extend(dashboardWindowShape);

export function registerGetDashboardTrafficActivitiesTool(server: McpServer, client: OmadaClient): void {
    server.registerTool(
        'getDashboardTrafficActivities',
        {
            description: `Get traffic activity time-series data for a site over a time window, showing upload and download trends over time. ${DASHBOARD_WINDOW_DESCRIPTION}`,
            inputSchema: inputSchema.shape,
        },
        wrapToolHandler('getDashboardTrafficActivities', async ({ siteId, customHeaders, start, end }) =>
            toToolResult(await client.getDashboardTrafficActivities(siteId, customHeaders, toDashboardWindow({ start, end })))
        )
    );
}
