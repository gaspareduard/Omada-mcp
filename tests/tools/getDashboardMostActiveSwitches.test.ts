import { registerGetDashboardMostActiveSwitchesTool } from '../../src/tools/getDashboardMostActiveSwitches.js';
import { describeDashboardWindowTool } from '../helpers/dashboardWindowTool.js';

describeDashboardWindowTool({
    name: 'getDashboardMostActiveSwitches',
    register: registerGetDashboardMostActiveSwitchesTool,
    clientMethod: 'getDashboardMostActiveSwitches',
    monitorMethod: 'getDashboardMostActiveSwitches',
    path: 'most-active-switches',
});
