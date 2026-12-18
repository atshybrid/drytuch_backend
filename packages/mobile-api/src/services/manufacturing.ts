import { ApiClient } from '../client';

/** Manufacturing / Honey branch desk APIs */
export class ManufacturingApi {
  constructor(private readonly client: ApiClient) {}

  login(mobile: string, mpin: string, scope?: { tenantId?: string }) {
    const tenantId = scope?.tenantId?.trim();
    return this.client.request<{
      token?: string;
      accessToken?: string;
      refreshToken?: string;
      user?: Record<string, unknown>;
    }>('/manufacturing/auth/login', {
      method: 'POST',
      body: { mobile, mpin, ...(tenantId ? { tenantId } : {}) },
      auth: false,
    });
  }

  settings() {
    return this.client.request<{ settings?: Record<string, unknown> }>('/manufacturing/settings');
  }

  myRetailBranches() {
    return this.client.request<{ branches?: Array<Record<string, unknown>> }>(
      '/manufacturing/my-retail-branches',
    );
  }

  getRetailBranch(branchId: string) {
    return this.client.request<{ branch?: Record<string, unknown> }>(
      `/manufacturing/retail-branches/${branchId}`,
    );
  }

  updateRetailBranchProfile(branchId: string, body: Record<string, unknown>) {
    return this.client.request<{ branch?: Record<string, unknown> }>(
      `/manufacturing/retail-branches/${branchId}/profile`,
      { method: 'PUT', body },
    );
  }

  hrmMyEmployee() {
    return this.client.request<{ employee?: Record<string, unknown> }>('/manufacturing/hrm/employees/me');
  }

  hrmAddMyEmployeeDocument(body: {
    docType: string;
    title: string;
    fileUrl: string;
    fileName?: string;
    expiresAt?: string;
  }) {
    return this.client.request<{ document?: Record<string, unknown> }>(
      '/manufacturing/hrm/employees/me/documents',
      { method: 'POST', body },
    );
  }

  hrmDeleteMyEmployeeDocument(docId: string) {
    return this.client.request<{ ok?: boolean }>(
      `/manufacturing/hrm/employees/me/documents/${encodeURIComponent(docId)}`,
      { method: 'DELETE' },
    );
  }

  hrmMyCompensation(from: string, to: string, retailBranchId?: string) {
    const q = new URLSearchParams({ from, to });
    if (retailBranchId) q.set('retailBranchId', retailBranchId);
    return this.client.request<{
      summary?: Record<string, number>;
      payroll?: Record<string, unknown>;
      incentive?: Record<string, unknown> | null;
    }>(`/manufacturing/hrm/my-compensation?${q}`);
  }

  hrmMyPayslips() {
    return this.client.request<{ payslips?: Array<Record<string, unknown>> }>(
      '/manufacturing/hrm/my-payslips',
    );
  }

  hrmMyPayslip(lineId: string) {
    return this.client.request<{ run?: Record<string, unknown>; line?: Record<string, unknown> }>(
      `/manufacturing/hrm/my-payslips/${lineId}`,
    );
  }

  branchPayrollSummary(branchId: string, from: string, to: string) {
    const q = new URLSearchParams({ from, to });
    return this.client.request<{
      from?: string;
      to?: string;
      totalGross?: number;
      totalDeductions?: number;
      totalNet?: number;
      lines?: Array<Record<string, unknown>>;
    }>(`/manufacturing/retail-branches/${branchId}/payroll-summary?${q}`);
  }

  branchStock(branchId: string) {
    return this.client.request<{
      items?: Array<Record<string, unknown>>;
      summary?: Record<string, number>;
      lowStockThreshold?: number;
    }>(`/manufacturing/retail-branches/${branchId}/stock`);
  }

  branchDeskDashboard(branchId: string) {
    return this.client.request<{
      branch?: { id: string; code: string; name: string };
      asOfDate?: string;
      displayDate?: string;
      glance?: {
        todaySales?: number;
        todaySalesTrend?: number | null;
        billCount?: number;
        billCountTrend?: number | null;
        cashCollected?: number;
        cashCollectedTrend?: number | null;
        stockAlerts?: number;
      };
      payments?: { cash: number; upi: number; card: number; others: number };
      salesChart?: Array<{ date: string; label: string; total: number }>;
      lowStockPreview?: string[];
      attention?: Array<{
        id: string;
        title: string;
        message: string;
        tone: 'danger' | 'warning' | 'info';
        screen: string;
      }>;
      activity?: Array<{
        id: string;
        type: 'sale' | 'stock' | 'expense';
        title: string;
        subtitle: string;
        amount?: number;
        meta?: string;
        at: string;
      }>;
      attendance?: {
        staff: number;
        present: number;
        absent: number;
        late: number;
      } | null;
      summary?: {
        outstanding?: number;
        pendingReceipts?: number;
        pendingStockRequests?: number;
        pendingExpenseCount?: number;
        pendingExpenseTotal?: number;
      };
    }>(`/manufacturing/retail-branches/${branchId}/desk-dashboard`);
  }

  branchCounterToday(branchId: string) {
    return this.client.request<Record<string, unknown>>(
      `/manufacturing/retail-branches/${branchId}/counter/today`,
    );
  }

  branchCounterPendingSettlements(branchId: string) {
    return this.client.request<{
      settlements?: Array<{
        id: string;
        businessDate: string;
        operatorName: string;
        expectedCash?: number | null;
        actualCash?: number | null;
      }>;
      pendingCount?: number;
    }>(`/manufacturing/retail-branches/${branchId}/counter/pending-settlements`);
  }

  branchCounterSessions(branchId: string, scope: 'pending' | 'today' | 'all' = 'pending') {
    return this.client.request<{
      scope?: string;
      summary?: { pendingCount?: number; todayCount?: number };
      counters?: Array<Record<string, unknown>>;
    }>(`/manufacturing/retail-branches/${branchId}/counter/sessions?scope=${scope}`);
  }

  branchCounterOpen(branchId: string, body: { openingCash: number; businessDate?: string; notes?: string }) {
    return this.client.request<Record<string, unknown>>(
      `/manufacturing/retail-branches/${branchId}/counter/open`,
      { method: 'POST', body },
    );
  }

  branchCounterClose(
    branchId: string,
    body: {
      actualCash: number;
      businessDate?: string;
      notes?: string;
      handoverManagerEmployeeId?: string;
    },
  ) {
    return this.client.request<Record<string, unknown>>(
      `/manufacturing/retail-branches/${branchId}/counter/close`,
      { method: 'POST', body },
    );
  }

  branchCounterApproveSettlement(
    branchId: string,
    settlementId: string,
    body: { approved: boolean; remarks?: string },
  ) {
    return this.client.request<Record<string, unknown>>(
      `/manufacturing/retail-branches/${branchId}/counter/settlements/${settlementId}/approve`,
      { method: 'POST', body },
    );
  }

  listBranchStockRequests(branchId: string) {
    return this.client.request<{ requests?: Array<Record<string, unknown>> }>(
      `/manufacturing/retail-branches/stock-requests?branchId=${encodeURIComponent(branchId)}`,
    );
  }

  listRetailBranchStockRequests(params?: { branchId?: string; status?: string }) {
    const q = new URLSearchParams();
    if (params?.branchId) q.set('branchId', params.branchId);
    if (params?.status) q.set('status', params.status);
    const suffix = q.toString() ? `?${q}` : '';
    return this.client.request<{ requests?: Array<Record<string, unknown>> }>(
      `/manufacturing/retail-branches/stock-requests${suffix}`,
    );
  }

  listInterCompanyPurchaseOrders(params?: {
    role?: 'buyer' | 'seller' | 'all';
    status?: string;
    legalEntityId?: string;
  }) {
    const q = new URLSearchParams();
    if (params?.role) q.set('role', params.role);
    if (params?.status) q.set('status', params.status);
    if (params?.legalEntityId) q.set('legalEntityId', params.legalEntityId);
    const suffix = q.toString() ? `?${q}` : '';
    return this.client.request<{ orders?: Array<Record<string, unknown>> }>(
      `/manufacturing/org/inter-company/purchase-orders${suffix}`,
    );
  }

  listMyRetailDiscountCodes(
    branchId: string,
    query?: { partnerId?: string; customerMobile?: string; walkIn?: boolean },
  ) {
    const q = new URLSearchParams();
    if (query?.partnerId) q.set('partnerId', query.partnerId);
    if (query?.customerMobile) q.set('customerMobile', query.customerMobile);
    if (query?.walkIn) q.set('walkIn', '1');
    const qs = q.toString();
    return this.client.request<{
      codes?: Array<{
        id: string;
        code: string;
        discountPercent: number;
        discountAmount?: number;
        customerName?: string | null;
        notes?: string | null;
        usesRemaining: number;
        kind?: 'employee' | 'customer';
        employeeName?: string | null;
      }>;
      staffDiscountRequiresCustomer?: boolean;
    }>(
      `/manufacturing/retail-branches/${branchId}/discount-codes/mine${qs ? `?${qs}` : ''}`,
    );
  }

  validateRetailDiscountCode(
    branchId: string,
    body: { code: string; partnerId?: string; customerMobile?: string },
  ) {
    return this.client.request<{
      valid?: boolean;
      discountPercent?: number;
      discountAmount?: number;
      code?: string;
      customerName?: string;
    }>(`/manufacturing/retail-branches/${branchId}/discount-codes/validate`, {
      method: 'POST',
      body,
    });
  }

  createBranchStockRequest(branchId: string, body: Record<string, unknown>) {
    return this.client.request(`/manufacturing/retail-branches/${branchId}/stock-requests`, {
      method: 'POST',
      body,
    });
  }

  receiveBranchStockRequest(branchId: string, requestId: string, body: Record<string, unknown>) {
    return this.client.request(
      `/manufacturing/retail-branches/${branchId}/stock-requests/${requestId}/receive`,
      { method: 'POST', body },
    );
  }

  approveBranchStockRequest(requestId: string, body?: Record<string, unknown>) {
    return this.client.request(`/manufacturing/retail-branches/stock-requests/${requestId}/approve`, {
      method: 'POST',
      body: body ?? {},
    });
  }

  rejectBranchStockRequest(requestId: string, reason: string) {
    return this.client.request(`/manufacturing/retail-branches/stock-requests/${requestId}/reject`, {
      method: 'POST',
      body: { reason },
    });
  }

  listBranchStockReturns(branchId?: string, status?: string) {
    const q = new URLSearchParams();
    if (branchId) q.set('branchId', branchId);
    if (status) q.set('status', status);
    const suffix = q.toString() ? `?${q}` : '';
    return this.client.request<{ returns?: Array<Record<string, unknown>> }>(
      `/manufacturing/retail-branches/stock-returns${suffix}`,
    );
  }

  createBranchStockReturn(
    branchId: string,
    body: {
      lines: Array<{ variantId: string; productName?: string; variantName?: string; quantity: number }>;
      notes?: string;
    },
  ) {
    return this.client.request(`/manufacturing/retail-branches/${branchId}/stock-returns`, {
      method: 'POST',
      body,
    });
  }

  createBranchStockReturnTransfer(
    branchId: string,
    body: { lines: Array<{ variantId: string; quantity: number; productName?: string }>; notes?: string },
  ) {
    return this.client.request(`/manufacturing/retail-branches/${branchId}/stock-return-transfer`, {
      method: 'POST',
      body,
    });
  }

  listBranchStockDamages(branchId?: string, status?: string) {
    const q = new URLSearchParams();
    if (branchId) q.set('branchId', branchId);
    if (status) q.set('status', status);
    const suffix = q.toString() ? `?${q}` : '';
    return this.client.request<{ claims?: Array<Record<string, unknown>> }>(
      `/manufacturing/retail-branches/stock-damages${suffix}`,
    );
  }

  branchExpenses(branchId: string, params?: { from?: string; to?: string }) {
    const q = new URLSearchParams();
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    const suffix = q.toString() ? `?${q}` : '';
    return this.client.request<{
      expenses?: unknown[];
      pendingExpenses?: unknown[];
      rejectedExpenses?: unknown[];
      summary?: Record<string, number>;
    }>(`/manufacturing/retail-branches/${branchId}/expenses${suffix}`);
  }

  listExpenses(params?: {
    from?: string;
    to?: string;
    category?: string;
    status?: string;
    retailBranchId?: string;
    legalEntityId?: string;
    search?: string;
  }) {
    const q = new URLSearchParams();
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    if (params?.category) q.set('category', params.category);
    if (params?.status) q.set('status', params.status);
    if (params?.retailBranchId) q.set('retailBranchId', params.retailBranchId);
    if (params?.legalEntityId) q.set('legalEntityId', params.legalEntityId);
    if (params?.search) q.set('search', params.search);
    const suffix = q.toString() ? `?${q}` : '';
    return this.client.request<{
      expenses?: unknown[];
      summary?: Record<string, number>;
      pendingCount?: number;
      scope?: string;
    }>(`/manufacturing/expenses${suffix}`);
  }

  listLegalEntities() {
    return this.client.request<{
      entities?: Array<{ id: string; legalName: string; isPrimary?: boolean }>;
    }>('/manufacturing/org/legal-entities');
  }

  expenseCategories() {
    return this.client.request<{ categories?: Array<{ id: string; name: string }> }>(
      '/manufacturing/expenses/categories',
    );
  }

  createExpense(body: Record<string, unknown>) {
    return this.client.request('/manufacturing/expenses', { method: 'POST', body });
  }

  approveExpense(expenseId: string) {
    return this.client.request(`/manufacturing/expenses/${expenseId}/approve`, { method: 'POST' });
  }

  rejectExpense(expenseId: string, reason: string) {
    return this.client.request(`/manufacturing/expenses/${expenseId}/reject`, {
      method: 'POST',
      body: { reason },
    });
  }

  cashLedger(
    account = 'CASH',
    from?: string,
    to?: string,
    retailBranchId?: string,
    bankAccountId?: string,
    legalEntityId?: string,
  ) {
    const q = new URLSearchParams({ account });
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    if (retailBranchId) q.set('retailBranchId', retailBranchId);
    if (bankAccountId) q.set('bankAccountId', bankAccountId);
    if (legalEntityId) q.set('legalEntityId', legalEntityId);
    return this.client.request<{
      account?: string;
      balance?: number;
      periodIn?: number;
      periodOut?: number;
      entries?: Array<Record<string, unknown>>;
    }>(`/manufacturing/treasury/cash-ledger?${q}`);
  }

  dayBook(
    from?: string,
    to?: string,
    retailBranchId?: string,
    legalEntityId?: string,
  ) {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    if (retailBranchId) q.set('retailBranchId', retailBranchId);
    if (legalEntityId) q.set('legalEntityId', legalEntityId);
    const suffix = q.toString() ? `?${q}` : '';
    return this.client.request<{
      branchScope?: string;
      balances?: Array<{ account: string; balance: number; label?: string }>;
      periodIn?: number;
      periodOut?: number;
      netFlow?: number;
      dailySummary?: Array<{ date: string; moneyIn: number; moneyOut: number; net: number; count: number }>;
      entries?: Array<Record<string, unknown>>;
    }>(`/manufacturing/treasury/day-book${suffix}`);
  }

  businessSalesReport(retailBranchId?: string, legalEntityId?: string) {
    const q = new URLSearchParams();
    if (retailBranchId) q.set('retailBranchId', retailBranchId);
    if (legalEntityId) q.set('legalEntityId', legalEntityId);
    const suffix = q.toString() ? `?${q}` : '';
    return this.client.request<Record<string, unknown>>(
      `/manufacturing/treasury/business-sales-report${suffix}`,
    );
  }

  treasuryBankLedger(
    bankAccountId: string,
    from?: string,
    to?: string,
    retailBranchId?: string,
  ) {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    if (retailBranchId) q.set('retailBranchId', retailBranchId);
    const suffix = q.toString() ? `?${q}` : '';
    return this.client.request<{
      balance?: number;
      periodIn?: number;
      periodOut?: number;
      entries?: Array<Record<string, unknown>>;
    }>(`/manufacturing/treasury/bank-accounts/${bankAccountId}/ledger${suffix}`);
  }

  listCashTransfers(params?: { retailBranchId?: string; status?: string }) {
    const q = new URLSearchParams();
    if (params?.retailBranchId) q.set('retailBranchId', params.retailBranchId);
    if (params?.status) q.set('status', params.status);
    const suffix = q.toString() ? `?${q}` : '';
    return this.client.request<{ transfers?: Array<Record<string, unknown>> }>(
      `/manufacturing/treasury/cash-transfers${suffix}`,
    );
  }

  createCashTransfer(body: {
    retailBranchId: string;
    amount: number;
    transferDate?: string;
    notes?: string;
    toAccount?: 'BANK' | 'UPI';
    bankAccountId?: string;
  }) {
    return this.client.request('/manufacturing/treasury/cash-transfers', { method: 'POST', body });
  }

  treasuryCashPosition(retailBranchId: string) {
    const q = new URLSearchParams({ retailBranchId });
    return this.client.request<{
      ledgerCashBalance?: number;
      pendingTransferAmount?: number;
      availableCashForDeposit?: number;
      unreleasedCounterCash?: number;
      deferredCashSales?: number;
      unpostedCashSales?: number;
      pendingHandoverCash?: number;
      todayCashSales?: number;
      todayUpiSales?: number;
      todayCardSales?: number;
      cashSummary?: {
        releasedInLedger?: number;
        withBillers?: number;
        notInLedgerYet?: number;
        readyToDeposit?: number;
        todayCashSales?: number;
        monthCashFlow?: {
          from: string;
          to: string;
          periodIn: number;
          periodOut: number;
          net: number;
        };
      };
      monthCashFlow?: {
        from: string;
        to: string;
        periodIn: number;
        periodOut: number;
        net: number;
      };
      cashDesk?: {
        today?: string;
        totalCashWithBillers?: number;
        staleOpenCount?: number;
        pendingApprovalCount?: number;
        billers?: Array<{
          sessionId: string;
          operatorUserId: string;
          operatorName: string;
          businessDate: string;
          status: string;
          cashInDrawer: number;
          cashSales: number;
          openingCash: number;
          isStaleOpen: boolean;
          needsManagerApproval: boolean;
        }>;
        alerts?: Array<{
          id: string;
          tone: 'danger' | 'warning' | 'info';
          title: string;
          message: string;
          sessionId?: string;
          amount?: number;
        }>;
      };
      bankAccounts?: Array<{
        id: string;
        label: string;
        bankName: string;
        isDefault?: boolean;
      }>;
    }>(`/manufacturing/treasury/cash-position?${q}`);
  }

  listTreasuryBankAccountsForBranch(retailBranchId: string) {
    return this.client.request<{ accounts?: Array<Record<string, unknown>> }>(
      `/manufacturing/treasury/bank-accounts/for-branch/${retailBranchId}`,
    );
  }

  cashLedgerBank(
    bankAccountId: string,
    from?: string,
    to?: string,
    retailBranchId?: string,
  ) {
    const q = new URLSearchParams({ account: 'BANK', bankAccountId });
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    if (retailBranchId) q.set('retailBranchId', retailBranchId);
    return this.client.request<{
      balance?: number;
      entries?: Array<Record<string, unknown>>;
    }>(`/manufacturing/treasury/cash-ledger?${q}`);
  }

  branchDigitalLedger(
    from?: string,
    to?: string,
    retailBranchId?: string,
    bankAccountId?: string,
    legalEntityId?: string,
  ) {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    if (retailBranchId) q.set('retailBranchId', retailBranchId);
    if (bankAccountId) q.set('bankAccountId', bankAccountId);
    if (legalEntityId) q.set('legalEntityId', legalEntityId);
    const suffix = q.toString() ? `?${q}` : '';
    return this.client.request<{
      bankBalance?: number;
      upiBalance?: number;
      totalBalance?: number;
      periodIn?: number;
      periodOut?: number;
      entries?: Array<Record<string, unknown>>;
    }>(`/manufacturing/treasury/branch-digital-ledger${suffix}`);
  }

  approveCashTransfer(
    transferId: string,
    body?: { utrNumber?: string; bankSlipUrl?: string },
  ) {
    return this.client.request(`/manufacturing/treasury/cash-transfers/${transferId}/approve`, {
      method: 'POST',
      body: body ?? {},
    });
  }

  rejectCashTransfer(transferId: string, reason?: string) {
    return this.client.request(`/manufacturing/treasury/cash-transfers/${transferId}/reject`, {
      method: 'POST',
      body: { reason },
    });
  }

  createTreasuryVoucher(body: {
    direction: 'IN' | 'OUT';
    account: 'CASH' | 'BANK' | 'UPI';
    amount: number;
    narration: string;
    entryDate?: string;
    refNo?: string;
    retailBranchId?: string;
    legalEntityId?: string;
    bankAccountId?: string;
  }) {
    return this.client.request('/manufacturing/treasury/vouchers', { method: 'POST', body });
  }

  pendingSalePayments() {
    return this.client.request<{ payments?: Array<Record<string, unknown>> }>(
      '/manufacturing/sales/payments/pending',
    );
  }

  approveSalePayment(paymentId: string) {
    return this.client.request(`/manufacturing/sales/payments/${paymentId}/approve`, {
      method: 'POST',
    });
  }

  rejectSalePayment(paymentId: string, reason?: string) {
    return this.client.request(`/manufacturing/sales/payments/${paymentId}/reject`, {
      method: 'POST',
      body: { reason },
    });
  }

  retailBranchAnalytics(branchId: string) {
    return this.client.request<{
      branch?: { id: string; code: string; name: string };
      monthlyTrend?: Array<{ month: string; sales: number; bills: number; cashSales: number }>;
      summary?: Record<string, number>;
    }>(`/manufacturing/retail-branches/${branchId}/analytics`);
  }

  branchPlReport(branchId: string, params?: { from?: string; to?: string }) {
    const q = new URLSearchParams();
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    const suffix = q.toString() ? `?${q}` : '';
    return this.client.request<Record<string, unknown>>(
      `/manufacturing/retail-branches/${branchId}/reports/pl${suffix}`,
    );
  }

  sales(params?: { from?: string; to?: string; retailBranchId?: string }) {
    const q = new URLSearchParams();
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    if (params?.retailBranchId) q.set('retailBranchId', params.retailBranchId);
    const suffix = q.toString() ? `?${q}` : '';
    return this.client.request<{ bills?: unknown[]; summary?: Record<string, number> }>(
      `/manufacturing/sales/bills${suffix}`,
    );
  }

  retailBranchSalesReport(
    branchId?: string,
    params?: { from?: string; to?: string; mineOnly?: boolean; createdBy?: string },
  ) {
    const q = new URLSearchParams();
    if (branchId) q.set('branchId', branchId);
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    if (params?.mineOnly) q.set('mineOnly', 'true');
    if (params?.createdBy) q.set('createdBy', params.createdBy);
    return this.client.request<{
      period?: { from: string; to: string };
      summary?: { billCount?: number; grandTotal?: number; taxAmount?: number };
      byStaff?: Array<{
        staffKey: string;
        staffName: string;
        employeeCode?: string;
        billCount: number;
        grandTotal: number;
      }>;
      bills?: Array<Record<string, unknown>>;
    }>(`/manufacturing/retail-branches/reports/sales?${q}`);
  }

  retailBranchDashboard() {
    return this.client.request<{
      summary?: Record<string, unknown>;
      branches?: Array<Record<string, unknown>>;
      healthAlerts?: Array<Record<string, unknown>>;
      pendingStockRequests?: Array<Record<string, unknown>>;
    }>('/manufacturing/retail-branches/dashboard');
  }

  createSupplyBill(body: Record<string, unknown>) {
    return this.client.request('/manufacturing/sales/bills', { method: 'POST', body });
  }

  getPaymentCollectDesk() {
    return this.client.request<{
      upiDynamicQrEnabled?: boolean;
      upiPaymentLinkEnabled?: boolean;
      cashfreeConfigured?: boolean;
      razorpayConfigured?: boolean;
      razorpayCheckoutEnabled?: boolean;
      razorpayKeyId?: string | null;
      preferredCollectProvider?: 'RAZORPAY' | 'CASHFREE' | 'MANUAL';
      upiDynamicQrSetting?: boolean;
      upiPaymentLinkSetting?: boolean;
    }>('/manufacturing/finance/payment-collect/desk');
  }

  createRazorpayCollectOrder(body: {
    retailBranchId: string;
    amountInr: number;
    customerMobile?: string;
    customerName?: string;
  }) {
    return this.client.request<{
      orderId: string;
      amount: number;
      amountInr: number;
      currency: string;
      keyId: string;
      qrId?: string | null;
      qrImageUrl?: string | null;
      qrUrl?: string | null;
      paymentLinkId?: string | null;
      qrCollectMode?: 'upi_qr' | 'payment_link';
    }>('/manufacturing/finance/payment-collect/razorpay/create-order', {
      method: 'POST',
      body,
    });
  }

  verifyRazorpayCollect(body: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }) {
    return this.client.request<{ success?: boolean }>(
      '/manufacturing/finance/payment-collect/razorpay/verify',
      { method: 'POST', body },
    );
  }

  getRazorpayCollectOrderStatus(
    orderId: string,
    opts?: { paymentLinkId?: string; qrId?: string },
  ) {
    const params = new URLSearchParams();
    if (opts?.paymentLinkId) params.set('paymentLinkId', opts.paymentLinkId);
    if (opts?.qrId) params.set('qrId', opts.qrId);
    const q = params.toString() ? `?${params.toString()}` : '';
    return this.client.request<{
      orderId: string;
      orderStatus: string;
      paid: boolean;
      paymentId?: string | null;
    }>(`/manufacturing/finance/payment-collect/razorpay/orders/${encodeURIComponent(orderId)}${q}`);
  }

  createPosPaymentLink(billId: string) {
    return this.client.request<{
      billId: string;
      linkId: string;
      linkUrl: string;
      linkQrBase64?: string | null;
      linkStatus: string;
      notifyUrl: string;
      expiresInSeconds?: number;
    }>(`/pos/bills/${encodeURIComponent(billId)}/payment-link`, { method: 'POST' });
  }

  getPosPaymentStatus(billId: string) {
    return this.client.request<{
      billId: string;
      billStatus: string;
      grandTotal: number;
      amountPaid: number;
      collect: {
        status: string;
        linkId?: string | null;
        orderId?: string | null;
        expectedAmount: number;
        amountPaid?: number | null;
        cfPaymentId?: string | null;
        bankReference?: string | null;
        lastError?: string | null;
      } | null;
    }>(`/pos/bills/${encodeURIComponent(billId)}/payment-status`);
  }

  createRetailCashfreeUpiQr(body: {
    retailBranchId: string;
    amountInr: number;
    customerMobile?: string;
    customerName?: string;
  }) {
    return this.client.request<{
      orderId: string;
      amountInr: number;
      qrBase64?: string | null;
      qrUrl?: string | null;
      legalEntityId?: string | null;
      paymentStatus?: string | null;
    }>('/manufacturing/finance/payment-collect/cashfree/retail-upi-qr', {
      method: 'POST',
      body,
    });
  }

  getCashfreeOrderStatus(orderId: string, legalEntityId?: string) {
    const q = legalEntityId ? `?legalEntityId=${encodeURIComponent(legalEntityId)}` : '';
    return this.client.request<{ orderId: string; orderStatus: string; paid: boolean }>(
      `/manufacturing/finance/payment-collect/cashfree/orders/${encodeURIComponent(orderId)}${q}`,
    );
  }

  getSupplyBill(billId: string) {
    return this.client.request<{ bill?: Record<string, unknown> }>(`/manufacturing/sales/bills/${billId}`);
  }

  listRetailSaleReturns(retailBranchId: string, status?: string) {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.client.request<{ returns?: Array<Record<string, unknown>> }>(
      `/manufacturing/retail-branches/${retailBranchId}/sale-returns${q}`,
    );
  }

  searchRetailBillsForReturn(
    retailBranchId: string,
    params?: { phone?: string; billNo?: string; query?: string; limit?: number },
  ) {
    const q = new URLSearchParams();
    if (params?.phone) q.set('phone', params.phone);
    if (params?.billNo) q.set('billNo', params.billNo);
    if (params?.query) q.set('q', params.query);
    if (params?.limit) q.set('limit', String(params.limit));
    const suffix = q.toString() ? `?${q}` : '';
    return this.client.request<{ bills?: Array<Record<string, unknown>> }>(
      `/manufacturing/retail-branches/${retailBranchId}/sales/bills-for-return${suffix}`,
    );
  }

  createRetailSaleReturn(
    billId: string,
    body: {
      returnType: 'RETURN' | 'EXCHANGE';
      reason?: string;
      notes?: string;
      requestedRefundMode?: string;
      lines: Array<{ supplyBillLineId: string; quantityReturned: number }>;
    },
  ) {
    return this.client.request<{ return?: Record<string, unknown> }>(
      `/manufacturing/sales/bills/${billId}/returns`,
      { method: 'POST', body },
    );
  }

  approveRetailSaleReturn(
    returnId: string,
    body: { refundMode: string; refundRef?: string; notes?: string },
  ) {
    return this.client.request<{ return?: Record<string, unknown> }>(
      `/manufacturing/sale-returns/${returnId}/approve-refund`,
      { method: 'POST', body },
    );
  }

  rejectRetailSaleReturn(returnId: string, rejectionReason: string) {
    return this.client.request<{ return?: Record<string, unknown> }>(
      `/manufacturing/sale-returns/${returnId}/reject`,
      { method: 'POST', body: { rejectionReason } },
    );
  }

  geminiHealth() {
    return this.client.request<{
      ok?: boolean;
      configured?: boolean;
      geminiOk?: boolean;
      whisperOk?: boolean;
      model?: string;
      message?: string;
    }>('/manufacturing/ai/gemini-health');
  }

  transcribeVoiceBill(body: { audioBase64: string; mimeType?: string; catalogHint?: string }) {
    return this.client.request<{ transcript?: string; ignored?: boolean }>(
      '/manufacturing/sales/voice-transcribe',
      { method: 'POST', body },
    );
  }

  parseVoiceBill(body: {
    warehouseId: string;
    transcript?: string;
    audioBase64?: string;
    mimeType?: string;
    sessionHistory?: Array<{ role: 'user' | 'assistant'; text: string }>;
    currentLines?: Array<{
      variantId: string;
      productName: string;
      quantity: number;
      rate: number;
      uom?: string;
    }>;
    sessionState?: {
      stage: 'items' | 'qty' | 'customer' | 'confirm' | 'payment' | 'done';
      language: 'te' | 'hi' | 'en';
      customerName?: string;
      customerMobile?: string;
      pendingVariantId?: string;
      pendingProductName?: string;
    };
  }) {
    return this.client.request<{
      transcript?: string;
      customerName?: string;
      customerMobile?: string;
      paymentMode?: string;
      language?: 'te' | 'hi' | 'en';
      sessionState?: {
        stage: 'items' | 'qty' | 'customer' | 'confirm' | 'payment' | 'done';
        language: 'te' | 'hi' | 'en';
        customerName?: string;
        customerMobile?: string;
        pendingVariantId?: string;
        pendingProductName?: string;
      };
      intent?: 'add_items' | 'confirm_bill' | 'clear_cart' | 'chat';
      ignored?: boolean;
      lines?: Array<{
        variantId: string;
        productName: string;
        quantity: number;
        rate: number;
        uom?: string;
      }>;
      assistantReply?: string;
      source?: string;
    }>('/manufacturing/sales/voice-parse', { method: 'POST', body });
  }

  warehouseStock(warehouseId: string, kind = 'FINISHED_GOOD') {
    return this.client.request<{ items?: Array<Record<string, unknown>> }>(
      `/manufacturing/warehouses/${warehouseId}/stock?kind=${encodeURIComponent(kind)}`,
    );
  }

  employees(activeOnly = true) {
    return this.client.request<{ employees?: Array<Record<string, unknown>> }>(
      `/manufacturing/hrm/employees?activeOnly=${activeOnly}`,
    );
  }

  createEmployee(body: Record<string, unknown>) {
    return this.client.request<{ employee?: Record<string, unknown> }>('/manufacturing/hrm/employees', {
      method: 'POST',
      body,
    });
  }

  hrmDesignations(activeOnly = true) {
    return this.client.request<{ designations?: Array<Record<string, unknown>> }>(
      `/manufacturing/hrm/designations?activeOnly=${activeOnly}`,
    );
  }

  hrmEmployeeIdCard(employeeId: string, retailBranchId?: string) {
    const q = retailBranchId ? `?retailBranchId=${encodeURIComponent(retailBranchId)}` : '';
    return this.client.request<{ html?: string; fileName?: string; employee?: Record<string, unknown> }>(
      `/manufacturing/hrm/employees/${employeeId}/id-card${q}`,
    );
  }

  assignBranchStaff(branchId: string, body: Record<string, unknown>) {
    return this.client.request(`/manufacturing/retail-branches/${branchId}/staff`, {
      method: 'POST',
      body,
    });
  }

  branchStaff(branchId: string) {
    return this.client.request<{ staff?: Array<Record<string, unknown>> }>(
      `/manufacturing/retail-branches/${branchId}`,
    );
  }

  hrmAttendancePunch(body: Record<string, unknown>) {
    return this.client.request('/manufacturing/hrm/attendance/punch', { method: 'POST', body });
  }

  hrmAttendanceHrVerifyRequest(body: Record<string, unknown>) {
    return this.client.request<{ requestId?: string; message?: string }>(
      '/manufacturing/hrm/attendance/hr-verify-request',
      { method: 'POST', body },
    );
  }

  hrmMyWorkSites() {
    return this.client.request<{
      sites?: Array<Record<string, unknown>>;
      employeeId?: string;
    }>('/manufacturing/hrm/work-sites/mine');
  }

  hrmAttendancePunches(from: string, to: string, employeeId?: string) {
    const params = new URLSearchParams({ from, to });
    if (employeeId) params.set('employeeId', employeeId);
    return this.client.request<{ punches?: Array<Record<string, unknown>> }>(
      `/manufacturing/hrm/attendance/punches?${params}`,
    );
  }

  branchAttendanceGeo(branchId: string) {
    return this.client.request<{
      geo?: Record<string, unknown>;
      branch?: { id: string; name: string; code: string };
    }>(`/manufacturing/retail-branches/${branchId}/attendance-geo`);
  }

  branchAttendanceDesk(branchId: string, workDate: string) {
    const params = new URLSearchParams({ workDate });
    return this.client.request<{
      workDate?: string;
      summary?: { total: number; present: number; absent: number; onLeave: number };
      rows?: Array<Record<string, unknown>>;
      geo?: Record<string, unknown>;
    }>(`/manufacturing/retail-branches/${branchId}/attendance-desk?${params}`);
  }

  branchVoidAttendanceCheckout(
    branchId: string,
    body: { employeeId: string; workDate?: string; reason?: string },
  ) {
    return this.client.request<{ ok?: boolean; nextPunch?: string }>(
      `/manufacturing/retail-branches/${branchId}/attendance/void-checkout`,
      { method: 'POST', body },
    );
  }

  hrmLeaveTypes() {
    return this.client.request<{ types?: Array<{ id: string; name: string; code?: string }> }>(
      '/manufacturing/hrm/leave/types',
    );
  }

  hrmMyLeaveBalances() {
    return this.client.request<{
      balances?: Array<{ remaining: number; leaveType: { name: string; code?: string } }>;
    }>('/manufacturing/hrm/leave/me/balances');
  }

  hrmMyLeaveRequests() {
    return this.client.request<{ requests?: Array<Record<string, unknown>> }>(
      '/manufacturing/hrm/leave/me/requests',
    );
  }

  applyMyLeave(body: {
    leaveTypeId: string;
    fromDate: string;
    toDate: string;
    days: number;
    reason?: string;
  }) {
    return this.client.request('/manufacturing/hrm/leave/me/requests', { method: 'POST', body });
  }

  cancelMyLeaveRequest(requestId: string) {
    return this.client.request(`/manufacturing/hrm/leave/me/requests/${encodeURIComponent(requestId)}/cancel`, {
      method: 'POST',
    });
  }

  hrmLeaveRequests(status?: string, retailBranchId?: string) {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (retailBranchId) params.set('retailBranchId', retailBranchId);
    const q = params.toString() ? `?${params}` : '';
    return this.client.request<{ requests?: Array<Record<string, unknown>> }>(
      `/manufacturing/hrm/leave/requests${q}`,
    );
  }

  reviewHrmLeaveRequest(
    requestId: string,
    body: { status: 'APPROVED' | 'REJECTED'; rejectionReason?: string; retailBranchId?: string },
  ) {
    return this.client.request(`/manufacturing/hrm/leave/requests/${requestId}`, {
      method: 'PATCH',
      body,
    });
  }

  hrmFaceEnrollment(employeeId: string) {
    return this.client.request<{ enrollment?: Record<string, unknown> | null }>(
      `/manufacturing/hrm/employees/${employeeId}/face/enrollment`,
    );
  }

  hrmFaceEnroll(employeeId: string, photoUrl: string, additionalPhotoUrls?: string[]) {
    return this.client.request<{ enrollment?: Record<string, unknown>; message?: string }>(
      `/manufacturing/hrm/employees/${employeeId}/face/enroll`,
      {
        method: 'POST',
        body: { photoUrl, additionalPhotoUrls },
      },
    );
  }

  hrmPendingFaceEnrollments() {
    return this.client.request<{ enrollments?: Array<Record<string, unknown>> }>(
      '/manufacturing/hrm/face/enrollments/pending',
    );
  }

  hrmReviewFaceEnrollment(enrollmentId: string, decision: 'APPROVED' | 'REJECTED') {
    return this.client.request(`/manufacturing/hrm/face/enrollments/${enrollmentId}/review`, {
      method: 'PATCH',
      body: { decision },
    });
  }

  uploadHrmDocument(file: { uri: string; name: string; type: string }) {
    return this.client.upload<{ url?: string; fileName?: string }>(
      '/manufacturing/hrm/documents/uploads',
      'file',
      file,
    );
  }

  businessReport(from?: string, to?: string) {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const suffix = q.toString() ? `?${q}` : '';
    return this.client.request<Record<string, unknown>>(`/manufacturing/reports/summary${suffix}`);
  }

  reorderSuggestions(branchId?: string) {
    const q = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';
    return this.client.request<{ suggestions?: Array<Record<string, unknown>> }>(
      `/manufacturing/retail-branches/reorder-suggestions${q}`,
    );
  }

  listCustomers(search?: string) {
    const q = new URLSearchParams({ group: 'customers', activeOnly: 'true' });
    if (search?.trim()) q.set('search', search.trim());
    return this.client.request<{ partners?: Array<Record<string, unknown>> }>(
      `/manufacturing/partners?${q}`,
    );
  }

  quickCreateCustomer(body: { displayName: string; mobile: string; gstin?: string }) {
    return this.client.request<{ partner?: Record<string, unknown> }>(
      '/manufacturing/partners/quick-customer',
      { method: 'POST', body },
    );
  }

  agentDesk(params?: { from?: string; to?: string; legalEntityId?: string }) {
    const q = new URLSearchParams();
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    if (params?.legalEntityId) q.set('legalEntityId', params.legalEntityId);
    const suffix = q.toString() ? `?${q}` : '';
    return this.client.request<Record<string, unknown>>(`/manufacturing/agent/desk${suffix}`);
  }

  agentVoiceTranscribe(body: { audioBase64: string; mimeType?: string }) {
    return this.client.request<{ transcript?: string; ignored?: boolean }>(
      '/manufacturing/agent/voice-transcribe',
      { method: 'POST', body },
    );
  }

  agentAsk(body: {
    question?: string;
    from?: string;
    to?: string;
    legalEntityId?: string;
    language?: 'te' | 'en' | 'hi' | 'auto';
    messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
    session?: { pendingSlot?: 'period' | 'metric' | 'scope'; draftQuestion?: string };
  }) {
    return this.client.request<{
      answer?: string;
      focus?: string;
      desk?: Record<string, unknown>;
      needsClarification?: boolean;
      replyOptions?: string[];
      session?: Record<string, unknown>;
      ttsHeadline?: string;
      cashExam?: Record<string, unknown>;
      branchPaymentSales?: Record<string, unknown>;
    }>('/manufacturing/agent/ask', { method: 'POST', body });
  }

  agentAskVoice(
    file: { uri: string; name: string; type: string },
    params?: { legalEntityId?: string; language?: 'te' | 'en' | 'hi' | 'auto' },
  ) {
    const q = new URLSearchParams();
    if (params?.legalEntityId) q.set('legalEntityId', params.legalEntityId);
    if (params?.language) q.set('language', params.language);
    const suffix = q.toString() ? `?${q}` : '';
    return this.client.upload<{
      transcript?: string;
      answer?: string;
      focus?: string;
      desk?: Record<string, unknown>;
      needsClarification?: boolean;
      replyOptions?: string[];
      session?: Record<string, unknown>;
      ttsHeadline?: string;
    }>(`/manufacturing/agent/ask-voice${suffix}`, 'file', file);
  }

  products(opts?: {
    kind?: string;
    rawClass?: string;
    retailBranchId?: string;
    legalEntityId?: string;
  }) {
    const q = new URLSearchParams();
    if (opts?.kind) q.set('kind', opts.kind);
    if (opts?.rawClass) q.set('rawClass', opts.rawClass);
    if (opts?.retailBranchId) q.set('retailBranchId', opts.retailBranchId);
    if (opts?.legalEntityId) q.set('legalEntityId', opts.legalEntityId);
    const suffix = q.toString() ? `?${q}` : '';
    return this.client.request<{ products?: Array<Record<string, unknown>> }>(
      `/manufacturing/products${suffix}`,
    );
  }

  uploadExpenseReceipt(file: { uri: string; name: string; type: string }) {
    return this.client.upload<{ url?: string; fileName?: string }>(
      '/manufacturing/expenses/receipts/uploads',
      'file',
      file,
    );
  }

  fleetDashboard(retailBranchId: string, logDate?: string) {
    const q = new URLSearchParams({ retailBranchId });
    if (logDate) q.set('logDate', logDate);
    return this.client.request<Record<string, unknown>>(`/manufacturing/fleet/dashboard?${q}`);
  }

  fleetListVehicles(retailBranchId?: string) {
    const q = retailBranchId ? `?retailBranchId=${encodeURIComponent(retailBranchId)}` : '';
    return this.client.request<{ vehicles?: Array<Record<string, unknown>> }>(
      `/manufacturing/fleet/vehicles${q}`,
    );
  }

  fleetPreviewOdometerOcr(
    photo: { uri: string; name: string; type: string },
    fields: Record<string, string> = {},
  ) {
    return this.client.uploadWithFields<{
      ocrRawPreview?: string;
      ocrCandidates?: number[];
      ocrHint?: string;
      ocrEngine?: string;
    }>('/manufacturing/fleet/odometer-logs/ocr-preview', 'photo', photo, fields);
  }

  fleetScanOdometer(
    photo: { uri: string; name: string; type: string },
    fields: {
      vehicleId: string;
      retailBranchId: string;
      logDate: string;
      readingType: string;
      captureLat?: string;
      captureLng?: string;
      clientOcrText?: string;
      deviceSuggestedKm?: string;
      skipServerOcr?: string;
      confirmOdometerKm?: string;
    },
  ) {
    return this.client.uploadWithFields<{
      log?: Record<string, unknown>;
      suggestedKm?: number | null;
      ocrCandidates?: number[];
      ocrRawPreview?: string;
      ocrConfidence?: number;
    }>('/manufacturing/fleet/odometer-logs/scan', 'photo', photo, fields);
  }

  fleetConfirmOdometer(logId: string, odometerKm: number) {
    return this.client.request<{ log?: Record<string, unknown> }>(
      `/manufacturing/fleet/odometer-logs/${logId}/confirm`,
      { method: 'POST', body: { odometerKm } },
    );
  }

  fleetCreateMaintenance(body: Record<string, unknown>) {
    return this.client.request('/manufacturing/fleet/maintenance', { method: 'POST', body });
  }

  fleetKmReport(from: string, to: string, retailBranchId?: string) {
    const q = new URLSearchParams({ from, to });
    if (retailBranchId) q.set('retailBranchId', retailBranchId);
    return this.client.request<Record<string, unknown>>(`/manufacturing/fleet/reports/km?${q}`);
  }

  fleetOverviewReport(retailBranchId?: string) {
    const q = retailBranchId ? `?retailBranchId=${encodeURIComponent(retailBranchId)}` : '';
    return this.client.request<Record<string, unknown>>(`/manufacturing/fleet/reports/overview${q}`);
  }

  fleetVehicleReport(vehicleId: string, logDate?: string) {
    const q = logDate ? `?logDate=${encodeURIComponent(logDate)}` : '';
    return this.client.request<Record<string, unknown>>(
      `/manufacturing/fleet/vehicles/${vehicleId}/report${q}`,
    );
  }

  fleetListVehicleDocuments(vehicleId: string) {
    return this.client.request<{ documents?: Array<Record<string, unknown>> }>(
      `/manufacturing/fleet/vehicles/${vehicleId}/documents`,
    );
  }

  fleetUpsertVehicleDocument(vehicleId: string, body: Record<string, unknown>) {
    return this.client.request(`/manufacturing/fleet/vehicles/${vehicleId}/documents`, {
      method: 'POST',
      body,
    });
  }

  branchOpsComplianceOverview() {
    return this.client.request<Record<string, unknown>>('/manufacturing/branch-ops/compliance-overview');
  }

  branchOpsDesk(retailBranchId: string, kind?: 'MAINTENANCE' | 'HYGIENE') {
    const q = new URLSearchParams({ retailBranchId });
    if (kind) q.set('kind', kind);
    return this.client.request<Record<string, unknown>>(`/manufacturing/branch-ops/desk?${q}`);
  }

  branchOpsLogs(params: {
    retailBranchId: string;
    catalogItemId?: string;
    kind?: 'MAINTENANCE' | 'HYGIENE';
    from?: string;
    to?: string;
    limit?: number;
  }) {
    const q = new URLSearchParams({ retailBranchId: params.retailBranchId });
    if (params.catalogItemId) q.set('catalogItemId', params.catalogItemId);
    if (params.kind) q.set('kind', params.kind);
    if (params.from) q.set('from', params.from);
    if (params.to) q.set('to', params.to);
    if (params.limit != null) q.set('limit', String(params.limit));
    return this.client.request<Record<string, unknown>>(`/manufacturing/branch-ops/logs?${q}`);
  }

  branchOpsCreateLog(body: Record<string, unknown>) {
    return this.client.request('/manufacturing/branch-ops/logs', { method: 'POST', body });
  }

  branchOpsUploadLogPhoto(file: { uri: string; name: string; type: string }) {
    return this.client.upload<{ url?: string; fileName?: string }>(
      '/manufacturing/branch-ops/logs/photos',
      'file',
      file,
    );
  }

  branchOpsCatalogAdmin() {
    return this.client.request<Record<string, unknown>>('/manufacturing/branch-ops/catalog');
  }

  branchOpsCreateCatalogItem(body: Record<string, unknown>) {
    return this.client.request('/manufacturing/branch-ops/catalog', { method: 'POST', body });
  }

  branchOpsUpdateCatalogItem(id: string, body: Record<string, unknown>) {
    return this.client.request(`/manufacturing/branch-ops/catalog/${id}`, { method: 'PATCH', body });
  }

  tradeDepotDeskMe() {
    return this.client.request<Record<string, unknown>>('/manufacturing/trade-depot-desk/me');
  }

  tradeDepotDeskStock() {
    return this.client.request<Record<string, unknown>>('/manufacturing/trade-depot-desk/stock');
  }

  tradeDepotDeskTransfers(status?: string) {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.client.request<Record<string, unknown>>(`/manufacturing/trade-depot-desk/transfers${q}`);
  }

  tradeDepotDeskInterCompanyOrders() {
    return this.client.request<Record<string, unknown>>(
      '/manufacturing/trade-depot-desk/inter-company/purchase-orders',
    );
  }

  tradeDepotDeskCreateInterCompanyPo(body: {
    lines: Array<{ variantId: string; productName: string; quantity: number; rate?: number }>;
    notes?: string;
  }) {
    return this.client.request('/manufacturing/trade-depot-desk/inter-company/purchase-orders', {
      method: 'POST',
      body,
    });
  }

  tradeDepotDeskPurchasePayables() {
    return this.client.request<Record<string, unknown>>('/manufacturing/trade-depot-desk/purchase-payables');
  }

  tradeDepotDeskBranchStockOverview() {
    return this.client.request<Record<string, unknown>>('/manufacturing/trade-depot-desk/branch-stock-overview');
  }

  tradeDepotDeskOutletStock(retailBranchId: string) {
    return this.client.request<Record<string, unknown>>(
      `/manufacturing/trade-depot-desk/outlets/${encodeURIComponent(retailBranchId)}/stock`,
    );
  }

  tradeDepotDeskBranchStockRequests(status?: string) {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.client.request<Record<string, unknown>>(`/manufacturing/trade-depot-desk/branch-stock-requests${q}`);
  }

  tradeDepotDeskApproveBranchStockRequest(requestId: string, body?: Record<string, unknown>) {
    return this.client.request(`/manufacturing/trade-depot-desk/branch-stock-requests/${requestId}/approve`, {
      method: 'POST',
      body: body ?? {},
    });
  }

  tradeDepotDeskRejectBranchStockRequest(requestId: string, reason: string) {
    return this.client.request(`/manufacturing/trade-depot-desk/branch-stock-requests/${requestId}/reject`, {
      method: 'POST',
      body: { reason },
    });
  }

  tradeDepotDeskExpenses(params?: { from?: string; to?: string; status?: string }) {
    const q = new URLSearchParams();
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    if (params?.status) q.set('status', params.status);
    const suffix = q.toString() ? `?${q}` : '';
    return this.client.request<Record<string, unknown>>(`/manufacturing/trade-depot-desk/expenses${suffix}`);
  }

  tradeDepotDeskOpsMonitor() {
    return this.client.request<Record<string, unknown>>('/manufacturing/trade-depot-desk/ops-monitor');
  }

  tradeDepotDeskReviewOdometerLog(
    logId: string,
    body: { action: 'approve' | 'reject'; reviewNote?: string; correctedOdometerKm?: number },
  ) {
    return this.client.request(`/manufacturing/trade-depot-desk/odometer-logs/${logId}/review`, {
      method: 'POST',
      body,
    });
  }

  createStockTransfer(body: Record<string, unknown>) {
    return this.client.request('/manufacturing/stock-transfers', { method: 'POST', body });
  }

  approveStockTransfer(id: string) {
    return this.client.request(`/manufacturing/stock-transfers/${id}/approve`, { method: 'POST' });
  }

  dispatchStockTransfer(id: string, body?: Record<string, unknown>) {
    return this.client.request(`/manufacturing/stock-transfers/${id}/dispatch`, {
      method: 'POST',
      body: body ?? {},
    });
  }

  receiveStockTransfer(id: string) {
    return this.client.request(`/manufacturing/stock-transfers/${id}/receive`, { method: 'POST' });
  }

  fieldDeskMe() {
    return this.client.request<Record<string, unknown>>('/manufacturing/field-desk/me');
  }

  fieldMyRoute() {
    return this.client.request<Record<string, unknown>>('/manufacturing/field-desk/my-route');
  }

  fieldMyBills(openOnly?: boolean) {
    const q = openOnly ? '?openOnly=true' : '';
    return this.client.request<{ bills?: Array<Record<string, unknown>> }>(
      `/manufacturing/field-desk/my-bills${q}`,
    );
  }

  fieldPartnerCollectContext(partnerId: string) {
    return this.client.request<{
      partner?: {
        id: string;
        displayName: string;
        mobile?: string | null;
        currentOutstanding: number;
        creditLimit: number;
      };
      openBills?: Array<Record<string, unknown>>;
      openDueTotal?: number;
    }>(`/manufacturing/field-desk/partners/${encodeURIComponent(partnerId)}/collect-context`);
  }

  recordBillPayment(billId: string, body: Record<string, unknown>) {
    return this.client.request(`/manufacturing/sales/bills/${billId}/payments`, {
      method: 'POST',
      body,
    });
  }

  fieldSubmitCashHandover(body: { businessDate: string; amountInr: number; notes?: string }) {
    return this.client.request('/manufacturing/field-desk/cash-handovers', { method: 'POST', body });
  }

  fieldListCashHandovers(status?: string) {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.client.request<{ handovers?: Array<Record<string, unknown>> }>(
      `/manufacturing/field-desk/cash-handovers${q}`,
    );
  }

  fieldApproveCashHandoverAccountant(id: string) {
    return this.client.request(`/manufacturing/field-desk/cash-handovers/${id}/approve-accountant`, {
      method: 'POST',
    });
  }

  fieldApproveCashHandoverOwner(id: string) {
    return this.client.request(`/manufacturing/field-desk/cash-handovers/${id}/approve-owner`, {
      method: 'POST',
    });
  }

  fieldApproveOwnerPayment(paymentId: string) {
    return this.client.request(`/manufacturing/field-desk/payments/${paymentId}/approve-owner`, {
      method: 'POST',
    });
  }

  fieldVanStock() {
    return this.client.request<Record<string, unknown>>('/manufacturing/field-desk/van-stock');
  }

  fieldVanLoadRequest(body: Record<string, unknown>) {
    return this.client.request('/manufacturing/field-desk/van-load-request', { method: 'POST', body });
  }

  fieldReceiveVanTransfer(transferId: string) {
    return this.client.request(`/manufacturing/field-desk/van-transfers/${transferId}/receive`, {
      method: 'POST',
    });
  }

  uploadPaymentProof(file: { uri: string; name: string; type: string }) {
    return this.client.upload<{ url?: string; fileName?: string }>(
      '/manufacturing/sales/payment-proofs/uploads',
      'file',
      file,
    );
  }

  branchAuditorDeskMe() {
    return this.client.request('/manufacturing/branch-auditor-desk/me');
  }

  branchAuditorStartAudit(branchId: string, body?: Record<string, unknown>) {
    return this.client.request(`/manufacturing/branch-auditor-desk/branches/${branchId}/audits`, {
      method: 'POST',
      body: body ?? {},
    });
  }

  branchAuditorMyAudits() {
    return this.client.request('/manufacturing/branch-auditor-desk/my-audits');
  }

  branchAuditorBranchStaff(branchId: string) {
    return this.client.request(`/manufacturing/branch-auditor-desk/branches/${branchId}/staff`);
  }

  branchAuditorTravelClaims() {
    return this.client.request('/manufacturing/branch-auditor-desk/travel-claims');
  }

  branchAuditorSaveTravelClaim(body: Record<string, unknown>) {
    return this.client.request('/manufacturing/branch-auditor-desk/travel-claims', { method: 'POST', body });
  }

  branchAuditorTravelProofUpload(file: { uri: string; name: string; type: string }) {
    return this.client.upload<{ proofUrl?: string }>(
      '/manufacturing/branch-auditor-desk/travel-claims/proof-upload',
      'file',
      file,
    );
  }

  getBranchStockAudit(auditId: string) {
    return this.client.request(`/manufacturing/retail-branches/stock-audits/${auditId}`);
  }

  updateBranchStockAuditLines(auditId: string, lines: unknown[]) {
    return this.client.request(`/manufacturing/retail-branches/stock-audits/${auditId}/lines`, {
      method: 'PUT',
      body: { lines },
    });
  }

  submitBranchStockAudit(auditId: string) {
    return this.client.request(`/manufacturing/retail-branches/stock-audits/${auditId}/submit`, {
      method: 'POST',
    });
  }

  uploadBranchAuditLinePhoto(
    auditId: string,
    lineId: string,
    file: { uri: string; name: string; type: string },
  ) {
    return this.client.upload(
      `/manufacturing/retail-branches/stock-audits/${auditId}/lines/${lineId}/photo-upload`,
      'file',
      file,
    );
  }

  productionBatches(status?: string) {
    return this.client.request<{
      batches?: Array<{
        id: string;
        batchNo: string;
        status: string;
        producedAt: string;
        mrp?: number | null;
        product?: { name?: string } | null;
        variant?: { variantName?: string } | null;
      }>;
      summary?: Record<string, number>;
    }>(`/manufacturing/batches${status ? `?status=${encodeURIComponent(status)}` : ''}`);
  }

  printFgLabelThermal(body: {
    printerUrl: string;
    productName: string;
    batchNo: string;
    mrp?: number;
    mfgDate?: string;
    expiryDate?: string;
    copies?: number;
  }) {
    return this.client.request<{ ok?: boolean; printer?: string }>(
      '/manufacturing/labels/thermal/print',
      { method: 'POST', body },
    );
  }

  testFgLabelPrinter(body: {
    printerUrl: string;
    productName?: string;
    batchNo?: string;
    mrp?: number;
    mfgDate?: string;
    expiryDate?: string;
  }) {
    return this.client.request<{ ok?: boolean }>('/manufacturing/labels/thermal/test', {
      method: 'POST',
      body,
    });
  }

  hrmEmployees(params?: {
    activeOnly?: boolean;
    workforceScope?: 'branch' | 'company';
    retailBranchId?: string;
    departmentId?: string;
    legalEntityId?: string;
    workPlacement?: string;
    employeeType?: string;
    fieldOnly?: boolean;
    search?: string;
  }) {
    const q = new URLSearchParams();
    if (params?.activeOnly === false) q.set('activeOnly', 'false');
    else q.set('activeOnly', 'true');
    if (params?.workforceScope) q.set('workforceScope', params.workforceScope);
    if (params?.retailBranchId) q.set('retailBranchId', params.retailBranchId);
    if (params?.departmentId) q.set('departmentId', params.departmentId);
    if (params?.legalEntityId) q.set('legalEntityId', params.legalEntityId);
    if (params?.workPlacement) q.set('workPlacement', params.workPlacement);
    if (params?.employeeType) q.set('employeeType', params.employeeType);
    if (params?.fieldOnly) q.set('fieldOnly', 'true');
    const suffix = q.toString() ? `?${q}` : '';
    return this.client.request<{ employees?: Array<Record<string, unknown>> }>(
      `/manufacturing/hrm/employees${suffix}`,
    );
  }

  hrmGetEmployee(id: string) {
    return this.client.request<{ employee?: Record<string, unknown> }>(
      `/manufacturing/hrm/employees/${encodeURIComponent(id)}`,
    );
  }

  hrmUpdateEmployee(id: string, body: Record<string, unknown>) {
    return this.client.request(`/manufacturing/hrm/employees/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body,
    });
  }

  hrmDeactivateEmployee(id: string) {
    return this.client.request(`/manufacturing/hrm/employees/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  hrmInviteEmployee(id: string, body?: Record<string, unknown>) {
    return this.client.request(`/manufacturing/hrm/employees/${encodeURIComponent(id)}/invite`, {
      method: 'POST',
      body: body ?? {},
    });
  }

  hrmAttendance(from: string, to: string, params?: { retailBranchId?: string; employeeId?: string }) {
    const q = new URLSearchParams({ from, to });
    if (params?.retailBranchId) q.set('retailBranchId', params.retailBranchId);
    if (params?.employeeId) q.set('employeeId', params.employeeId);
    return this.client.request<{ records?: Array<Record<string, unknown>> }>(
      `/manufacturing/hrm/attendance?${q}`,
    );
  }

  hrmMarkAttendance(body: Record<string, unknown>) {
    return this.client.request('/manufacturing/hrm/attendance', { method: 'POST', body });
  }

  hrmAttendanceCorrections(status?: string) {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.client.request<{ corrections?: Array<Record<string, unknown>> }>(
      `/manufacturing/hrm/attendance/corrections${q}`,
    );
  }

  hrmReviewAttendanceCorrection(id: string, body: { status: 'APPROVED' | 'REJECTED'; reviewNote?: string }) {
    return this.client.request(`/manufacturing/hrm/attendance/corrections/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body,
    });
  }

  hrmAttendanceFlags(reviewed?: boolean) {
    const q = reviewed === false ? '?reviewed=false' : reviewed === true ? '?reviewed=true' : '';
    return this.client.request<{ flags?: Array<Record<string, unknown>> }>(
      `/manufacturing/hrm/attendance/flags${q}`,
    );
  }

  hrmReviewAttendanceFlag(id: string) {
    return this.client.request(`/manufacturing/hrm/attendance/flags/${encodeURIComponent(id)}/review`, {
      method: 'PATCH',
      body: {},
    });
  }

  hrmPayrollPreview(
    from: string,
    to: string,
    params?: {
      retailBranchId?: string;
      legalEntityId?: string;
      employeeId?: string;
      workPlacement?: string;
      workforceScope?: 'branch' | 'company';
    },
  ) {
    const q = new URLSearchParams({ from, to });
    if (params?.retailBranchId) q.set('retailBranchId', params.retailBranchId);
    if (params?.legalEntityId) q.set('legalEntityId', params.legalEntityId);
    if (params?.employeeId) q.set('employeeId', params.employeeId);
    if (params?.workPlacement) q.set('workPlacement', params.workPlacement);
    if (params?.workforceScope) q.set('workforceScope', params.workforceScope);
    return this.client.request<Record<string, unknown>>(`/manufacturing/hrm/payroll/preview?${q}`);
  }

  hrmPayrollRuns() {
    return this.client.request<{ runs?: Array<Record<string, unknown>> }>('/manufacturing/hrm/payroll/runs');
  }

  hrmPayrollRun(id: string) {
    return this.client.request<{ run?: Record<string, unknown> }>(
      `/manufacturing/hrm/payroll/runs/${encodeURIComponent(id)}`,
    );
  }

  hrmCreatePayrollRun(body: {
    from: string;
    to: string;
    notes?: string;
    legalEntityId?: string;
    retailBranchId?: string;
    employeeId?: string;
    workPlacement?: string;
    workforceScope?: 'branch' | 'company';
  }) {
    return this.client.request('/manufacturing/hrm/payroll/runs', { method: 'POST', body });
  }

  hrmUpdatePayrollRunStatus(id: string, status: 'APPROVED' | 'PAID') {
    return this.client.request(`/manufacturing/hrm/payroll/runs/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { status },
    });
  }

  hrmUpdatePayrollLine(runId: string, lineId: string, body: Record<string, unknown>) {
    return this.client.request(
      `/manufacturing/hrm/payroll/runs/${encodeURIComponent(runId)}/lines/${encodeURIComponent(lineId)}`,
      { method: 'PATCH', body },
    );
  }

  hrmDepartments(activeOnly = true) {
    return this.client.request<{ departments?: Array<Record<string, unknown>> }>(
      `/manufacturing/hrm/departments?activeOnly=${activeOnly}`,
    );
  }

  hrmSaveDepartment(body: Record<string, unknown>, id?: string) {
    if (id) {
      return this.client.request(`/manufacturing/hrm/departments/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body,
      });
    }
    return this.client.request('/manufacturing/hrm/departments', { method: 'POST', body });
  }

  hrmDeleteDepartment(id: string) {
    return this.client.request(`/manufacturing/hrm/departments/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  hrmShifts(activeOnly = true) {
    return this.client.request<{ shifts?: Array<Record<string, unknown>> }>(
      `/manufacturing/hrm/shifts?activeOnly=${activeOnly}`,
    );
  }

  hrmSaveShift(body: Record<string, unknown>, id?: string) {
    if (id) {
      return this.client.request(`/manufacturing/hrm/shifts/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body,
      });
    }
    return this.client.request('/manufacturing/hrm/shifts', { method: 'POST', body });
  }

  hrmDeleteShift(id: string) {
    return this.client.request(`/manufacturing/hrm/shifts/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  hrmLeaveBalances(employeeId?: string) {
    const q = employeeId ? `?employeeId=${encodeURIComponent(employeeId)}` : '';
    return this.client.request<{ balances?: Array<Record<string, unknown>> }>(
      `/manufacturing/hrm/leave/balances${q}`,
    );
  }

  hrmApplyLeaveOnBehalf(body: Record<string, unknown>) {
    return this.client.request('/manufacturing/hrm/leave/requests', { method: 'POST', body });
  }

  hrmRevokeLeave(requestId: string, reason: string) {
    return this.client.request(`/manufacturing/hrm/leave/requests/${encodeURIComponent(requestId)}/revoke`, {
      method: 'POST',
      body: { reason },
    });
  }

  hrmEmployeeMovements(status?: string) {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.client.request<{ movements?: Array<Record<string, unknown>> }>(
      `/manufacturing/hrm/employee-movements${q}`,
    );
  }

  hrmApproveMovement(id: string) {
    return this.client.request(`/manufacturing/hrm/employee-movements/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
    });
  }

  hrmRejectMovement(id: string, reason?: string) {
    return this.client.request(`/manufacturing/hrm/employee-movements/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      body: reason ? { reason } : {},
    });
  }

  hrmPendingBranchStaff(branchId?: string) {
    const q = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';
    return this.client.request<{ pending?: Array<Record<string, unknown>> }>(
      `/manufacturing/retail-branches/staff/pending${q}`,
    );
  }

  hrmApproveBranchStaff(branchId: string, employeeId: string) {
    return this.client.request(
      `/manufacturing/retail-branches/${encodeURIComponent(branchId)}/staff/${encodeURIComponent(employeeId)}/approve`,
      { method: 'POST' },
    );
  }

  hrmRejectBranchStaff(branchId: string, employeeId: string, reason: string) {
    return this.client.request(
      `/manufacturing/retail-branches/${encodeURIComponent(branchId)}/staff/${encodeURIComponent(employeeId)}/reject`,
      { method: 'POST',
      body: { reason },
    });
  }

  hrmSaveDesignation(body: Record<string, unknown>, id?: string) {
    if (id) {
      return this.client.request(`/manufacturing/hrm/designations/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body,
      });
    }
    return this.client.request('/manufacturing/hrm/designations', { method: 'POST', body });
  }

  hrmDeleteDesignation(id: string) {
    return this.client.request(`/manufacturing/hrm/designations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  hrmWorkSites() {
    return this.client.request<{ sites?: Array<Record<string, unknown>> }>('/manufacturing/hrm/work-sites');
  }

  hrmSaveWorkSite(body: Record<string, unknown>, id?: string) {
    if (id) {
      return this.client.request(`/manufacturing/hrm/work-sites/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body,
      });
    }
    return this.client.request('/manufacturing/hrm/work-sites', { method: 'POST', body });
  }

  hrmDeleteWorkSite(id: string) {
    return this.client.request(`/manufacturing/hrm/work-sites/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  hrmSaveLeaveType(body: Record<string, unknown>, id?: string) {
    if (id) {
      return this.client.request(`/manufacturing/hrm/leave/types/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body,
      });
    }
    return this.client.request('/manufacturing/hrm/leave/types', { method: 'POST', body });
  }

  hrmDeleteLeaveType(id: string) {
    return this.client.request(`/manufacturing/hrm/leave/types/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  hrmAdjustLeaveBalance(balanceId: string, allotted: number) {
    return this.client.request(`/manufacturing/hrm/leave/balances/${encodeURIComponent(balanceId)}`, {
      method: 'PATCH',
      body: { allotted },
    });
  }

  hrmInitLeaveBalances(body: Record<string, unknown>) {
    return this.client.request('/manufacturing/hrm/leave/balances/init', { method: 'POST', body });
  }

  hrmAdvances(employeeId?: string) {
    const q = employeeId ? `?employeeId=${encodeURIComponent(employeeId)}` : '';
    return this.client.request<{ advances?: Array<Record<string, unknown>> }>(
      `/manufacturing/hrm/advances${q}`,
    );
  }

  hrmCreateAdvance(body: Record<string, unknown>) {
    return this.client.request('/manufacturing/hrm/advances', { method: 'POST', body });
  }

  hrmDeductions(employeeId?: string) {
    const q = employeeId ? `?employeeId=${encodeURIComponent(employeeId)}` : '';
    return this.client.request<{ deductions?: Array<Record<string, unknown>> }>(
      `/manufacturing/hrm/deductions${q}`,
    );
  }

  hrmCreateDeduction(body: Record<string, unknown>) {
    return this.client.request('/manufacturing/hrm/deductions', { method: 'POST', body });
  }

  hrmExitList(status?: string) {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.client.request<{ clearances?: Array<Record<string, unknown>> }>(`/manufacturing/hrm/exit${q}`);
  }

  hrmStartExit(body: Record<string, unknown>) {
    return this.client.request('/manufacturing/hrm/exit', { method: 'POST', body });
  }

  hrmUpdateExit(id: string, body: Record<string, unknown>) {
    return this.client.request(`/manufacturing/hrm/exit/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body,
    });
  }

  hrmHrVerifyFlag(id: string, body: Record<string, unknown>) {
    return this.client.request(`/manufacturing/hrm/attendance/flags/${encodeURIComponent(id)}/hr-verify`, {
      method: 'PATCH',
      body,
    });
  }

  hrmAddEmployeeDocument(employeeId: string, body: Record<string, unknown>) {
    return this.client.request(`/manufacturing/hrm/employees/${encodeURIComponent(employeeId)}/documents`, {
      method: 'POST',
      body,
    });
  }

  hrmDeleteEmployeeDocument(employeeId: string, docId: string) {
    return this.client.request(
      `/manufacturing/hrm/employees/${encodeURIComponent(employeeId)}/documents/${encodeURIComponent(docId)}`,
      { method: 'DELETE' },
    );
  }

  updateSettings(body: Record<string, unknown>) {
    return this.client.request('/manufacturing/settings', { method: 'PUT', body });
  }

  retailBranches(status?: string) {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.client.request<{ branches?: Array<Record<string, unknown>> }>(
      `/manufacturing/retail-branches${q}`,
    );
  }

  hrmGeoConfig() {
    return this.client.request<{
      hrmConfig?: Record<string, unknown>;
      payrollPeriod?: Record<string, unknown>;
      incentivePeriod?: Record<string, unknown>;
    }>('/manufacturing/hrm/geo-config');
  }

  hrmCreateEmployeeMovement(body: Record<string, unknown>) {
    return this.client.request('/manufacturing/hrm/employee-movements', { method: 'POST', body });
  }

  hrmLeavePolicies() {
    return this.client.request<{ policies?: Array<Record<string, unknown>> }>(
      '/manufacturing/hrm/leave/policies',
    );
  }

  hrmSaveLeavePolicy(body: Record<string, unknown>, id?: string) {
    if (id) {
      return this.client.request(`/manufacturing/hrm/leave/policies/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body,
      });
    }
    return this.client.request('/manufacturing/hrm/leave/policies', { method: 'POST', body });
  }

  hrmEmployeeLetter(employeeId: string, letterType: 'offer' | 'appointment', retailBranchId?: string) {
    const q = retailBranchId ? `?retailBranchId=${encodeURIComponent(retailBranchId)}` : '';
    return this.client.request<{
      html?: string;
      letterType?: string;
      status?: string;
      refNo?: string;
      fileName?: string;
      missingFields?: Array<{ code: string; label: string }>;
      employee?: { id: string; fullName: string; employeeCode: string };
    }>(`/manufacturing/hrm/employees/${encodeURIComponent(employeeId)}/letters/${letterType}${q}`);
  }

  hrmPatchEmployeeLetter(
    employeeId: string,
    letterType: 'offer' | 'appointment',
    overrides: Record<string, unknown>,
  ) {
    return this.client.request(
      `/manufacturing/hrm/employees/${encodeURIComponent(employeeId)}/letters/${letterType}`,
      { method: 'PATCH', body: { overrides } },
    );
  }

  hrmSetLeavePolicyRoleRule(body: { roleCode: string; policyId: string }) {
    return this.client.request('/manufacturing/hrm/leave/policies/role-rules', {
      method: 'PUT',
      body,
    });
  }

  hrmRoles() {
    return this.client.request<{ roles?: Array<{ code: string; name: string }> }>(
      '/manufacturing/hrm/roles',
    );
  }

  branchIncentiveConfig(branchId: string) {
    return this.client.request<{ incentiveConfig?: Record<string, unknown> }>(
      `/manufacturing/retail-branches/${branchId}/incentive-config`,
    );
  }

  updateBranchIncentiveConfig(branchId: string, body: Record<string, unknown>) {
    return this.client.request(`/manufacturing/retail-branches/${branchId}/incentive-config`, {
      method: 'PUT',
      body,
    });
  }

  branchIncentiveRuns(branchId: string) {
    return this.client.request<{ runs?: Array<Record<string, unknown>> }>(
      `/manufacturing/retail-branches/${branchId}/incentive-runs`,
    );
  }

  calculateBranchIncentive(branchId: string, month: string) {
    return this.client.request(`/manufacturing/retail-branches/${branchId}/incentive-runs/calculate`, {
      method: 'POST',
      body: { month },
    });
  }

  finalizeBranchIncentive(runId: string) {
    return this.client.request(`/manufacturing/retail-branches/incentive-runs/${runId}/finalize`, {
      method: 'POST',
    });
  }

  pushBranchIncentiveToPayroll(runId: string) {
    return this.client.request<{ pushedCount?: number }>(
      `/manufacturing/retail-branches/incentive-runs/${runId}/push-payroll`,
      { method: 'POST' },
    );
  }

}
