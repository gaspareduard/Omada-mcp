import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { OmadaClient } from '../omadaClient/index.js';
import { siteInputSchema, toToolResult, wrapToolHandler } from '../server/common.js';
import { DASHBOARD_WINDOW_DESCRIPTION, dashboardWindowShape, toDashboardWindow } from '../utils/dashboard-window-schema.js';

const inputSchema = siteInputSchema.extend(dashboardWindowShape);

export function registerGetDashboardWifiSummaryTool(server: McpServer, client: OmadaClient): void {
    server.registerTool(
        'getDashboardWifiSummary',
        {
            description: `Get WiFi summary for a site dashboard over a time window: total APs, connected AP count, wireless client count, channel utilization per band (2.4GHz/5GHz), and SSID count. ${DASHBOARD_WINDOW_DESCRIPTION}`,
            inputSchema: inputSchema.shape,
        },
        wrapToolHandler('getDashboardWifiSummary', async ({ siteId, customHeaders, start, end }) =>
            toToolResult(await client.getDashboardWifiSummary(siteId, customHeaders, toDashboardWindow({ start, end })))
        )
    );
}
