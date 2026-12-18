import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../lib/auth-context';
import { useBranch } from '../lib/branch-context';
import { getUserPermissions, mfgIsBillerDesk } from '../lib/branch-permissions';
import { sessionFingerprint } from '../lib/session-fingerprint';
import { BillerCounterProvider } from '../hooks/use-biller-counter-gate';
import { BranchTabs } from './BranchTabs';
import { BranchStackParamList } from './types';
import { BranchPickerScreen } from '../screens/manufacturing/BranchPickerScreen';
import { BranchStockRequestScreen } from '../screens/manufacturing/BranchStockRequestScreen';
import { BranchExpensesScreen } from '../screens/manufacturing/BranchExpensesScreen';
import { BranchTeamScreen } from '../screens/manufacturing/BranchTeamScreen';
import { BranchAttendanceScreen } from '../screens/manufacturing/BranchAttendanceScreen';
import { BranchAddEmployeeScreen } from '../screens/manufacturing/BranchAddEmployeeScreen';
import { BranchManualPunchScreen } from '../screens/manufacturing/BranchManualPunchScreen';
import { BranchEmployeePayrollScreen } from '../screens/manufacturing/BranchEmployeePayrollScreen';
import { BranchCashLedgerScreen } from '../screens/manufacturing/BranchCashLedgerScreen';
import { BranchBankLedgerScreen } from '../screens/manufacturing/BranchBankLedgerScreen';
import { BranchDayBookScreen } from '../screens/manufacturing/BranchDayBookScreen';
import {
  BranchPaymentsScreen,
  BranchReceiptsScreen,
} from '../screens/manufacturing/BranchTreasuryMovementsScreen';
import { BranchCashDepositsScreen } from '../screens/manufacturing/BranchCashDepositsScreen';
import { BranchRecordVoucherScreen } from '../screens/manufacturing/BranchRecordVoucherScreen';
import { BranchReportsScreen } from '../screens/manufacturing/BranchReportsScreen';
import { OwnerFgLabelScreen } from '../screens/manufacturing/OwnerFgLabelScreen';
import { OwnerGumastaScreen } from '../screens/manufacturing/OwnerGumastaScreen';
import { BranchSalesReportScreen } from '../screens/manufacturing/BranchSalesReportScreen';
import { BranchExpenseReportScreen } from '../screens/manufacturing/BranchExpenseReportScreen';
import { OwnerExpenseReportScreen } from '../screens/manufacturing/OwnerExpenseReportScreen';
import { OwnerSalesReportScreen } from '../screens/manufacturing/OwnerSalesReportScreen';
import { OwnerStockRequestsScreen } from '../screens/manufacturing/OwnerStockRequestsScreen';
import { OwnerStockRequestDetailScreen } from '../screens/manufacturing/OwnerStockRequestDetailScreen';
import { OwnerInterCompanyPoScreen } from '../screens/manufacturing/OwnerInterCompanyPoScreen';
import { BranchItemSalesScreen } from '../screens/manufacturing/BranchItemSalesScreen';
import { BranchSalesAnalyticsScreen } from '../screens/manufacturing/BranchSalesAnalyticsScreen';
import { BranchSelfAttendanceScreen } from '../screens/manufacturing/BranchSelfAttendanceScreen';
import { BranchMyPayScreen } from '../screens/manufacturing/BranchMyPayScreen';
import { BranchMyProfileScreen } from '../screens/manufacturing/BranchMyProfileScreen';
import { BranchMyLeaveScreen } from '../screens/manufacturing/BranchMyLeaveScreen';
import { BranchLeaveApprovalsScreen } from '../screens/manufacturing/BranchLeaveApprovalsScreen';
import { BranchLowStockScreen } from '../screens/manufacturing/BranchLowStockScreen';
import { BranchStockReceiveScreen } from '../screens/manufacturing/BranchStockReceiveScreen';
import { BranchStockInboundScreen } from '../screens/manufacturing/BranchStockInboundScreen';
import { BranchNewSaleScreen } from '../screens/manufacturing/BranchNewSaleScreen';
import {
  BranchCustomerSalesReturnScreen,
  BranchSaleReturnEntryScreen,
} from '../screens/manufacturing/BranchCustomerSalesReturnScreen';
import { BranchSaleReturnsScreen } from '../screens/manufacturing/BranchSaleReturnsScreen';
import { BranchBillingGateScreen } from '../screens/manufacturing/BranchBillingGateScreen';
import { BranchCounterHandoverScreen } from '../screens/manufacturing/BranchCounterHandoverScreen';
import { BranchNewExpenseScreen } from '../screens/manufacturing/BranchNewExpenseScreen';
import { BranchVoiceSaleScreen } from '../screens/manufacturing/BranchVoiceSaleScreen';
import { PrinterSettingsScreen } from '../screens/shared/PrinterSettingsScreen';
import { LoadingState } from '../components/ui';
import { BranchBranchGateScreen } from '../screens/manufacturing/BranchBranchGateScreen';
import { isHrAdminNavUser } from '../features/hr/permissions';
import { BranchFleetScreen } from '../screens/manufacturing/BranchFleetScreen';
import { BranchFleetOdometerScreen } from '../screens/manufacturing/BranchFleetOdometerScreen';
import { BranchFleetMaintenanceScreen } from '../screens/manufacturing/BranchFleetMaintenanceScreen';
import { BranchOperationsHubScreen } from '../screens/manufacturing/BranchOperationsHubScreen';
import { BranchOpsLogScreen } from '../screens/manufacturing/BranchOpsLogScreen';
import { BranchOpsHistoryScreen } from '../screens/manufacturing/BranchOpsHistoryScreen';
import { HrInboxScreen } from '../features/hr/screens/HrInboxScreen';
import { HrPayrollRunScreen } from '../features/hr/screens/HrPayrollRunScreen';
import { HrEmployeeDetailScreen } from '../features/hr/screens/HrEmployeeDetailScreen';
import { EmployeeIdCardPreviewScreen } from '../features/hr/screens/EmployeeIdCardPreviewScreen';
import { EmployeeLetterPreviewScreen } from '../features/hr/screens/EmployeeLetterPreviewScreen';
import { EmployeeLetterSetupScreen } from '../features/hr/screens/EmployeeLetterSetupScreen';
import { HrMasterDepartmentsScreen } from '../features/hr/screens/HrMasterDepartmentsScreen';
import { HrMasterShiftsScreen } from '../features/hr/screens/HrMasterShiftsScreen';
import { HrLeaveDeskScreen } from '../features/hr/screens/HrLeaveDeskScreen';
import { HrReportsScreen } from '../features/hr/screens/HrReportsScreen';
import { HrMasterDesignationsScreen } from '../features/hr/screens/HrMasterDesignationsScreen';
import { HrMasterWorkSitesScreen } from '../features/hr/screens/HrMasterWorkSitesScreen';
import { HrMasterLeaveTypesScreen } from '../features/hr/screens/HrMasterLeaveTypesScreen';
import { HrMovementsScreen } from '../features/hr/screens/HrMovementsScreen';
import { HrExitDeskScreen } from '../features/hr/screens/HrExitDeskScreen';
import { HrSettingsScreen } from '../features/hr/screens/HrSettingsScreen';
import { HrIncentivesScreen } from '../features/hr/screens/HrIncentivesScreen';
import { HrIncentiveBranchScreen } from '../features/hr/screens/HrIncentiveBranchScreen';
import { HrLeavePoliciesScreen } from '../features/hr/screens/HrLeavePoliciesScreen';
import { MfgDeskNotificationTestScreen } from '../screens/manufacturing/MfgDeskNotificationTestScreen';

const Stack = createNativeStackNavigator<BranchStackParamList>();

export function BranchStack() {
  const { user } = useAuth();
  const { branch, branches, loading } = useBranch();
  const permissions = getUserPermissions(user);
  const isBillerDesk = mfgIsBillerDesk(permissions);
  const stackKey = `${sessionFingerprint(user)}|${branch?.id ?? ''}|${branch?.deskRole ?? ''}|${isBillerDesk ? 'b' : 'm'}`;

  if (loading) return <LoadingState message="Loading your branch…" />;

  const hrDeskWithoutOutlet = isHrAdminNavUser(user, branch?.deskRole ?? null);

  if (!branch && branches.length === 0 && !hrDeskWithoutOutlet) {
    return <BranchBranchGateScreen />;
  }

  const initial = branch || branches.length > 0 || hrDeskWithoutOutlet ? 'BranchTabs' : 'BranchPicker';

  const navigator = (
    <Stack.Navigator
      key={stackKey}
      initialRouteName={initial}
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: '#F8FAFC' },
        headerStyle: { backgroundColor: '#1E3D2B' },
        headerTintColor: '#fff',
        headerTitleStyle: { fontWeight: '700' },
      }}
    >
      <Stack.Screen name="BranchPicker" component={BranchPickerScreen} />
      <Stack.Screen name="BranchTabs" component={BranchTabs} />
      <Stack.Screen name="BranchNewSale" component={BranchNewSaleScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchBillingGate" component={BranchBillingGateScreen} options={{ headerShown: false }} />
      <Stack.Screen
        name="BranchCounterHandover"
        component={BranchCounterHandoverScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="BranchVoiceSale" component={BranchVoiceSaleScreen} options={{ headerShown: true, title: 'Voice billing' }} />
      <Stack.Screen name="BranchStockRequest" component={BranchStockRequestScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchStockInbound" component={BranchStockInboundScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchStockReceive" component={BranchStockReceiveScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchExpenses" component={BranchExpensesScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchNewExpense" component={BranchNewExpenseScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchTeam" component={BranchTeamScreen} options={{ headerShown: true, title: 'Team' }} />
      <Stack.Screen name="BranchAttendance" component={BranchAttendanceScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchAddEmployee" component={BranchAddEmployeeScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchManualPunch" component={BranchManualPunchScreen} options={{ headerShown: false }} />
      <Stack.Screen
        name="BranchEmployeeFace"
        getComponent={() => require('../screens/manufacturing/BranchEmployeeFaceScreen').BranchEmployeeFaceScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="BranchFacePunch"
        getComponent={() => require('../screens/manufacturing/BranchFacePunchScreen').BranchFacePunchScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="BranchAttendanceSettings"
        getComponent={() =>
          require('../screens/manufacturing/BranchAttendanceSettingsScreen').BranchAttendanceSettingsScreen
        }
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="BranchInvoiceSettings"
        getComponent={() =>
          require('../screens/manufacturing/BranchInvoiceSettingsScreen').BranchInvoiceSettingsScreen
        }
        options={{ headerShown: false }}
      />
      <Stack.Screen name="BranchEmployeePayroll" component={BranchEmployeePayrollScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchCashLedger" component={BranchCashLedgerScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchBankLedger" component={BranchBankLedgerScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchDayBook" component={BranchDayBookScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchReceipts" component={BranchReceiptsScreen} options={{ headerShown: true, title: 'Receipts' }} />
      <Stack.Screen name="BranchPayments" component={BranchPaymentsScreen} options={{ headerShown: true, title: 'Payments' }} />
      <Stack.Screen name="BranchCashDeposits" component={BranchCashDepositsScreen} options={{ headerShown: true, title: 'Cash deposits' }} />
      <Stack.Screen name="BranchRecordVoucher" component={BranchRecordVoucherScreen} options={{ headerShown: true, title: 'Record voucher' }} />
      <Stack.Screen name="BranchReports" component={BranchReportsScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchSalesAnalytics" component={BranchSalesAnalyticsScreen} options={{ headerShown: true, title: 'Sales analytics' }} />
      <Stack.Screen name="BranchSalesReport" component={BranchSalesReportScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchSaleReturnPick" component={BranchCustomerSalesReturnScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchSaleReturn" component={BranchSaleReturnEntryScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchSaleReturns" component={BranchSaleReturnsScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchExpenseReport" component={BranchExpenseReportScreen} options={{ headerShown: true, title: 'Expense report' }} />
      <Stack.Screen
        name="OwnerExpenseReport"
        component={OwnerExpenseReportScreen}
        options={{ headerShown: true, title: 'Expense report', headerStyle: { backgroundColor: '#1B4332' }, headerTintColor: '#fff' }}
      />
      <Stack.Screen
        name="OwnerSalesReport"
        component={OwnerSalesReportScreen}
        options={{ headerShown: true, title: 'Sales report', headerStyle: { backgroundColor: '#1B4332' }, headerTintColor: '#fff' }}
      />
      <Stack.Screen
        name="OwnerStockRequests"
        component={OwnerStockRequestsScreen}
        options={{ headerShown: true, title: 'Stock requests', headerStyle: { backgroundColor: '#1B4332' }, headerTintColor: '#fff' }}
      />
      <Stack.Screen
        name="OwnerStockRequestDetail"
        component={OwnerStockRequestDetailScreen}
        options={{ headerShown: true, title: 'Approve stock', headerStyle: { backgroundColor: '#1B4332' }, headerTintColor: '#fff' }}
      />
      <Stack.Screen
        name="OwnerInterCompanyPo"
        component={OwnerInterCompanyPoScreen}
        options={{ headerShown: true, title: 'Factory POs', headerStyle: { backgroundColor: '#1B4332' }, headerTintColor: '#fff' }}
      />
      <Stack.Screen
        name="BranchItemSales"
        component={BranchItemSalesScreen}
        options={{ headerShown: true, title: 'Item-wise sales', headerStyle: { backgroundColor: '#1B4332' }, headerTintColor: '#fff' }}
      />
      <Stack.Screen name="BranchSelfAttendance" component={BranchSelfAttendanceScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchMyLeave" component={BranchMyLeaveScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchLeaveApprovals" component={BranchLeaveApprovalsScreen} options={{ headerShown: false }} />
      <Stack.Screen
        name="BranchFieldVisits"
        getComponent={() => require('../screens/manufacturing/BranchFieldVisitsScreen').BranchFieldVisitsScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="BranchMyPay" component={BranchMyPayScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchMyProfile" component={BranchMyProfileScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchMyKyc" component={BranchMyProfileScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchFleet" component={BranchFleetScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchFleetOdometer" component={BranchFleetOdometerScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchFleetMaintenance" component={BranchFleetMaintenanceScreen} options={{ headerShown: true, title: 'Maintenance' }} />
      <Stack.Screen name="BranchOperations" component={BranchOperationsHubScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BranchOpsLog" component={BranchOpsLogScreen} options={{ headerShown: true, title: 'Record work' }} />
      <Stack.Screen name="BranchOpsHistory" component={BranchOpsHistoryScreen} options={{ headerShown: true, title: 'History' }} />
      <Stack.Screen name="BranchLowStock" component={BranchLowStockScreen} options={{ headerShown: false }} />
      <Stack.Screen name="PrinterSettings" component={PrinterSettingsScreen} options={{ headerShown: true, title: 'Thermal printer' }} />
      <Stack.Screen name="OwnerFgLabel" component={OwnerFgLabelScreen} options={{ headerShown: false }} />
      <Stack.Screen name="OwnerGumasta" component={OwnerGumastaScreen} options={{ headerShown: false }} />
      <Stack.Screen name="HrInbox" component={HrInboxScreen} options={{ headerShown: false }} />
      <Stack.Screen name="HrPayrollRun" component={HrPayrollRunScreen} options={{ headerShown: false }} />
      <Stack.Screen name="HrEmployeeDetail" component={HrEmployeeDetailScreen} options={{ headerShown: false }} />
      <Stack.Screen
        name="EmployeeIdCardPreview"
        component={EmployeeIdCardPreviewScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="EmployeeLetterSetup"
        component={EmployeeLetterSetupScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="EmployeeLetterPreview"
        component={EmployeeLetterPreviewScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="HrMasterDepartments" component={HrMasterDepartmentsScreen} options={{ headerShown: false }} />
      <Stack.Screen name="HrMasterShifts" component={HrMasterShiftsScreen} options={{ headerShown: false }} />
      <Stack.Screen name="HrLeaveDesk" component={HrLeaveDeskScreen} options={{ headerShown: false }} />
      <Stack.Screen name="HrReports" component={HrReportsScreen} options={{ headerShown: false }} />
      <Stack.Screen name="HrMasterDesignations" component={HrMasterDesignationsScreen} options={{ headerShown: false }} />
      <Stack.Screen name="HrMasterWorkSites" component={HrMasterWorkSitesScreen} options={{ headerShown: false }} />
      <Stack.Screen name="HrMasterLeaveTypes" component={HrMasterLeaveTypesScreen} options={{ headerShown: false }} />
      <Stack.Screen name="HrMovements" component={HrMovementsScreen} options={{ headerShown: false }} />
      <Stack.Screen name="HrExitDesk" component={HrExitDeskScreen} options={{ headerShown: false }} />
      <Stack.Screen name="HrSettings" component={HrSettingsScreen} options={{ headerShown: false }} />
      <Stack.Screen name="HrIncentives" component={HrIncentivesScreen} options={{ headerShown: false }} />
      <Stack.Screen name="HrIncentiveBranch" component={HrIncentiveBranchScreen} options={{ headerShown: false }} />
      <Stack.Screen name="HrLeavePolicies" component={HrLeavePoliciesScreen} options={{ headerShown: false }} />
      {__DEV__ ? (
        <Stack.Screen
          name="MfgDeskNotificationTest"
          component={MfgDeskNotificationTestScreen}
          options={{ headerShown: false }}
        />
      ) : null}
    </Stack.Navigator>
  );

  if (isBillerDesk && branch?.id) {
    return <BillerCounterProvider branchId={branch.id}>{navigator}</BillerCounterProvider>;
  }
  return navigator;
}
