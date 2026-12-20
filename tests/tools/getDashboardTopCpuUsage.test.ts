import { registerGetDashboardTopCpuUsageTool } from '../../src/tools/getDashboardTopCpuUsage.js';
import { describeDashboardWindowTool } from '../helpers/dashboardWindowTool.js';

describeDashboardWindowTool({
    name: 'getDashboardTopCpuUsage',
    register: registerGetDashboardTopCpuUsageTool,
    clientMethod: 'getDashboardTopCpuUsage',
    monitorMethod: 'getDashboardTopCpuUsage',
    path: 'top-device-cpu-usage',
});
