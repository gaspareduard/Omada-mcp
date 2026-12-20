import { registerGetDashboardSwitchSummaryTool } from '../../src/tools/getDashboardSwitchSummary.js';
import { describeDashboardWindowTool } from '../helpers/dashboardWindowTool.js';

describeDashboardWindowTool({
    name: 'getDashboardSwitchSummary',
    register: registerGetDashboardSwitchSummaryTool,
    clientMethod: 'getDashboardSwitchSummary',
    monitorMethod: 'getDashboardSwitchSummary',
    path: 'switch-summary',
});
