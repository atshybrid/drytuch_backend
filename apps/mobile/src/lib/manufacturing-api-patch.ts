import { ApiClient, ManufacturingApi } from '@gumasta/mobile-api';

type PatchedApi = ManufacturingApi & Record<string, unknown>;

/** Ensures desk APIs exist even if @gumasta/mobile-api dist was not rebuilt. */
export function createManufacturingApi(client: ApiClient): ManufacturingApi {
  const api = new ManufacturingApi(client) as PatchedApi;

  if (!api.branchAttendanceGeo) {
    api.branchAttendanceGeo = (branchId: string) =>
      client.request(`/manufacturing/retail-branches/${branchId}/attendance-geo`);
  }

  if (!api.branchAttendanceDesk) {
    api.branchAttendanceDesk = (branchId: string, workDate: string) => {
      const params = new URLSearchParams({ workDate });
      return client.request(`/manufacturing/retail-branches/${branchId}/attendance-desk?${params}`);
    };
  }
  if (!api.branchVoidAttendanceCheckout) {
    api.branchVoidAttendanceCheckout = (
      branchId: string,
      body: { employeeId: string; workDate?: string; reason?: string },
    ) =>
      client.request(`/manufacturing/retail-branches/${branchId}/attendance/void-checkout`, {
        method: 'POST',
        body,
      });
  }
  if (!api.hrmMyEmployee) {
    api.hrmMyEmployee = () => client.request('/manufacturing/hrm/employees/me');
  }
  if (!api.cancelMyLeaveRequest) {
    api.cancelMyLeaveRequest = (requestId: string) =>
      client.request(`/manufacturing/hrm/leave/me/requests/${encodeURIComponent(requestId)}/cancel`, {
        method: 'POST',
      });
  }
  if (!api.hrmAddMyEmployeeDocument) {
    api.hrmAddMyEmployeeDocument = (body: Record<string, unknown>) =>
      client.request('/manufacturing/hrm/employees/me/documents', { method: 'POST', body });
  }
  if (!api.hrmDeleteMyEmployeeDocument) {
    api.hrmDeleteMyEmployeeDocument = (docId: string) =>
      client.request(`/manufacturing/hrm/employees/me/documents/${encodeURIComponent(docId)}`, {
        method: 'DELETE',
      });
  }
  if (!api.hrmGetMyEmployeeDocument) {
    api.hrmGetMyEmployeeDocument = (docId: string) =>
      client.request(`/manufacturing/hrm/employees/me/documents/${encodeURIComponent(docId)}`);
  }
  if (!api.hrmPendingFaceEnrollments) {
    api.hrmPendingFaceEnrollments = () =>
      client.request('/manufacturing/hrm/face/enrollments/pending');
  }
  if (!api.hrmReviewFaceEnrollment) {
    api.hrmReviewFaceEnrollment = (enrollmentId: string, decision: 'APPROVED' | 'REJECTED') =>
      client.request(`/manufacturing/hrm/face/enrollments/${enrollmentId}/review`, {
        method: 'PATCH',
        body: { decision },
      });
  }
  if (!api.hrmMyWorkSites) {
    api.hrmMyWorkSites = () => client.request('/manufacturing/hrm/work-sites/mine');
  }
  if (!api.hrmAttendanceHrVerifyRequest) {
    api.hrmAttendanceHrVerifyRequest = (body: Record<string, unknown>) =>
      client.request<{ requestId?: string; message?: string }>(
        '/manufacturing/hrm/attendance/hr-verify-request',
        { method: 'POST', body },
      );
  }

  if (!api.branchAuditorDeskMe) {
    api.branchAuditorDeskMe = () => client.request('/manufacturing/branch-auditor-desk/me');
  }
  if (!api.branchAuditorStartAudit) {
    api.branchAuditorStartAudit = (branchId: string, body?: Record<string, unknown>) =>
      client.request(`/manufacturing/branch-auditor-desk/branches/${branchId}/audits`, {
        method: 'POST',
        body: body ?? {},
      });
  }
  if (!api.branchAuditorMyAudits) {
    api.branchAuditorMyAudits = () => client.request('/manufacturing/branch-auditor-desk/my-audits');
  }
  if (!api.branchAuditorSaveTravelClaim) {
    api.branchAuditorSaveTravelClaim = (body: Record<string, unknown>) =>
      client.request('/manufacturing/branch-auditor-desk/travel-claims', { method: 'POST', body });
  }
  if (!api.getBranchStockAudit) {
    api.getBranchStockAudit = (auditId: string) =>
      client.request(`/manufacturing/retail-branches/stock-audits/${auditId}`);
  }
  if (!api.updateBranchStockAuditLines) {
    api.updateBranchStockAuditLines = (auditId: string, lines: unknown[]) =>
      client.request(`/manufacturing/retail-branches/stock-audits/${auditId}/lines`, {
        method: 'PUT',
        body: { lines },
      });
  }
  if (!api.submitBranchStockAudit) {
    api.submitBranchStockAudit = (auditId: string) =>
      client.request(`/manufacturing/retail-branches/stock-audits/${auditId}/submit`, { method: 'POST' });
  }
  if (!api.branchAuditorBranchStaff) {
    api.branchAuditorBranchStaff = (branchId: string) =>
      client.request(`/manufacturing/branch-auditor-desk/branches/${branchId}/staff`);
  }
  if (!api.branchAuditorTravelClaims) {
    api.branchAuditorTravelClaims = () => client.request('/manufacturing/branch-auditor-desk/travel-claims');
  }
  if (!api.branchAuditorTravelProofUpload) {
    api.branchAuditorTravelProofUpload = (file: { uri: string; name: string; type: string }) =>
      client.upload('/manufacturing/branch-auditor-desk/travel-claims/proof-upload', 'file', file);
  }
  if (!api.uploadBranchAuditLinePhoto) {
    api.uploadBranchAuditLinePhoto = (
      auditId: string,
      lineId: string,
      file: { uri: string; name: string; type: string },
    ) =>
      client.upload(
        `/manufacturing/retail-branches/stock-audits/${auditId}/lines/${lineId}/photo-upload`,
        'file',
        file,
      );
  }

  if (!api.fieldPartnerCollectContext) {
    api.fieldPartnerCollectContext = (partnerId: string) =>
      client.request(`/manufacturing/field-desk/partners/${encodeURIComponent(partnerId)}/collect-context`);
  }

  if (!api.productionBatches) {
    api.productionBatches = (status?: string) =>
      client.request(
        `/manufacturing/batches${status ? `?status=${encodeURIComponent(status)}` : ''}`,
      );
  }
  if (!api.printFgLabelThermal) {
    api.printFgLabelThermal = (body: Record<string, unknown>) =>
      client.request('/manufacturing/labels/thermal/print', { method: 'POST', body });
  }
  if (!api.testFgLabelPrinter) {
    api.testFgLabelPrinter = (body: Record<string, unknown>) =>
      client.request('/manufacturing/labels/thermal/test', { method: 'POST', body });
  }
  if (!api.listRetailSaleReturns) {
    api.listRetailSaleReturns = (retailBranchId: string, status?: string) => {
      const q = status ? `?status=${encodeURIComponent(status)}` : '';
      return client.request(`/manufacturing/retail-branches/${retailBranchId}/sale-returns${q}`);
    };
  }
  if (!api.searchRetailBillsForReturn) {
    api.searchRetailBillsForReturn = (
      retailBranchId: string,
      params?: { phone?: string; billNo?: string; query?: string; limit?: number },
    ) => {
      const q = new URLSearchParams();
      if (params?.phone) q.set('phone', params.phone);
      if (params?.billNo) q.set('billNo', params.billNo);
      if (params?.query) q.set('q', params.query);
      if (params?.limit) q.set('limit', String(params.limit));
      const suffix = q.toString() ? `?${q}` : '';
      return client.request(
        `/manufacturing/retail-branches/${retailBranchId}/sales/bills-for-return${suffix}`,
      );
    };
  }
  if (!api.createRetailSaleReturn) {
    api.createRetailSaleReturn = (billId: string, body: Record<string, unknown>) =>
      client.request(`/manufacturing/sales/bills/${billId}/returns`, {
        method: 'POST',
        body,
      });
  }
  if (!api.approveRetailSaleReturn) {
    api.approveRetailSaleReturn = (
      returnId: string,
      body: { refundMode: string; refundRef?: string; notes?: string },
    ) =>
      client.request(`/manufacturing/sale-returns/${encodeURIComponent(returnId)}/approve-refund`, {
        method: 'POST',
        body,
      });
  }
  if (!api.rejectRetailSaleReturn) {
    api.rejectRetailSaleReturn = (returnId: string, rejectionReason: string) =>
      client.request(`/manufacturing/sale-returns/${encodeURIComponent(returnId)}/reject`, {
        method: 'POST',
        body: { rejectionReason },
      });
  }

  Object.assign(api, {
    tradeDepotDeskMe: () => client.request('/manufacturing/trade-depot-desk/me'),
    tradeDepotDeskStock: () => client.request('/manufacturing/trade-depot-desk/stock'),
    tradeDepotDeskTransfers: (status?: string) => {
      const q = status ? `?status=${encodeURIComponent(status)}` : '';
      return client.request(`/manufacturing/trade-depot-desk/transfers${q}`);
    },
    tradeDepotDeskInterCompanyOrders: () =>
      client.request('/manufacturing/trade-depot-desk/inter-company/purchase-orders'),
    tradeDepotDeskCreateInterCompanyPo: (body: {
      lines: Array<{ variantId: string; productName: string; quantity: number; rate?: number }>;
      notes?: string;
    }) =>
      client.request('/manufacturing/trade-depot-desk/inter-company/purchase-orders', {
        method: 'POST',
        body,
      }),
    tradeDepotDeskIcPoReceiveContext: (poId: string) =>
      client.request(
        `/manufacturing/trade-depot-desk/inter-company/purchase-orders/${encodeURIComponent(poId)}/receive-context`,
      ),
    tradeDepotDeskReceiveIcPo: (
      poId: string,
      body: {
        lines: Array<{
          variantId: string;
          receivedQty: number;
          damageQty?: number;
          damageNote?: string;
        }>;
        notes?: string;
      },
    ) =>
      client.request(
        `/manufacturing/trade-depot-desk/inter-company/purchase-orders/${encodeURIComponent(poId)}/receive`,
        { method: 'POST', body },
      ),
    tradeDepotDeskPurchasePayables: () =>
      client.request('/manufacturing/trade-depot-desk/purchase-payables'),
    tradeDepotDeskBranchStockOverview: () =>
      client.request('/manufacturing/trade-depot-desk/branch-stock-overview'),
    tradeDepotDeskOutletStock: (retailBranchId: string) =>
      client.request(
        `/manufacturing/trade-depot-desk/outlets/${encodeURIComponent(retailBranchId)}/stock`,
      ),
    tradeDepotDeskBranchStockRequests: (status?: string) => {
      const q = status ? `?status=${encodeURIComponent(status)}` : '';
      return client.request(`/manufacturing/trade-depot-desk/branch-stock-requests${q}`);
    },
    tradeDepotDeskApproveBranchStockRequest: (requestId: string, body?: Record<string, unknown>) =>
      client.request(`/manufacturing/trade-depot-desk/branch-stock-requests/${requestId}/approve`, {
        method: 'POST',
        body: body ?? {},
      }),
    tradeDepotDeskDispatchBranchStockRequest: (requestId: string) =>
      client.request(`/manufacturing/trade-depot-desk/branch-stock-requests/${requestId}/dispatch-from-depot`, {
        method: 'POST',
        body: {},
      }),
    tradeDepotDeskGatePasses: () => client.request('/manufacturing/trade-depot-desk/gate-passes'),
    tradeDepotDeskScanGate: (body: { qrToken: string }) =>
      client.request('/manufacturing/trade-depot-desk/gate/scan', { method: 'POST', body }),
    tradeDepotDeskApproveGatePass: (passId: string, body?: Record<string, unknown>) =>
      client.request(`/manufacturing/trade-depot-desk/gate-passes/${passId}/approve`, {
        method: 'POST',
        body: body ?? {},
      }),
    tradeDepotDeskRejectBranchStockRequest: (requestId: string, reason: string) =>
      client.request(`/manufacturing/trade-depot-desk/branch-stock-requests/${requestId}/reject`, {
        method: 'POST',
        body: { reason },
      }),
    tradeDepotDeskBranchStockReturns: (status?: string) => {
      const q = status ? `?status=${encodeURIComponent(status)}` : '';
      return client.request(`/manufacturing/trade-depot-desk/branch-stock-returns${q}`);
    },
    tradeDepotDeskApproveBranchStockReturn: (returnId: string) =>
      client.request(`/manufacturing/trade-depot-desk/branch-stock-returns/${returnId}/approve`, {
        method: 'POST',
        body: {},
      }),
    tradeDepotDeskRejectBranchStockReturn: (returnId: string, reason: string) =>
      client.request(`/manufacturing/trade-depot-desk/branch-stock-returns/${returnId}/reject`, {
        method: 'POST',
        body: { reason },
      }),
    fleetListOdometerLogs: (params?: {
      retailBranchId?: string;
      vehicleId?: string;
      status?: string;
      from?: string;
      to?: string;
    }) => {
      const q = new URLSearchParams();
      if (params?.retailBranchId) q.set('retailBranchId', params.retailBranchId);
      if (params?.vehicleId) q.set('vehicleId', params.vehicleId);
      if (params?.status) q.set('status', params.status);
      if (params?.from) q.set('from', params.from);
      if (params?.to) q.set('to', params.to);
      const suffix = q.toString() ? `?${q}` : '';
      return client.request(`/manufacturing/fleet/odometer-logs${suffix}`);
    },
    listBranchStockReturns: (branchId?: string, status?: string) => {
      const q = new URLSearchParams();
      if (branchId) q.set('branchId', branchId);
      if (status) q.set('status', status);
      const suffix = q.toString() ? `?${q}` : '';
      return client.request(`/manufacturing/retail-branches/stock-returns${suffix}`);
    },
    createBranchStockReturn: (
      branchId: string,
      body: {
        lines: Array<{ variantId: string; productName?: string; variantName?: string; quantity: number }>;
        notes?: string;
      },
    ) =>
      client.request(`/manufacturing/retail-branches/${branchId}/stock-returns`, {
        method: 'POST',
        body,
      }),
    tradeDepotDeskExpenses: (params?: { from?: string; to?: string; status?: string }) => {
      const q = new URLSearchParams();
      if (params?.from) q.set('from', params.from);
      if (params?.to) q.set('to', params.to);
      if (params?.status) q.set('status', params.status);
      const suffix = q.toString() ? `?${q}` : '';
      return client.request(`/manufacturing/trade-depot-desk/expenses${suffix}`);
    },
    tradeDepotDeskOpsMonitor: () => client.request('/manufacturing/trade-depot-desk/ops-monitor'),
    tradeDepotDeskReviewOdometerLog: (
      logId: string,
      body: { action: 'approve' | 'reject'; reviewNote?: string; correctedOdometerKm?: number },
    ) =>
      client.request(`/manufacturing/trade-depot-desk/odometer-logs/${logId}/review`, {
        method: 'POST',
        body,
      }),
    createBranchStockReturnTransfer: (
      branchId: string,
      body: { lines: Array<{ variantId: string; quantity: number }>; notes?: string },
    ) =>
      client.request(`/manufacturing/retail-branches/${branchId}/stock-return-transfer`, {
        method: 'POST',
        body,
      }),
  });

  if (!api.listExpenses) {
    api.listExpenses = (params?: {
      from?: string;
      to?: string;
      category?: string;
      status?: string;
      retailBranchId?: string;
      legalEntityId?: string;
      search?: string;
    }) => {
      const q = new URLSearchParams();
      if (params?.from) q.set('from', params.from);
      if (params?.to) q.set('to', params.to);
      if (params?.category) q.set('category', params.category);
      if (params?.status) q.set('status', params.status);
      if (params?.retailBranchId) q.set('retailBranchId', params.retailBranchId);
      if (params?.legalEntityId) q.set('legalEntityId', params.legalEntityId);
      if (params?.search) q.set('search', params.search);
      const suffix = q.toString() ? `?${q}` : '';
      return client.request(`/manufacturing/expenses${suffix}`);
    };
  }
  if (!api.listLegalEntities) {
    api.listLegalEntities = () => client.request('/manufacturing/org/legal-entities');
  }

  // Dist may still set branchId=undefined → server treats as invalid branch; omit when loading all branches.
  api.listRetailBranchStockRequests = (params?: { branchId?: string; status?: string }) => {
    const q = new URLSearchParams();
    if (params?.branchId) q.set('branchId', params.branchId);
    if (params?.status) q.set('status', params.status);
    const suffix = q.toString() ? `?${q}` : '';
    return client.request(`/manufacturing/retail-branches/stock-requests${suffix}`);
  };

  api.listInterCompanyPurchaseOrders = (params?: {
    role?: 'buyer' | 'seller' | 'all';
    status?: string;
    legalEntityId?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.role) q.set('role', params.role);
    if (params?.status) q.set('status', params.status);
    if (params?.legalEntityId) q.set('legalEntityId', params.legalEntityId);
    const suffix = q.toString() ? `?${q}` : '';
    return client.request(`/manufacturing/org/inter-company/purchase-orders${suffix}`);
  };

  api.retailBranchSalesReport = (
    branchId?: string,
    params?: { from?: string; to?: string; mineOnly?: boolean; createdBy?: string },
  ) => {
    const q = new URLSearchParams();
    if (branchId) q.set('branchId', branchId);
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    if (params?.mineOnly) q.set('mineOnly', 'true');
    if (params?.createdBy) q.set('createdBy', params.createdBy);
    return client.request(`/manufacturing/retail-branches/reports/sales?${q}`);
  };

  if (!api.agentVoiceTranscribe) {
    api.agentVoiceTranscribe = (body: { audioBase64: string; mimeType?: string }) =>
      client.request('/manufacturing/agent/voice-transcribe', { method: 'POST', body });
  }

  if (!api.agentAskVoice) {
    api.agentAskVoice = (
      file: { uri: string; name: string; type: string },
      params?: { legalEntityId?: string; language?: 'te' | 'en' | 'hi' | 'auto' },
    ) => {
      const q = new URLSearchParams();
      if (params?.legalEntityId) q.set('legalEntityId', params.legalEntityId);
      if (params?.language) q.set('language', params.language);
      const suffix = q.toString() ? `?${q}` : '';
      return client.upload(`/manufacturing/agent/ask-voice${suffix}`, 'file', file);
    };
  }

  api.catalogVariantDisplay = (variantIds: string[]) => {
    if (!variantIds.length) {
      return Promise.resolve({ data: { variants: [] } });
    }
    const q = new URLSearchParams();
    q.set('ids', variantIds.join(','));
    return client.request(`/manufacturing/catalog/variant-display?${q}`);
  };

  if (!api.getPaymentCollectDesk) {
    api.getPaymentCollectDesk = () =>
      client.request<{
        upiDynamicQrEnabled?: boolean;
        cashfreeConfigured?: boolean;
        razorpayCheckoutEnabled?: boolean;
        upiDynamicQrSetting?: boolean;
      }>('/manufacturing/finance/payment-collect/desk');
  }

  if (!api.createRazorpayCollectOrder) {
    api.createRazorpayCollectOrder = (body: {
      retailBranchId: string;
      amountInr: number;
      customerMobile?: string;
      customerName?: string;
    }) =>
      client.request('/manufacturing/finance/payment-collect/razorpay/create-order', {
        method: 'POST',
        body,
      });
  }

  if (!api.verifyRazorpayCollect) {
    api.verifyRazorpayCollect = (body: {
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    }) =>
      client.request('/manufacturing/finance/payment-collect/razorpay/verify', {
        method: 'POST',
        body,
      });
  }

  if (!api.getRazorpayCollectOrderStatus) {
    api.getRazorpayCollectOrderStatus = (
      orderId: string,
      opts?: { paymentLinkId?: string; qrId?: string },
    ) => {
      const params = new URLSearchParams();
      if (opts?.paymentLinkId) params.set('paymentLinkId', opts.paymentLinkId);
      if (opts?.qrId) params.set('qrId', opts.qrId);
      const q = params.toString() ? `?${params.toString()}` : '';
      return client.request(
        `/manufacturing/finance/payment-collect/razorpay/orders/${encodeURIComponent(orderId)}${q}`,
      );
    };
  }

  if (!api.createRetailCashfreeUpiQr) {
    api.createRetailCashfreeUpiQr = (body: {
      retailBranchId: string;
      amountInr: number;
      customerMobile?: string;
      customerName?: string;
    }) =>
      client.request('/manufacturing/finance/payment-collect/cashfree/retail-upi-qr', {
        method: 'POST',
        body,
      });
  }

  if (!api.getCashfreeOrderStatus) {
    api.getCashfreeOrderStatus = (orderId: string, legalEntityId?: string) => {
      const q = legalEntityId ? `?legalEntityId=${encodeURIComponent(legalEntityId)}` : '';
      return client.request(
        `/manufacturing/finance/payment-collect/cashfree/orders/${encodeURIComponent(orderId)}${q}`,
      );
    };
  }

  if (!api.branchOpsUploadLogPhoto) {
    api.branchOpsUploadLogPhoto = (file: { uri: string; name: string; type: string }) =>
      client.upload<{ url?: string; fileName?: string }>(
        '/manufacturing/branch-ops/logs/photos',
        'file',
        file,
      );
  }

  if (!api.listMyRetailDiscountCodes) {
    api.listMyRetailDiscountCodes = (
      branchId: string,
      query?: { partnerId?: string; customerMobile?: string; walkIn?: boolean },
    ) => {
      const q = new URLSearchParams();
      if (query?.partnerId) q.set('partnerId', query.partnerId);
      if (query?.customerMobile) q.set('customerMobile', query.customerMobile);
      if (query?.walkIn) q.set('walkIn', '1');
      const qs = q.toString();
      return client.request<{
        codes?: Array<Record<string, unknown>>;
        staffDiscountRequiresCustomer?: boolean;
      }>(`/manufacturing/retail-branches/${branchId}/discount-codes/mine${qs ? `?${qs}` : ''}`);
    };
  }

  api.hrmEmployees = (params?: Record<string, unknown>) => {
    const q = new URLSearchParams();
    if (params?.activeOnly === false) q.set('activeOnly', 'false');
    else q.set('activeOnly', 'true');
    if (params?.workforceScope) q.set('workforceScope', String(params.workforceScope));
    if (params?.retailBranchId) q.set('retailBranchId', String(params.retailBranchId));
    if (params?.departmentId) q.set('departmentId', String(params.departmentId));
    if (params?.legalEntityId) q.set('legalEntityId', String(params.legalEntityId));
    if (params?.workPlacement) q.set('workPlacement', String(params.workPlacement));
    if (params?.employeeType) q.set('employeeType', String(params.employeeType));
    if (params?.fieldOnly === true) q.set('fieldOnly', 'true');
    const suffix = q.toString() ? `?${q}` : '';
    return client.request(`/manufacturing/hrm/employees${suffix}`);
  };
  if (!api.hrmGetEmployee) {
    api.hrmGetEmployee = (id: string) => client.request(`/manufacturing/hrm/employees/${encodeURIComponent(id)}`);
  }
  if (!api.hrmAttendance) {
    api.hrmAttendance = (from: string, to: string, params?: { retailBranchId?: string }) => {
      const q = new URLSearchParams({ from, to });
      if (params?.retailBranchId) q.set('retailBranchId', params.retailBranchId);
      return client.request(`/manufacturing/hrm/attendance?${q}`);
    };
  }
  if (!api.hrmPayrollRuns) {
    api.hrmPayrollRuns = () => client.request('/manufacturing/hrm/payroll/runs');
  }
  if (!api.hrmPayrollRun) {
    api.hrmPayrollRun = (id: string) =>
      client.request(`/manufacturing/hrm/payroll/runs/${encodeURIComponent(id)}`);
  }
  if (!api.hrmUpdatePayrollRunStatus) {
    api.hrmUpdatePayrollRunStatus = (id: string, status: 'APPROVED' | 'PAID') =>
      client.request(`/manufacturing/hrm/payroll/runs/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: { status },
      });
  }
  if (!api.hrmUpdatePayrollLine) {
    api.hrmUpdatePayrollLine = (runId: string, lineId: string, body: Record<string, unknown>) =>
      client.request(
        `/manufacturing/hrm/payroll/runs/${encodeURIComponent(runId)}/lines/${encodeURIComponent(lineId)}`,
        { method: 'PATCH', body },
      );
  }
  if (!api.hrmDepartments) {
    api.hrmDepartments = (activeOnly = true) =>
      client.request(`/manufacturing/hrm/departments?activeOnly=${activeOnly}`);
  }
  if (!api.hrmSaveDepartment) {
    api.hrmSaveDepartment = (body: Record<string, unknown>, id?: string) =>
      id
        ? client.request(`/manufacturing/hrm/departments/${encodeURIComponent(id)}`, { method: 'PUT', body })
        : client.request('/manufacturing/hrm/departments', { method: 'POST', body });
  }
  if (!api.hrmDeleteDepartment) {
    api.hrmDeleteDepartment = (id: string) =>
      client.request(`/manufacturing/hrm/departments/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }
  if (!api.hrmShifts) {
    api.hrmShifts = (activeOnly = true) =>
      client.request(`/manufacturing/hrm/shifts?activeOnly=${activeOnly}`);
  }
  if (!api.hrmSaveShift) {
    api.hrmSaveShift = (body: Record<string, unknown>, id?: string) =>
      id
        ? client.request(`/manufacturing/hrm/shifts/${encodeURIComponent(id)}`, { method: 'PUT', body })
        : client.request('/manufacturing/hrm/shifts', { method: 'POST', body });
  }
  if (!api.hrmDeleteShift) {
    api.hrmDeleteShift = (id: string) =>
      client.request(`/manufacturing/hrm/shifts/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }
  if (!api.hrmEmployeeMovements) {
    api.hrmEmployeeMovements = (status?: string) => {
      const q = status ? `?status=${encodeURIComponent(status)}` : '';
      return client.request(`/manufacturing/hrm/employee-movements${q}`);
    };
  }
  if (!api.hrmPendingBranchStaff) {
    api.hrmPendingBranchStaff = (branchId?: string) => {
      const q = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';
      return client.request(`/manufacturing/retail-branches/staff/pending${q}`);
    };
  }
  if (!api.hrmAttendanceCorrections) {
    api.hrmAttendanceCorrections = (status?: string) => {
      const q = status ? `?status=${encodeURIComponent(status)}` : '';
      return client.request(`/manufacturing/hrm/attendance/corrections${q}`);
    };
  }
  if (!api.hrmAttendanceFlags) {
    api.hrmAttendanceFlags = (reviewed?: boolean) => {
      const q = reviewed === false ? '?reviewed=false' : reviewed === true ? '?reviewed=true' : '';
      return client.request(`/manufacturing/hrm/attendance/flags${q}`);
    };
  }

  if (!api.hrmEmployeeLetter) {
    api.hrmEmployeeLetter = (employeeId: string, letterType: 'offer' | 'appointment', retailBranchId?: string) => {
      const q = retailBranchId ? `?retailBranchId=${encodeURIComponent(retailBranchId)}` : '';
      return client.request(`/manufacturing/hrm/employees/${encodeURIComponent(employeeId)}/letters/${letterType}${q}`);
    };
  }
  if (!api.hrmPatchEmployeeLetter) {
    api.hrmPatchEmployeeLetter = (
      employeeId: string,
      letterType: 'offer' | 'appointment',
      overrides: Record<string, unknown>,
    ) =>
      client.request(`/manufacturing/hrm/employees/${encodeURIComponent(employeeId)}/letters/${letterType}`, {
        method: 'PATCH',
        body: { overrides },
      });
  }

  return api as ManufacturingApi;
}
