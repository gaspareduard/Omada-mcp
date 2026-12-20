import { registerGetDashboardTrafficActivitiesTool } from '../../src/tools/getDashboardTrafficActivities.js';
import { describeDashboardWindowTool } from '../helpers/dashboardWindowTool.js';

describeDashboardWindowTool({
    name: 'getDashboardTrafficActivities',
    register: registerGetDashboardTrafficActivitiesTool,
    clientMethod: 'getDashboardTrafficActivities',
    monitorMethod: 'getDashboardTrafficActivities',
    path: 'traffic-activities',
});
