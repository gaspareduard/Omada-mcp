import { registerGetWanUsageStatsTool } from '../../src/tools/getWanUsageStats.js';
import { describeDashboardWindowTool } from '../helpers/dashboardWindowTool.js';

describeDashboardWindowTool({
    name: 'getWanUsageStats',
    register: registerGetWanUsageStatsTool,
    clientMethod: 'getWanUsageStats',
    monitorMethod: 'getDashboardTrafficActivities',
    path: 'traffic-activities',
    deprecated: true,
});
