import { registerGetDashboardTopMemoryUsageTool } from '../../src/tools/getDashboardTopMemoryUsage.js';
import { describeDashboardWindowTool } from '../helpers/dashboardWindowTool.js';

describeDashboardWindowTool({
    name: 'getDashboardTopMemoryUsage',
    register: registerGetDashboardTopMemoryUsageTool,
    clientMethod: 'getDashboardTopMemoryUsage',
    monitorMethod: 'getDashboardTopMemoryUsage',
    path: 'top-device-memory-usage',
});
