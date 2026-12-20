import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { OmadaClient } from '../omadaClient/index.js';
import { siteInputSchema, toToolResult, wrapToolHandler } from '../server/common.js';
import { DASHBOARD_WINDOW_DESCRIPTION, dashboardWindowShape, toDashboardWindow } from '../utils/dashboard-window-schema.js';

const inputSchema = siteInputSchema.extend(dashboardWindowShape);

export function registerGetDashboardTopCpuUsageTool(server: McpServer, client: OmadaClient): void {
    server.registerTool(
        'getDashboardTopCpuUsage',
        {
            description: `Get the top devices by CPU usage for a site over a time window, useful for identifying overloaded devices. ${DASHBOARD_WINDOW_DESCRIPTION}`,
            inputSchema: inputSchema.shape,
        },
        wrapToolHandler('getDashboardTopCpuUsage', async ({ siteId, customHeaders, start, end }) =>
            toToolResult(await client.getDashboardTopCpuUsage(siteId, customHeaders, toDashboardWindow({ start, end })))
        )
    );
}
