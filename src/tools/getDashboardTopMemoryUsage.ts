import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { OmadaClient } from '../omadaClient/index.js';
import { siteInputSchema, toToolResult, wrapToolHandler } from '../server/common.js';
import { DASHBOARD_WINDOW_DESCRIPTION, dashboardWindowShape, toDashboardWindow } from '../utils/dashboard-window-schema.js';

const inputSchema = siteInputSchema.extend(dashboardWindowShape);

export function registerGetDashboardTopMemoryUsageTool(server: McpServer, client: OmadaClient): void {
    server.registerTool(
        'getDashboardTopMemoryUsage',
        {
            description: `Get the top devices by memory usage for a site over a time window, useful for identifying memory-constrained devices. ${DASHBOARD_WINDOW_DESCRIPTION}`,
            inputSchema: inputSchema.shape,
        },
        wrapToolHandler('getDashboardTopMemoryUsage', async ({ siteId, customHeaders, start, end }) =>
            toToolResult(await client.getDashboardTopMemoryUsage(siteId, customHeaders, toDashboardWindow({ start, end })))
        )
    );
}
