import { ApiClient } from '../client';

/** Office cafe / canteen — /cafe/* */
export class CafeApi {
  constructor(private readonly client: ApiClient) {}

  dashboard() {
    return this.client.request<{
      stats?: {
        openOrders?: number;
        todayBills?: number;
        todayRevenue?: number;
        activeKots?: number;
        lowStockCount?: number;
      };
      cafeName?: string;
    }>('/cafe/dashboard');
  }

  settings() {
    return this.client.request<{ settings?: Record<string, unknown> }>('/cafe/settings');
  }

  updateSettings(body: Record<string, unknown>) {
    return this.client.request<{ settings?: Record<string, unknown> }>('/cafe/settings', {
      method: 'PUT',
      body,
    });
  }

  uploadBrandingLogo(file: { uri: string; name: string; type: string }) {
    return this.client.upload<{ logoUrl?: string; settings?: Record<string, unknown> }>(
      '/cafe/settings/logo',
      'file',
      file,
    );
  }

  updateMenuItem(id: string, body: Record<string, unknown>) {
    return this.client.request(`/cafe/menu/items/${id}`, { method: 'PUT', body });
  }

  createMenuItem(body: Record<string, unknown>) {
    return this.client.request('/cafe/menu/items', { method: 'POST', body });
  }

  uploadMenuItemImage(itemId: string, file: { uri: string; name: string; type: string }) {
    return this.client.upload<{ imageUrl?: string; item?: Record<string, unknown> }>(
      `/cafe/menu/items/${itemId}/image`,
      'file',
      file,
    );
  }

  generateMenuItemImage(itemId: string) {
    return this.client.request<{ item?: Record<string, unknown>; imageUrl?: string }>(
      `/cafe/menu/items/${itemId}/generate-image`,
      { method: 'POST' },
    );
  }

  createMenuCategory(body: { name: string; mealSlot?: string }) {
    return this.client.request('/cafe/menu/categories', { method: 'POST', body });
  }

  updateMenuCategory(id: string, body: Record<string, unknown>) {
    return this.client.request(`/cafe/menu/categories/${id}`, { method: 'PUT', body });
  }

  deleteMenuCategory(id: string) {
    return this.client.request(`/cafe/menu/categories/${id}`, { method: 'DELETE' });
  }

  deleteMenuItem(id: string) {
    return this.client.request(`/cafe/menu/items/${id}`, { method: 'DELETE' });
  }

  menuManage() {
    return this.client.request<{
      categories?: Array<{
        id: string;
        name: string;
        mealSlot?: string | null;
        sortOrder?: number;
        isActive?: boolean;
        items?: Array<{
          id: string;
          name: string;
          price: number | string;
          isVeg?: boolean;
          kotStation?: string | null;
          passEligible?: boolean;
          passGroup?: string | null;
          mealSize?: string | null;
          imageUrl?: string | null;
          isActive?: boolean;
          categoryId?: string;
        }>;
      }>;
    }>('/cafe/menu/manage');
  }

  runningMenu() {
    return this.client.request<{
      items?: Array<{ menuItemId: string; name: string; qtyToday: number }>;
      day?: string;
    }>('/cafe/menu/running');
  }

  menu() {
    return this.client.request<{
      categories?: Array<{
        id: string;
        name: string;
        items?: Array<{
          id: string;
          name: string;
          price: number | string;
          isVeg?: boolean;
          kotStation?: string | null;
          passEligible?: boolean;
        }>;
      }>;
    }>('/cafe/menu');
  }

  menuBilling() {
    return this.client.request<{
      categories?: Array<{
        id: string;
        name: string;
        items?: Array<{
          id: string;
          name: string;
          price: number | string;
          isVeg?: boolean;
          kotStation?: string | null;
          passEligible?: boolean;
          isActive?: boolean;
          imageUrl?: string | null;
        }>;
      }>;
    }>('/cafe/menu/billing');
  }

  setMenuItemAvailability(id: string, available: boolean) {
    return this.client.request<{ item?: Record<string, unknown> }>(
      `/cafe/menu/items/${id}/availability`,
      { method: 'PATCH', body: { available } },
    );
  }

  createOrder(body: {
    orderType: 'TOKEN' | 'TABLE' | 'DELIVERY' | 'PASS' | 'CREDIT';
    lines: Array<{ menuItemId: string; quantity: number; notes?: string }>;
    customerName?: string;
    tableId?: string;
    customerId?: string;
    passId?: string;
    passOtp?: string;
    notes?: string;
  }) {
    return this.client.request<{
      order?: Record<string, unknown>;
      kots?: Array<Record<string, unknown>>;
      tokenNo?: string | null;
      billPrintHtml?: string | null;
      kotPrintHtmls?: string[];
    }>('/cafe/orders', { method: 'POST', body });
  }

  sendKot(orderId: string) {
    return this.client.request<{ kots?: Array<Record<string, unknown>> }>(
      `/cafe/orders/${orderId}/kot`,
      { method: 'POST' },
    );
  }

  settle(
    orderId: string,
    body: { method: 'CASH' | 'UPI' | 'CARD' | 'CREDIT' | 'PASS'; amount?: number; reference?: string },
  ) {
    return this.client.request<{
      bill?: Record<string, unknown>;
      orderId?: string;
      tokenNo?: string | null;
      billPrintHtml?: string | null;
      networkPrinted?: boolean;
      printStyle?: string;
    }>(`/cafe/orders/${orderId}/settle`, { method: 'POST', body });
  }

  printOrderKots(orderId: string) {
    return this.client.request<{
      htmls?: string[];
      count?: number;
      networkPrinted?: boolean;
    }>(`/cafe/orders/${orderId}/print/kots`);
  }

  activeTokens() {
    return this.client.request<{ tokens?: Array<Record<string, unknown>> }>('/cafe/tokens/active');
  }

  tokenQueue() {
    return this.client.request<{
      tokens?: Array<Record<string, unknown>>;
      orderWorkflow?: string;
    }>('/cafe/tokens/queue');
  }

  markOrderReady(orderId: string) {
    return this.client.request<{ message?: string }>(`/cafe/orders/${orderId}/ready`, {
      method: 'POST',
    });
  }

  serveOrder(orderId: string) {
    return this.client.request<{ order?: Record<string, unknown>; servedAt?: string }>(
      `/cafe/orders/${orderId}/serve`,
      { method: 'POST' },
    );
  }

  kots(status?: string) {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.client.request<{ kots?: Array<Record<string, unknown>> }>(`/cafe/kots${q}`);
  }

  kotStatus(id: string, status: string) {
    return this.client.request(`/cafe/kots/${id}/status`, {
      method: 'PUT',
      body: { status },
    });
  }

  kotReadyItems(id: string, body: { indexes?: number[]; all?: boolean }) {
    return this.client.request<{
      orderKitchenComplete?: boolean;
      readyLines?: Array<{ itemName: string; quantity: number }>;
      tokenNo?: string | null;
    }>(`/cafe/kots/${id}/ready-items`, {
      method: 'PUT',
      body,
    });
  }

  kitchenDay(date?: string) {
    const q = date ? `?date=${encodeURIComponent(date)}` : '';
    return this.client.request<{
      date?: string;
      sales?: {
        billCount?: number;
        revenue?: number;
        platesSold?: Array<{ name: string; qty: number; revenue: number }>;
      };
      stock?: {
        materials?: Array<{
          id: string;
          name: string;
          unit: string;
          currentStock: number;
          reorderLevel: number;
          low: boolean;
        }>;
        rawUsedToday?: Array<{ name: string; unit: string; qty: number; cost: number }>;
        purchaseCostToday?: number;
        consumptionCostToday?: number;
      };
      profit?: { grossProfit?: number; cogs?: number; hint?: string };
    }>(`/cafe/reports/kitchen-day${q}`);
  }

  profitLoss(from?: string, to?: string) {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const q = params.toString() ? `?${params}` : '';
    return this.client.request<{
      period?: { from: string; to: string };
      income?: { grossSales?: number; billCount?: number };
      expenses?: {
        purchaseCost?: number;
        consumptionCost?: number;
        cogs?: number;
        laborCost?: number;
        totalExpenses?: number;
      };
      profit?: { grossProfit?: number; netProfit?: number; marginPct?: number };
    }>(`/cafe/reports/profit-loss${q}`);
  }

  customers() {
    return this.client.request<{ customers?: Array<Record<string, unknown>> }>('/cafe/customers');
  }

  customerPasses(includeExpired?: boolean) {
    const q = includeExpired ? '?includeExpired=true' : '';
    return this.client.request<{ passes?: Array<Record<string, unknown>> }>(`/cafe/passes${q}`);
  }

  listBills(from?: string, to?: string) {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const q = params.toString() ? `?${params}` : '';
    return this.client.request<{ bills?: Array<Record<string, unknown>> }>(`/cafe/reports/bills${q}`);
  }

  analytics(from?: string, to?: string) {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const q = params.toString() ? `?${params}` : '';
    return this.client.request<Record<string, unknown>>(`/cafe/reports/analytics${q}`);
  }

  listMovements(materialId?: string) {
    const q = materialId ? `?materialId=${encodeURIComponent(materialId)}` : '';
    return this.client.request<{ movements?: Array<Record<string, unknown>> }>(
      `/cafe/inventory/movements${q}`,
    );
  }

  createMaterial(body: Record<string, unknown>) {
    return this.client.request('/cafe/inventory/materials', { method: 'POST', body });
  }

  updateMaterial(id: string, body: Record<string, unknown>) {
    return this.client.request(`/cafe/inventory/materials/${id}`, { method: 'PUT', body });
  }

  listMaterials(options?: { includeInactive?: boolean }) {
    const q = options?.includeInactive ? '?includeInactive=true' : '';
    return this.client.request<{
      materials?: Array<{
        id: string;
        name: string;
        unit: string;
        currentStock: number | string;
        reorderLevel: number | string;
        isActive?: boolean;
      }>;
      lowStock?: number;
    }>(`/cafe/inventory/materials${q}`);
  }

  todayAttendance() {
    return this.client.request<{
      date?: string;
      staff?: Array<{
        id: string;
        name: string;
        role: string;
        wageType: string;
        photoUrl?: string | null;
        faceDescriptorJson?: unknown;
        attendance: { checkIn?: string; checkOut?: string; notes?: string } | null;
      }>;
    }>('/cafe/staff/attendance/today');
  }

  markAttendance(body: { staffId: string; date?: string; checkIn?: string; checkOut?: string; notes?: string }) {
    return this.client.request('/cafe/staff/attendance', { method: 'POST', body });
  }

  lookupPass(params: { mobile?: string; passId?: string }) {
    const q = new URLSearchParams();
    if (params.mobile) q.set('mobile', params.mobile);
    if (params.passId) q.set('passId', params.passId);
    return this.client.request<{
      found: boolean;
      customer?: { id: string; name: string; mobile: string; companyName?: string | null };
      pass?: { id: string; validFrom?: string; validTo?: string; isActive?: boolean };
      redeemedToday?: boolean;
      rulesSummary?: string[];
      planName?: string;
      recentRedemptions?: Array<{
        id: string;
        date: string;
        tokenNo?: string | null;
        itemsLabel?: string;
      }>;
    }>(`/cafe/passes/lookup?${q}`);
  }

  passPlans() {
    return this.client.request<{ plans?: Array<{ id: string; name: string; price?: number }> }>(
      '/cafe/passes/plans',
    );
  }

  createPassPlan(body: {
    name: string;
    planType: string;
    priceMonthly: number;
    ruleMode?: string;
    categories?: string[];
    entitlements?: Array<Record<string, unknown>>;
  }) {
    return this.client.request('/cafe/passes/plans', { method: 'POST', body });
  }

  assignPass(body: {
    planId: string;
    customerName: string;
    mobile: string;
    validFrom: string;
    validTo: string;
    companyName?: string;
  }) {
    return this.client.request<{ pass?: { id: string; plan?: { name: string } } }>(
      '/cafe/passes/assign',
      { method: 'POST', body },
    );
  }

  passShareCard(passId: string) {
    return this.client.request<{
      passId: string;
      qrPayload: string;
      whatsappUrl: string;
      planName?: string;
      customerName?: string;
    }>(`/cafe/passes/${passId}/share`);
  }

  generatePassOtp(passId: string) {
    return this.client.request<{ otp?: string; mobile?: string; customerName?: string }>(
      `/cafe/passes/${passId}/otp`,
      { method: 'POST' },
    );
  }

  recordStockMovement(body: {
    materialId: string;
    movementType: 'PURCHASE' | 'CONSUMPTION' | 'ADJUSTMENT' | 'OPENING';
    quantity: number;
    unitCost?: number;
    notes?: string;
    movementDate?: string;
  }) {
    return this.client.request('/cafe/inventory/movements', { method: 'POST', body });
  }

  listTeamRoles() {
    return this.client.request<{
      roles?: Array<{ id: string; code: string; name: string }>;
    }>('/cafe/team/roles');
  }

  listTeamUsers() {
    return this.client.request<{
      users?: Array<{
        id: string;
        mobile: string;
        firstName: string;
        lastName: string;
        roles: Array<{ code: string; name: string }>;
      }>;
    }>('/cafe/team/users');
  }

  inviteTeamMember(body: {
    firstName: string;
    lastName?: string;
    email: string;
    mobile: string;
    mpin: string;
    password: string;
    roleCode: string;
  }) {
    return this.client.request('/cafe/team/invite', { method: 'POST', body });
  }

  updateTeamMember(
    id: string,
    body: {
      firstName?: string;
      lastName?: string;
      email?: string;
      mobile?: string;
      mpin?: string;
      password?: string;
      roleCode?: string;
    },
  ) {
    return this.client.request(`/cafe/team/users/${id}`, { method: 'PUT', body });
  }

  removeTeamMember(id: string) {
    return this.client.request(`/cafe/team/users/${id}`, { method: 'DELETE' });
  }

  payrollPreview(from: string, to: string) {
    return this.client.request<{
      from?: string;
      to?: string;
      periodDays?: number;
      totalNet?: number;
      lines?: Array<{
        staffId: string;
        name: string;
        role: string;
        daysPresent: number;
        dailyWage: number;
        netPay: number;
      }>;
    }>(`/cafe/hrm/payroll/preview?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
  }

  listStaff() {
    return this.client.request<{
      staff?: Array<{
        id: string;
        name: string;
        mobile?: string | null;
        role: string;
        wageType: string;
        baseSalary?: number | string | null;
        dailyWage?: number | string | null;
        isActive?: boolean;
      }>;
    }>('/cafe/staff');
  }

  createStaff(body: {
    name: string;
    mobile?: string;
    role?: string;
    wageType?: 'MONTHLY' | 'DAILY';
    baseSalary?: number;
    dailyWage?: number;
  }) {
    return this.client.request('/cafe/staff', { method: 'POST', body });
  }

  updateStaff(id: string, body: Record<string, unknown>) {
    return this.client.request(`/cafe/staff/${id}`, { method: 'PUT', body });
  }

  uploadStaffFacePhoto(staffId: string, photo: { uri: string; name: string; type: string }) {
    return this.client.upload<{ staff?: Record<string, unknown>; photoUrl?: string }>(
      `/cafe/staff/${staffId}/face-photo`,
      'photo',
      photo,
    );
  }

  submitSelfFaceEnrollment(photo: { uri: string; name: string; type: string }) {
    return this.client.upload<{ status?: string; message?: string; photoUrl?: string }>(
      '/cafe/staff/me/face-enrollment',
      'photo',
      photo,
    );
  }

  pendingFaceEnrollments() {
    return this.client.request<{
      count?: number;
      enrollments?: Array<{
        staffId: string;
        name: string;
        mobile?: string | null;
        role?: string;
        photoUrl?: string | null;
        submittedAt?: string | null;
      }>;
    }>('/cafe/staff/face-enrollments/pending');
  }

  reviewStaffFaceEnrollment(staffId: string, decision: 'APPROVED' | 'REJECTED') {
    return this.client.request(`/cafe/staff/${staffId}/face-enrollment/review`, {
      method: 'POST',
      body: { decision },
    });
  }

  listPayrollRuns() {
    return this.client.request<{
      runs?: Array<{
        id: string;
        status: string;
        totalNet: number;
        staffCount?: number;
        periodFrom: string;
        periodTo: string;
        notes?: string | null;
      }>;
    }>('/cafe/hrm/payroll/runs');
  }

  getPayrollRun(id: string) {
    return this.client.request<{
      run?: {
        id: string;
        status: string;
        totalNet: number;
        periodFrom: string;
        periodTo: string;
        notes?: string | null;
        lines?: Array<{
          staffId: string;
          daysPresent: number;
          netPay: number;
          staff?: { name: string; role: string };
        }>;
      };
    }>(`/cafe/hrm/payroll/runs/${id}`);
  }

  createPayrollRun(body: { from: string; to: string; notes?: string }) {
    return this.client.request('/cafe/hrm/payroll/runs', { method: 'POST', body });
  }

  approvePayrollRun(id: string) {
    return this.client.request(`/cafe/hrm/payroll/runs/${id}/approve`, { method: 'POST' });
  }

  markPayrollRunPaid(id: string) {
    return this.client.request(`/cafe/hrm/payroll/runs/${id}/paid`, { method: 'POST' });
  }

  updatePass(id: string, body: { validFrom?: string; validTo?: string; isActive?: boolean }) {
    return this.client.request(`/cafe/passes/${id}`, { method: 'PUT', body });
  }

  getPass(id: string) {
    return this.client.request<{
      found: boolean;
      customer?: { id: string; name: string; mobile: string };
      pass?: { id: string; validFrom?: string; validTo?: string; isActive?: boolean };
      planName?: string;
      redeemedToday?: boolean;
      rulesSummary?: string[];
      recentRedemptions?: Array<{
        id: string;
        date: string;
        tokenNo?: string | null;
        itemsLabel?: string;
      }>;
    }>(`/cafe/passes/${id}`);
  }

  listSuppliers(includeInactive?: boolean) {
    const q = includeInactive ? '?includeInactive=true' : '';
    return this.client.request<{ suppliers?: Array<Record<string, unknown>> }>(`/cafe/suppliers${q}`);
  }

  createSupplier(body: Record<string, unknown>) {
    return this.client.request('/cafe/suppliers', { method: 'POST', body });
  }

  updateSupplier(id: string, body: Record<string, unknown>) {
    return this.client.request(`/cafe/suppliers/${id}`, { method: 'PUT', body });
  }

  listPurchaseOrders(status?: string) {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.client.request<{ orders?: Array<Record<string, unknown>> }>(
      `/cafe/purchases/orders${q}`,
    );
  }

  getPurchaseOrder(id: string) {
    return this.client.request<{ order?: Record<string, unknown> }>(`/cafe/purchases/orders/${id}`);
  }

  createPurchaseOrder(body: Record<string, unknown>) {
    return this.client.request('/cafe/purchases/orders', { method: 'POST', body });
  }

  updatePurchaseOrder(id: string, body: Record<string, unknown>) {
    return this.client.request(`/cafe/purchases/orders/${id}`, { method: 'PUT', body });
  }

  submitPurchaseOrder(id: string) {
    return this.client.request(`/cafe/purchases/orders/${id}/submit`, { method: 'POST' });
  }

  approvePurchaseOrder(id: string) {
    return this.client.request(`/cafe/purchases/orders/${id}/approve`, { method: 'POST' });
  }

  rejectPurchaseOrder(id: string, reason: string) {
    return this.client.request(`/cafe/purchases/orders/${id}/reject`, {
      method: 'POST',
      body: { reason },
    });
  }

  reopenPurchaseOrder(id: string) {
    return this.client.request(`/cafe/purchases/orders/${id}/reopen`, { method: 'POST' });
  }

  markPurchaseOrdered(id: string) {
    return this.client.request(`/cafe/purchases/orders/${id}/mark-ordered`, { method: 'POST' });
  }

  createPurchaseReceipt(orderId: string, body: Record<string, unknown>) {
    return this.client.request(`/cafe/purchases/orders/${orderId}/receipts`, {
      method: 'POST',
      body,
    });
  }

  recordPurchaseInvoice(orderId: string, body: Record<string, unknown>) {
    return this.client.request(`/cafe/purchases/orders/${orderId}/invoice`, {
      method: 'POST',
      body,
    });
  }

  recordPurchasePayment(orderId: string, body: Record<string, unknown>) {
    return this.client.request(`/cafe/purchases/orders/${orderId}/payments`, {
      method: 'POST',
      body,
    });
  }

  workStateMe() {
    return this.client.request<Record<string, unknown>>('/cafe/work-state/me');
  }

  attendanceMe() {
    return this.client.request<Record<string, unknown>>('/cafe/attendance/me');
  }

  attendancePunch(
    punchType: 'CHECK_IN' | 'CHECK_OUT',
    photo: { uri: string; name: string; type: string },
    coords?: { latitude?: number; longitude?: number },
  ) {
    const fields: Record<string, string> = { punchType };
    if (coords?.latitude != null) fields.latitude = String(coords.latitude);
    if (coords?.longitude != null) fields.longitude = String(coords.longitude);
    return this.client.uploadWithFields<{ attendance?: Record<string, unknown> }>(
      '/cafe/attendance/punch',
      'photo',
      photo,
      fields,
    );
  }

  cashPendingCounts() {
    return this.client.request<{
      handover?: number;
      deposit?: number;
      expense?: number;
      purchaseCash?: number;
      total?: number;
      handoverLatestAt?: string | null;
    }>('/cafe/cash/pending-counts');
  }

  nudgeSettlementApproval() {
    return this.client.request<{
      handoverId?: string;
      nudgedAt?: string;
      shiftDate?: string;
    }>('/cafe/cash/counter/settlement/nudge', { method: 'POST' });
  }

  treasuryBalances() {
    return this.client.request<{
      counter?: number;
      uncleared?: number;
      cash?: number;
      bank?: number;
      ledgerReady?: boolean;
    }>('/cafe/cash/treasury/balances');
  }

  treasurySummary() {
    return this.client.request<{
      balances?: {
        counter?: number;
        uncleared?: number;
        clearedCash?: number;
        bank?: number;
        ledgerReady?: boolean;
      };
      handovers?: {
        awaitingReceive?: number;
        awaitingReceiveAmount?: number;
        awaitingClear?: number;
        awaitingClearAmount?: number;
      };
    }>('/cafe/cash/treasury/summary');
  }

  listPendingPurchasePayments() {
    return this.client.request<{ payments?: Array<Record<string, unknown>> }>(
      '/cafe/purchases/payments/pending',
    );
  }

  approvePurchasePayment(paymentId: string) {
    return this.client.request(`/cafe/purchases/payments/${paymentId}/approve`, { method: 'POST' });
  }

  upsertCashSession(body: { businessDate: string; openingCash: number; notes?: string }) {
    return this.client.request('/cafe/cash/sessions', { method: 'PUT', body });
  }

  counterToday() {
    return this.client.request<{
      businessDate?: string;
      session?: Record<string, unknown> | null;
      billingStatus?: string;
      billingOpen?: boolean;
      pendingSettlementDate?: string | null;
      requiresPriorSettlement?: boolean;
      shiftBusinessDate?: string;
      carryover?: boolean;
      awaitingManagerApproval?: boolean;
    }>('/cafe/cash/counter/today');
  }

  counterDeskSummary() {
    return this.client.request<{
      businessDate?: string;
      session?: Record<string, unknown> | null;
      balances?: { counter?: number; cash?: number; bank?: number; ledgerReady?: boolean };
      shift?: {
        openingCash?: number;
        cashSales?: number;
        cashExpenses?: number;
        expectedInDrawer?: number;
      };
      sales?: {
        billCount?: number;
        totalSales?: number;
        byPayment?: Record<string, number>;
        topItems?: Array<{ name: string; qty: number; amount: number }>;
      };
      todaySession?: Record<string, unknown> | null;
      billingStatus?: string;
      billingOpen?: boolean;
      pendingSettlementDate?: string | null;
    }>('/cafe/cash/counter/desk-summary');
  }

  openCounter(body: { openingCash: number; businessDate?: string; notes?: string }) {
    return this.client.request('/cafe/cash/counter/open', { method: 'POST', body });
  }

  closeCounter(body: {
    actualCash: number;
    explanation?: string;
    lateCloseReason?: string;
    idempotencyKey?: string;
  }) {
    return this.client.request('/cafe/cash/counter/close', { method: 'POST', body });
  }

  handoverPreview(date: string) {
    return this.client.request<{
      preview?: {
        openingCash: number;
        cashSales: number;
        cashExpenses: number;
        otherOutflows: number;
        expectedCash: number;
      };
    }>(`/cafe/cash/handover/preview?date=${encodeURIComponent(date)}`);
  }

  submitCashHandover(body: {
    businessDate: string;
    actualCash: number;
    explanation?: string;
    idempotencyKey?: string;
  }) {
    return this.client.request('/cafe/cash/handover', { method: 'POST', body });
  }

  listCashHandovers() {
    return this.client.request<{ handovers?: Array<Record<string, unknown>> }>('/cafe/cash/handovers');
  }

  receiveCashHandover(
    id: string,
    body: { receivedCash: number; managerNotes?: string },
  ) {
    return this.client.request(`/cafe/cash/handovers/${id}/receive`, { method: 'POST', body });
  }

  approveCashHandover(id: string) {
    return this.client.request(`/cafe/cash/handovers/${id}/approve`, { method: 'POST' });
  }

  rejectCashHandover(id: string, reason: string) {
    return this.client.request(`/cafe/cash/handovers/${id}/reject`, { method: 'POST', body: { reason } });
  }

  listBankAccounts() {
    return this.client.request<{
      accounts?: Array<{
        id: string;
        label: string;
        bankName: string;
        accountNoMasked?: string | null;
        upiId?: string | null;
        isDefault: boolean;
        ledgerBalance?: number;
      }>;
    }>('/cafe/finance/bank-accounts');
  }

  createBankAccount(body: Record<string, unknown>) {
    return this.client.request('/cafe/finance/bank-accounts', { method: 'POST', body });
  }

  updateBankAccount(id: string, body: Record<string, unknown>) {
    return this.client.request(`/cafe/finance/bank-accounts/${id}`, { method: 'PUT', body });
  }

  bankAccountLedger(id: string) {
    return this.client.request<{
      balance?: number;
      entries?: Array<{
        id: string;
        amount: number;
        entryType: string;
        businessDate: string;
        notes?: string | null;
      }>;
    }>(`/cafe/finance/bank-accounts/${id}/ledger`);
  }

  createBankDeposit(body: Record<string, unknown>) {
    return this.client.request('/cafe/cash/deposits', { method: 'POST', body });
  }

  listBankDeposits() {
    return this.client.request<{ deposits?: Array<Record<string, unknown>> }>('/cafe/cash/deposits');
  }

  approveBankDeposit(id: string) {
    return this.client.request(`/cafe/cash/deposits/${id}/approve`, { method: 'POST' });
  }

  verifyBankDeposit(id: string) {
    return this.client.request(`/cafe/cash/deposits/${id}/verify`, { method: 'POST' });
  }

  createExpense(body: Record<string, unknown>) {
    return this.client.request('/cafe/expenses', { method: 'POST', body });
  }

  listExpenses(status?: string) {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.client.request<{ expenses?: Array<Record<string, unknown>> }>(`/cafe/expenses${q}`);
  }

  submitExpense(id: string) {
    return this.client.request(`/cafe/expenses/${id}/submit`, { method: 'POST' });
  }

  approveExpense(id: string) {
    return this.client.request(`/cafe/expenses/${id}/approve`, { method: 'POST' });
  }

  rejectExpense(id: string, reason: string) {
    return this.client.request(`/cafe/expenses/${id}/reject`, { method: 'POST', body: { reason } });
  }

  rejectBankDeposit(id: string, reason: string) {
    return this.client.request(`/cafe/cash/deposits/${id}/reject`, { method: 'POST', body: { reason } });
  }

  createVoiceSession() {
    return this.client.request<{
      sessionId: string;
      status: string;
      draft: { lines: unknown[]; subtotal: number; tax: number; total: number };
    }>('/cafe/voice/session', { method: 'POST' });
  }

  getVoiceSession(sessionId: string) {
    return this.client.request<{
      sessionId: string;
      status: string;
      orderId?: string | null;
      finalizedAt?: string | null;
      pendingQuery?: string | null;
      pendingCandidates?: Array<{ menuItemId: string; name: string; score: number }>;
      draft: {
        lines: Array<{
          menuItemId: string;
          itemName: string;
          quantity: number;
          unitPrice: number;
          lineTotal: number;
        }>;
        subtotal: number;
        tax: number;
        total: number;
      };
    }>(`/cafe/voice/session/${sessionId}`);
  }

  clearVoiceSession(sessionId: string) {
    return this.client.request<{ ok: boolean; sessionId: string }>(
      `/cafe/voice/session/${sessionId}/clear`,
      { method: 'POST' },
    );
  }

  voiceCommand(body: {
    sessionId: string;
    commandId: string;
    action: string;
    spokenName?: string;
    menuItemId?: string;
    quantity?: number;
  }) {
    return this.client.request<{
      sessionId: string;
      commandId: string;
      success: boolean;
      needsDisambiguation: boolean;
      candidates: Array<{ menuItemId: string; name: string; score: number }>;
      assistantReply: string;
      draft: {
        lines: Array<{
          menuItemId: string;
          itemName: string;
          quantity: number;
          unitPrice: number;
          lineTotal: number;
        }>;
        subtotal: number;
        tax: number;
        total: number;
      };
      idempotentReplay?: boolean;
    }>('/cafe/voice/command', { method: 'POST', body });
  }

  generateVoiceAliases(body?: {
    menuItemId?: string;
    regenerate?: boolean;
    batchSize?: number;
  }) {
    return this.client.request<{
      created?: number;
      skipped?: number;
      items?: number;
      batches?: number;
    }>('/cafe/voice/aliases/generate', { method: 'POST', body: body ?? {} });
  }

  voiceCatalogSearch(q: string) {
    return this.client.request<{
      query: string;
      productQuery: string;
      candidates: Array<{
        menuItemId: string;
        name: string;
        price: number;
        matchScore: number;
        categoryName?: string | null;
      }>;
    }>(`/cafe/voice/catalog-search?q=${encodeURIComponent(q)}`);
  }

  voiceTranscribe(body: { audioBase64: string; mimeType?: string; menuHint?: string }) {
    return this.client.request<{ transcript: string; ignored: boolean }>('/cafe/voice/transcribe', {
      method: 'POST',
      body,
    });
  }

  /** Single round-trip: STT + intent + cart update (faster than 3 separate calls). */
  voiceUtterance(body: {
    sessionId: string;
    commandId: string;
    audioBase64?: string;
    mimeType?: string;
    menuHint?: string;
    transcript?: string;
    hasPendingCandidates?: boolean;
  }) {
    return this.client.request<{
      transcript: string;
      ignored: boolean;
      reason?: string;
      sttReason?: string;
      sessionId?: string;
      commandId?: string;
      success?: boolean;
      needsDisambiguation?: boolean;
      candidates?: Array<{ menuItemId: string; name: string; score: number }>;
      assistantReply?: string;
      draft?: {
        lines: Array<{
          menuItemId: string;
          itemName: string;
          quantity: number;
          unitPrice: number;
          lineTotal: number;
        }>;
        subtotal: number;
        tax: number;
        total: number;
      };
    }>('/cafe/voice/utterance', { method: 'POST', body });
  }

  voiceFinalize(
    sessionId: string,
    body: {
      finalizeCommandId: string;
      orderType: string;
      tableId?: string;
      deliveryLocationId?: string;
      customerName?: string;
      customerPhone?: string;
      deliveryNote?: string;
    },
  ) {
    return this.client.request<{
      sessionId: string;
      orderId: string;
      orderNo: string;
      tokenNo: string | null;
      status?: string;
      subtotal: number;
      tax: number;
      total: number;
      lines?: Array<{
        menuItemId: string;
        itemName: string;
        quantity: number;
        unitPrice: number;
        lineTotal: number;
      }>;
      kots: Array<{ id: string; kotNo: string; station: string }>;
      paymentRequired: boolean;
      idempotentReplay?: boolean;
    }>(`/cafe/voice/session/${sessionId}/finalize`, { method: 'POST', body });
  }

  voiceSettle(
    sessionId: string,
    body: { settleCommandId: string; method: string; reference?: string },
  ) {
    return this.client.request<{
      bill?: Record<string, unknown>;
      orderId?: string;
      tokenNo?: string | null;
    }>(`/cafe/voice/session/${sessionId}/settle`, { method: 'POST', body });
  }

  voiceIntent(body: {
    transcript?: string;
    audioBase64?: string;
    mimeType?: string;
    menuHint?: string;
    hasPendingCandidates?: boolean;
  }) {
    return this.client.request<{
      transcript: string;
      ignored: boolean;
      intent?: {
        action: string;
        spokenName?: string;
        quantity?: number;
        ordinalChoice?: number;
      };
      reason?: string;
    }>('/cafe/voice/intent', { method: 'POST', body });
  }
}
