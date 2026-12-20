import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { OmadaClient } from '../omadaClient/index.js';
import { siteInputSchema, toToolResult, wrapToolHandler } from '../server/common.js';
import { DASHBOARD_WINDOW_DESCRIPTION, dashboardWindowShape, toDashboardWindow } from '../utils/dashboard-window-schema.js';

const inputSchema = siteInputSchema.extend(dashboardWindowShape);

export function registerGetDashboardSwitchSummaryTool(server: McpServer, client: OmadaClient): void {
    server.registerTool(
        'getDashboardSwitchSummary',
        {
            description: `Get switch summary for a site dashboard over a time window: total switch count, total ports, active ports, PoE budget used vs available, and aggregate bandwidth. ${DASHBOARD_WINDOW_DESCRIPTION}`,
            inputSchema: inputSchema.shape,
        },
        wrapToolHandler('getDashboardSwitchSummary', async ({ siteId, customHeaders, start, end }) =>
            toToolResult(await client.getDashboardSwitchSummary(siteId, customHeaders, toDashboardWindow({ start, end })))
        )
    );
}
