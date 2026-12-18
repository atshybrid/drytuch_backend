import type { NavigatorScreenParams } from '@react-navigation/native';

export type RootStackParamList = {
  Splash: undefined;
  Login: undefined;
  Main: undefined;
};

export type ErpTabParamList = {
  ErpHome: undefined;
  ErpCatalog: undefined;
  ErpPartners: undefined;
  ErpProfile: undefined;
};

export type CafeTabParamList = {
  CafeHome: undefined;
  CafeSales: undefined;
  CafeKitchen: undefined;
  CafeRaw: undefined;
  CafeFinance: undefined;
  CafeInventory: undefined;
  CafeMenu: undefined;
  CafeReports: undefined;
  CafeShift: undefined;
  CafePasses: undefined;
  CafeMore: undefined;
};

export type CafeStackParamList = {
  CafeTabs: NavigatorScreenParams<CafeTabParamList> | undefined;
  CafeMore: undefined;
  CafePassCheckout: {
    cart: Array<{ menuItemId: string; name: string; price: number; quantity: number }>;
    settings: Record<string, unknown>;
  };
  CafePassSale: { presetMobile?: string; presetName?: string } | undefined;
  CafePassCreated: { passId: string; customerName: string; planName: string; price: number };
  CafePassSearch: undefined;
  CafePassQr: { passId: string };
  CafePassVerify: undefined;
  CafePassPlans: undefined;
  CafePassPlanForm: { planId?: string } | undefined;
  CafeMorning: undefined;
  CafeStaff: undefined;
  CafeKitchen: undefined;
  CafeRaw: undefined;
  CafeAccount: undefined;
  PrinterSettings: undefined;
  CafeTeam: undefined;
  CafeBusinessSettings: undefined;
  CafeOperationsSettings: undefined;
  CafeMenuAdmin: undefined;
  CafeMenuItemForm: { itemId?: string; categoryId?: string };
  CafeMenuCategoryForm: { categoryId?: string };
  CafeInventoryAdmin: undefined;
  CafeInventoryMaterials: { filter?: 'all' | 'low' | 'out' };
  CafeInventoryMaterialDetail: { materialId: string; openMovement?: 'PURCHASE' | 'CONSUMPTION' | 'WASTAGE' | 'ADJUSTMENT' };
  CafeInventoryMaterialForm: { materialId?: string };
  CafeInventoryMovements: { materialId?: string; materialName?: string };
  CafePassesList: undefined;
  CafeCustomers: undefined;
  CafeBills: undefined;
  CafeReportsHub: undefined;
  CafeStaffEmployees: undefined;
  CafeStaffEmployeeForm: { staffId?: string };
  CafeStaffAttendance: undefined;
  CafeSelfAttendance: undefined;
  CafePayroll: undefined;
  CafePayrollRunDetail: { runId: string };
  CafeCustomerDetail: { customerId: string };
  CafePassDetail: { passId: string };
  CafeBillDetail: { billId: string };
  CafePurchasesHub: undefined;
  CafePurchaseOrders: undefined;
  CafePurchaseOrderDetail: { orderId: string };
  CafePurchaseOrderForm: { orderId?: string };
  CafeSuppliers: undefined;
  CafeSupplierForm: { supplierId?: string };
  CafeFinanceHub: undefined;
  CafePriorShiftSettlement: undefined;
  CafeCashHandover:
    | {
        focus?: 'open' | 'close';
        settlementLock?: boolean;
        shiftBusinessDate?: string;
        /** Biller / slim shift UI — no treasury ledger blocks */
        simple?: boolean;
      }
    | undefined;
  CafeBankDeposits: undefined;
  CafeBankAccounts: undefined;
  CafeExpenses: { openAdd?: boolean } | undefined;
  CafeFinanceApprovals: undefined;
  CafeHandoverList: undefined;
  CafeHandoverDetail: { handoverId: string };
  CafeExpenseDetail: { expenseId: string };
  CafeGlobalSearch: undefined;
  CafeTokenQueue: undefined;
  CafeVoiceBilling: undefined;
};

export type SalonTabParamList = {
  SalonHome: undefined;
  SalonCalendar: undefined;
  SalonClients: undefined;
  SalonBilling: undefined;
  SalonProfile: undefined;
};

export type StoreTabParamList = {
  StoreHome: undefined;
  StoreProducts: undefined;
  StoreOrders: undefined;
  StoreProfile: undefined;
};

export type WorkspaceTabParamList = {
  WorkspaceHome: undefined;
  WorkspaceUnits: undefined;
  WorkspaceLeases: undefined;
  WorkspaceBilling: undefined;
  WorkspaceProfile: undefined;
};

export type PlatformTabParamList = {
  PlatformTenants: undefined;
  PlatformProfile: undefined;
};

export type BranchTabParamList = {
  BranchHome: { promptOpenCounter?: boolean } | undefined;
  BranchSale: undefined;
  BranchAttendance: undefined;
  BranchStock: { hubTab?: 'inventory' | 'request' | 'received' | 'return' | 'damages' } | undefined;
  BranchFinance: undefined;
  BranchMore: undefined;
};

export type FieldTabParamList = {
  FieldHome: undefined;
  FieldVisits: undefined;
  FieldSale: { saleKind?: 'B2B' | 'B2C' } | undefined;
  FieldCollect: { partnerId?: string } | undefined;
  FieldMore: undefined;
};

export type DepotStockHubParam = 'inventory' | 'outlets' | 'factory';

export type DepotTabParamList = {
  DepotHome: undefined;
  DepotStock: { hubTab?: DepotStockHubParam; openPoSheet?: boolean } | undefined;
  DepotPurchase: { filter?: 'inward' | 'all' } | undefined;
  DepotBranches:
    | { segment?: 'requests' | 'transfers'; receiveMode?: boolean; icPoNo?: string }
    | undefined;
  DepotMonitor: undefined;
};

export type DepotStackParamList = {
  DepotTabs: NavigatorScreenParams<DepotTabParamList> | undefined;
  DepotMore: undefined;
  DepotTransfers: undefined;
  DepotExpenses: undefined;
  DepotNewExpense: undefined;
  DepotOpsMonitor: undefined;
  DepotOutletStock: { branchId: string; branchName: string; branchCode: string };
  DepotChildGate: undefined;
};

export type AuditorTabParamList = {
  AuditorHome: undefined;
  AuditorBranches: undefined;
  AuditorMyAudits: undefined;
  AuditorTravel: undefined;
  AuditorProfile: undefined;
};

export type AuditorStackParamList = {
  AuditorTabs: undefined;
  AuditorAttendance: undefined;
  AuditorMyLeave: undefined;
  AuditorAuditDetail: { branchId: string; auditId: string; branchName: string };
  BranchEmployeeFace: {
    employeeId: string;
    employeeName: string;
    employeeCode: string;
    selfEnroll?: boolean;
    /** Open camera immediately when no active enrollment (e.g. from visit gate). */
    autoStart?: boolean;
  };
  BranchFacePunch: {
    employeeId: string;
    employeeName: string;
    employeeCode: string;
    punchType: 'CHECK_IN' | 'CHECK_OUT';
  };
};

export type FieldStackParamList = {
  FieldTabs: undefined;
  FieldVisits: undefined;
  FieldNewSale: undefined;
  FieldCashHandover: undefined;
  FieldOdometer: undefined;
  FieldFleetOdometer: {
    vehicleId: string;
    retailBranchId: string;
    registrationNo: string;
    readingType?: 'DAY_START' | 'DAY_END';
    logDate?: string;
    lastKnownKm?: number;
  };
  BranchEmployeeFace: {
    employeeId: string;
    employeeName: string;
    employeeCode: string;
    selfEnroll?: boolean;
    autoStart?: boolean;
  };
  BranchFacePunch: {
    employeeId: string;
    employeeName: string;
    employeeCode: string;
    punchType: 'CHECK_IN' | 'CHECK_OUT' | 'VISIT';
    workSiteId?: string;
    workSiteName?: string;
    workSiteLat?: number;
    workSiteLng?: number;
    workSiteRadiusM?: number;
  };
  FieldSelfAttendance: undefined;
  FieldMyLeave: undefined;
  FieldVanStock: undefined;
  FieldPrinterSettings: undefined;
};

export type BranchStackParamList = {
  BranchPicker: undefined;
  BranchTabs: NavigatorScreenParams<BranchTabParamList> | undefined;
  BranchStockRequest: { seedCart?: Array<{ variantId: string; qty: number }> } | undefined;
  BranchExpenses: { openAdd?: boolean; tab?: 'all' | 'pending' | 'approved' | 'rejected' } | undefined;
  BranchTeam: undefined;
  BranchAttendance: undefined;
  BranchAddEmployee: undefined;
  BranchManualPunch: { employeeId?: string; employeeName?: string; employeeCode?: string } | undefined;
  BranchEmployeeFace: {
    employeeId: string;
    employeeName: string;
    employeeCode: string;
    /** Biller / employee self-capture — goes to manager approval before punch. */
    selfEnroll?: boolean;
    autoStart?: boolean;
  };
  BranchFacePunch: {
    employeeId: string;
    employeeName: string;
    employeeCode: string;
    punchType: 'CHECK_IN' | 'CHECK_OUT' | 'VISIT';
    /** After a successful punch, parent screens may open counter or handover. */
    afterSuccess?: 'open_counter' | 'handover';
    workSiteId?: string;
    workSiteName?: string;
    workSiteLat?: number;
    workSiteLng?: number;
    workSiteRadiusM?: number;
  };
  BranchFieldVisits: undefined;
  BranchAttendanceSettings: undefined;
  BranchInvoiceSettings: undefined;
  BranchEmployeePayroll: undefined;
  BranchCashLedger: undefined;
  BranchBankLedger: undefined;
  BranchDayBook: undefined;
  BranchReceipts: undefined;
  BranchPayments: undefined;
  BranchCashDeposits: undefined;
  BranchRecordVoucher: undefined;
  BranchReports: undefined;
  BranchSalesReport:
    | {
        billerKey?: string;
        period?: 'today' | 'week' | 'month';
        openBillId?: string;
        /** Quick entry from POS: filter to signed-in user or show all billers */
        view?: 'mine' | 'all';
        /** From manager dashboard: tap bill → start return (not invoice preview only) */
        pickReturn?: boolean;
      }
    | undefined;
  BranchSaleReturnPick: { initialBillId?: string } | undefined;
  BranchSaleReturn: { billId: string };
  BranchSaleReturns: undefined;
  BranchExpenseReport: undefined;
  BranchItemSales: undefined;
  BranchSalesAnalytics: undefined;
  BranchLowStock: undefined;
  BranchStockInbound: { tab?: 'pending' | 'transit' | 'completed' | 'all' } | undefined;
  BranchStockReceive: { requestId: string };
  BranchNewSale: undefined;
  BranchBillingGate: undefined;
  BranchCounterHandover: undefined;
  BranchNewExpense: undefined;
  BranchVoiceSale: undefined;
  BranchSelfAttendance: undefined;
  BranchMyLeave: undefined;
  BranchLeaveApprovals: undefined;
  BranchMyPay: undefined;
  BranchMyProfile: undefined;
  BranchMyKyc: undefined;
  BranchFleet: { odometerSaved?: { registrationNo: string; km: number } } | undefined;
  BranchFleetOdometer: {
    vehicleId: string;
    registrationNo: string;
    vehiclePhotoUrl?: string | null;
    readingType: 'DAY_START' | 'DAY_END' | 'TRIP_START' | 'TRIP_END';
    logDate?: string;
    lastKnownKm?: number;
  };
  BranchFleetMaintenance: { vehicleId: string; registrationNo: string };
  BranchOperations: undefined;
  BranchOpsLog: {
    catalogItemId: string;
    name: string;
    kind: 'MAINTENANCE' | 'HYGIENE';
    requiresAmount: boolean;
    requiresPhoto: boolean;
  };
  BranchOpsHistory: { catalogItemId: string; name: string };
  PrinterSettings: undefined;
  OwnerFgLabel: undefined;
  OwnerGumasta: undefined;
  OwnerExpenseReport: undefined;
  OwnerSalesReport: undefined;
  OwnerStockRequests: undefined;
  OwnerStockRequestDetail: { requestId: string };
  OwnerInterCompanyPo: undefined;
  HrInbox: undefined;
  HrPayrollRun: { runId: string };
  HrEmployeeDetail: { employeeId: string; openSheet?: 'profile' | 'pay' };
  EmployeeIdCardPreview: {
    employeeId: string;
    employeeName?: string;
    retailBranchId?: string;
  };
  EmployeeLetterSetup: {
    employeeId: string;
    letterType: 'offer' | 'appointment';
    employeeName?: string;
    retailBranchId?: string;
  };
  EmployeeLetterPreview: {
    employeeId: string;
    letterType: 'offer' | 'appointment';
    employeeName?: string;
    retailBranchId?: string;
  };
  HrMasterDepartments: undefined;
  HrMasterShifts: undefined;
  HrMasterDesignations: undefined;
  HrMasterWorkSites: undefined;
  HrMasterLeaveTypes: undefined;
  HrReports: undefined;
  HrLeaveDesk: undefined;
  HrMovements: undefined;
  HrExitDesk: undefined;
  HrSettings: undefined;
  HrIncentives: undefined;
  HrIncentiveBranch: { branchId: string; branchName?: string; outletKind?: string; outletCode?: string };
  HrLeavePolicies: undefined;
  MfgDeskNotificationTest: undefined;
};
