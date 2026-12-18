import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { CafeTabs } from './CafeTabs';
import { CafeMoreScreen } from '../screens/cafe/CafeMoreScreen';
import { CafeStackParamList } from './types';
import { CafeCounterGateProvider } from '../lib/cafe-counter-gate-context';
import { CafeTabsGate } from './CafeTabsGate';
import {
  GuardedCafeAccount,
  GuardedCafeBankDeposits,
  GuardedCafeBankAccounts,
  GuardedCafeBillDetail,
  GuardedCafeBills,
  GuardedCafeBusinessSettings,
  GuardedCafeOperationsSettings,
  GuardedCafeCashHandover,
  GuardedCafeCustomerDetail,
  GuardedCafeCustomers,
  GuardedCafeExpenses,
  GuardedCafeExpenseDetail,
  GuardedCafeFinanceApprovals,
  GuardedCafeFinanceHub,
  GuardedCafeGlobalSearch,
  GuardedCafeHandoverDetail,
  GuardedCafeHandoverList,
  GuardedCafeInventoryAdmin,
  GuardedCafeInventoryMaterials,
  GuardedCafeInventoryMaterialDetail,
  GuardedCafeInventoryMaterialForm,
  GuardedCafeInventoryMovements,
  GuardedCafeKitchen,
  GuardedCafeMenuAdmin,
  GuardedCafeMenuCategoryForm,
  GuardedCafeMenuItemForm,
  GuardedCafeMorning,
  GuardedCafePassCheckout,
  GuardedCafePassDetail,
  GuardedCafePassesList,
  GuardedCafePassSale,
  GuardedCafePassCreated,
  GuardedCafePassSearch,
  GuardedCafePassQr,
  GuardedCafePassVerify,
  GuardedCafePassPlans,
  GuardedCafePassPlanForm,
  GuardedCafePayroll,
  GuardedCafePayrollRunDetail,
  GuardedCafePriorShiftSettlement,
  GuardedCafeSelfAttendance,
  GuardedCafePurchaseOrderDetail,
  GuardedCafePurchaseOrderForm,
  GuardedCafePurchaseOrders,
  GuardedCafePurchasesHub,
  GuardedCafeRaw,
  GuardedCafeReportsHub,
  GuardedCafeStaff,
  GuardedCafeStaffAttendance,
  GuardedCafeStaffEmployeeForm,
  GuardedCafeStaffEmployees,
  GuardedCafeSupplierForm,
  GuardedCafeSuppliers,
  GuardedCafeTeam,
  GuardedCafeTokenQueue,
  GuardedCafeVoiceBilling,
  GuardedPrinterSettings,
} from './cafe-guarded-screens';

const Stack = createNativeStackNavigator<CafeStackParamList>();

export function CafeStack() {
  return (
    <CafeCounterGateProvider>
    <Stack.Navigator
      screenOptions={{
        contentStyle: { backgroundColor: '#ffffff' },
        headerStyle: { backgroundColor: '#ffffff' },
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen name="CafeTabs" component={CafeTabsGate} options={{ headerShown: false }} />
      <Stack.Screen
        name="CafePriorShiftSettlement"
        component={GuardedCafePriorShiftSettlement}
        options={{ headerShown: false, gestureEnabled: false }}
      />
      <Stack.Screen name="CafeMore" component={CafeMoreScreen} options={{ headerShown: false }} />
      <Stack.Screen name="CafeGlobalSearch" component={GuardedCafeGlobalSearch} options={{ headerShown: false }} />
      <Stack.Screen name="CafePassCheckout" component={GuardedCafePassCheckout} options={{ title: 'Monthly pass' }} />
      <Stack.Screen name="CafePassSale" component={GuardedCafePassSale} options={{ headerShown: false }} />
      <Stack.Screen name="CafePassCreated" component={GuardedCafePassCreated} options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="CafePassSearch" component={GuardedCafePassSearch} options={{ headerShown: false }} />
      <Stack.Screen name="CafePassQr" component={GuardedCafePassQr} options={{ headerShown: false }} />
      <Stack.Screen name="CafePassVerify" component={GuardedCafePassVerify} options={{ headerShown: false }} />
      <Stack.Screen name="CafePassPlans" component={GuardedCafePassPlans} options={{ headerShown: false }} />
      <Stack.Screen name="CafePassPlanForm" component={GuardedCafePassPlanForm} options={{ headerShown: false }} />
      <Stack.Screen name="CafeMorning" component={GuardedCafeMorning} options={{ title: 'Today & profit' }} />
      <Stack.Screen name="CafeStaff" component={GuardedCafeStaff} options={{ title: 'Staff & HR' }} />
      <Stack.Screen name="CafeStaffEmployees" component={GuardedCafeStaffEmployees} options={{ title: 'Employees' }} />
      <Stack.Screen name="CafeStaffEmployeeForm" component={GuardedCafeStaffEmployeeForm} options={{ title: 'Employee' }} />
      <Stack.Screen
        name="CafeStaffAttendance"
        component={GuardedCafeStaffAttendance}
        options={{ title: 'Attendance', headerLargeTitle: false }}
      />
      <Stack.Screen name="CafeSelfAttendance" component={GuardedCafeSelfAttendance} options={{ title: 'My attendance' }} />
      <Stack.Screen name="CafePayroll" component={GuardedCafePayroll} options={{ title: 'Payroll' }} />
      <Stack.Screen name="CafePayrollRunDetail" component={GuardedCafePayrollRunDetail} options={{ title: 'Payroll run' }} />
      <Stack.Screen name="CafeKitchen" component={GuardedCafeKitchen} options={{ title: 'Kitchen' }} />
      <Stack.Screen name="CafeRaw" component={GuardedCafeRaw} options={{ title: 'Raw stock' }} />
      <Stack.Screen name="CafeAccount" component={GuardedCafeAccount} options={{ title: 'Account' }} />
      <Stack.Screen name="PrinterSettings" component={GuardedPrinterSettings} options={{ title: 'Thermal printer' }} />
      <Stack.Screen name="CafeTeam" component={GuardedCafeTeam} options={{ title: 'Team & roles' }} />
      <Stack.Screen name="CafeBusinessSettings" component={GuardedCafeBusinessSettings} options={{ title: 'Brand & GST' }} />
      <Stack.Screen name="CafeOperationsSettings" component={GuardedCafeOperationsSettings} options={{ title: 'Cafe setup' }} />
      <Stack.Screen name="CafeMenuAdmin" component={GuardedCafeMenuAdmin} options={{ headerShown: false }} />
      <Stack.Screen name="CafeMenuItemForm" component={GuardedCafeMenuItemForm} options={{ headerShown: false }} />
      <Stack.Screen name="CafeMenuCategoryForm" component={GuardedCafeMenuCategoryForm} options={{ headerShown: false }} />
      <Stack.Screen name="CafeInventoryAdmin" component={GuardedCafeInventoryAdmin} options={{ headerShown: false }} />
      <Stack.Screen name="CafeInventoryMaterials" component={GuardedCafeInventoryMaterials} options={{ headerShown: false }} />
      <Stack.Screen name="CafeInventoryMaterialDetail" component={GuardedCafeInventoryMaterialDetail} options={{ headerShown: false }} />
      <Stack.Screen name="CafeInventoryMaterialForm" component={GuardedCafeInventoryMaterialForm} options={{ headerShown: false }} />
      <Stack.Screen name="CafeInventoryMovements" component={GuardedCafeInventoryMovements} options={{ headerShown: false }} />
      <Stack.Screen name="CafePassesList" component={GuardedCafePassesList} options={{ headerShown: false }} />
      <Stack.Screen name="CafeCustomers" component={GuardedCafeCustomers} options={{ headerShown: false }} />
      <Stack.Screen name="CafeBills" component={GuardedCafeBills} options={{ title: 'Bills' }} />
      <Stack.Screen name="CafeCustomerDetail" component={GuardedCafeCustomerDetail} options={{ title: 'Customer' }} />
      <Stack.Screen name="CafePassDetail" component={GuardedCafePassDetail} options={{ headerShown: false }} />
      <Stack.Screen name="CafeBillDetail" component={GuardedCafeBillDetail} options={{ title: 'Bill' }} />
      <Stack.Screen name="CafePurchasesHub" component={GuardedCafePurchasesHub} options={{ title: 'Purchases' }} />
      <Stack.Screen name="CafePurchaseOrders" component={GuardedCafePurchaseOrders} options={{ title: 'Purchase orders' }} />
      <Stack.Screen name="CafePurchaseOrderDetail" component={GuardedCafePurchaseOrderDetail} options={{ title: 'Purchase order' }} />
      <Stack.Screen name="CafePurchaseOrderForm" component={GuardedCafePurchaseOrderForm} options={{ title: 'New PO' }} />
      <Stack.Screen name="CafeSuppliers" component={GuardedCafeSuppliers} options={{ title: 'Suppliers' }} />
      <Stack.Screen name="CafeSupplierForm" component={GuardedCafeSupplierForm} options={{ title: 'Supplier' }} />
      <Stack.Screen name="CafeReportsHub" component={GuardedCafeReportsHub} options={{ title: 'Reports' }} />
      <Stack.Screen name="CafeFinanceHub" component={GuardedCafeFinanceHub} options={{ headerShown: false }} />
      <Stack.Screen name="CafeCashHandover" component={GuardedCafeCashHandover} options={{ title: 'Counter shift' }} />
      <Stack.Screen name="CafeBankDeposits" component={GuardedCafeBankDeposits} options={{ headerShown: false }} />
      <Stack.Screen name="CafeBankAccounts" component={GuardedCafeBankAccounts} options={{ headerShown: false }} />
      <Stack.Screen name="CafeExpenses" component={GuardedCafeExpenses} options={{ headerShown: false }} />
      <Stack.Screen name="CafeExpenseDetail" component={GuardedCafeExpenseDetail} options={{ headerShown: false }} />
      <Stack.Screen name="CafeFinanceApprovals" component={GuardedCafeFinanceApprovals} options={{ headerShown: false }} />
      <Stack.Screen name="CafeHandoverList" component={GuardedCafeHandoverList} options={{ headerShown: false }} />
      <Stack.Screen name="CafeHandoverDetail" component={GuardedCafeHandoverDetail} options={{ headerShown: false }} />
      <Stack.Screen name="CafeTokenQueue" component={GuardedCafeTokenQueue} options={{ title: 'Order manager' }} />
      <Stack.Screen
        name="CafeVoiceBilling"
        component={GuardedCafeVoiceBilling}
        options={{ headerShown: false }}
      />
    </Stack.Navigator>
    </CafeCounterGateProvider>
  );
}
