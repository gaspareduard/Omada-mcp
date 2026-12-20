import { registerGetDashboardWifiSummaryTool } from '../../src/tools/getDashboardWifiSummary.js';
import { describeDashboardWindowTool } from '../helpers/dashboardWindowTool.js';

describeDashboardWindowTool({
    name: 'getDashboardWifiSummary',
    register: registerGetDashboardWifiSummaryTool,
    clientMethod: 'getDashboardWifiSummary',
    monitorMethod: 'getDashboardWifiSummary',
    path: 'wifi-summary',
});
