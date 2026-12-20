import { registerGetTrafficStatsTool } from '../../src/tools/getTrafficStats.js';
import { describeDashboardWindowTool } from '../helpers/dashboardWindowTool.js';

describeDashboardWindowTool({
    name: 'getTrafficStats',
    register: registerGetTrafficStatsTool,
    clientMethod: 'getDashboardTrafficActivities',
    monitorMethod: 'getDashboardTrafficActivities',
    path: 'traffic-activities',
    deprecated: true,
});
