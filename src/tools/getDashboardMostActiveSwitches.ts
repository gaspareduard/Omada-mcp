import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { OmadaClient } from '../omadaClient/index.js';
import { siteInputSchema, toToolResult, wrapToolHandler } from '../server/common.js';
import { DASHBOARD_WINDOW_DESCRIPTION, dashboardWindowShape, toDashboardWindow } from '../utils/dashboard-window-schema.js';

const inputSchema = siteInputSchema.extend(dashboardWindowShape);

export function registerGetDashboardMostActiveSwitchesTool(server: McpServer, client: OmadaClient): void {
    server.registerTool(
        'getDashboardMostActiveSwitches',
        {
            description: `Get the most active switches in a site over a time window, sorted by traffic volume. ${DASHBOARD_WINDOW_DESCRIPTION}`,
            inputSchema: inputSchema.shape,
        },
        wrapToolHandler('getDashboardMostActiveSwitches', async ({ siteId, customHeaders, start, end }) =>
            toToolResult(await client.getDashboardMostActiveSwitches(siteId, customHeaders, toDashboardWindow({ start, end })))
        )
    );
}
