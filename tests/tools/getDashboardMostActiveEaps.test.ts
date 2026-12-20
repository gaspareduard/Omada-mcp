import { registerGetDashboardMostActiveEapsTool } from '../../src/tools/getDashboardMostActiveEaps.js';
import { describeDashboardWindowTool } from '../helpers/dashboardWindowTool.js';

describeDashboardWindowTool({
    name: 'getDashboardMostActiveEaps',
    register: registerGetDashboardMostActiveEapsTool,
    clientMethod: 'getDashboardMostActiveEaps',
    monitorMethod: 'getDashboardMostActiveEaps',
    path: 'most-active-eaps',
});
