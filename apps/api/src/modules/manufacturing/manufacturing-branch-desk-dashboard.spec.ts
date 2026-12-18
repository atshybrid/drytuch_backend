/**
 * Desk dashboard contract — ensures mobile manager home fields are populated.
 * Run: pnpm --filter @gumasta/api test -- manufacturing-branch-desk-dashboard.spec
 */
import { ManufacturingBranchOpsService } from './manufacturing-branch-ops.service';

describe('branchDeskDashboard contract', () => {
  const mockPrisma = {
    manufactureRetailBranch: { findFirst: jest.fn() },
    manufactureRetailBranchStaff: { findMany: jest.fn() },
    manufactureSupplyBill: { findMany: jest.fn() },
    manufactureRetailBranchStockRequest: { findMany: jest.fn(), count: jest.fn() },
    manufactureExpense: { findMany: jest.fn() },
    manufactureAttendancePunch: { findMany: jest.fn() },
    manufactureSupplyBillPayment: { findMany: jest.fn() },
    manufactureCashBookEntry: { findMany: jest.fn() },
  };

  const service = new ManufacturingBranchOpsService(
    mockPrisma as never,
    {} as never,
    {} as never,
    {} as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.manufactureRetailBranch.findFirst.mockResolvedValue({
      id: 'branch-1',
      code: 'ND',
      name: 'nandi Hills',
      warehouseId: 'wh-1',
    });
    mockPrisma.manufactureRetailBranchStaff.findMany.mockResolvedValue([
      { employeeId: 'emp-1' },
      { employeeId: 'emp-2' },
    ]);
    mockPrisma.manufactureSupplyBill.findMany.mockResolvedValue([]);
    mockPrisma.manufactureRetailBranchStockRequest.findMany.mockResolvedValue([]);
    mockPrisma.manufactureRetailBranchStockRequest.count.mockResolvedValue(1);
    mockPrisma.manufactureExpense.findMany.mockResolvedValue([]);
    mockPrisma.manufactureAttendancePunch.findMany.mockResolvedValue([
      { employeeId: 'emp-1', punchType: 'CHECK_IN' },
    ]);
    mockPrisma.manufactureSupplyBillPayment.findMany.mockResolvedValue([]);
    mockPrisma.manufactureCashBookEntry.findMany.mockResolvedValue([]);
    jest.spyOn(service, 'getBranchStock').mockResolvedValue({
      items: [],
      lowItems: [{ productName: 'Rose Petal Honey', variantName: '500 GM' }],
      summary: { lowSkuCount: 1 },
    } as never);
  });

  it('returns glance, chart, attendance, and attention for mobile dashboard', async () => {
    const payload = await service.branchDeskDashboard('tenant-1', 'branch-1');

    expect(payload.displayDate).toBeTruthy();
    expect(payload.glance).toMatchObject({
      todaySales: expect.any(Number),
      billCount: expect.any(Number),
      cashCollected: expect.any(Number),
      stockAlerts: 1,
    });
    expect(payload.salesChart).toHaveLength(7);
    expect(payload.payments).toMatchObject({
      cash: expect.any(Number),
      upi: expect.any(Number),
      card: expect.any(Number),
      others: expect.any(Number),
    });
    expect(payload.attendance).toEqual({ staff: 2, present: 1, absent: 1, late: 0 });
    expect(payload.summary?.pendingStockRequests).toBe(1);
    expect(payload.attention.some((a) => a.id === 'low-stock')).toBe(true);
    expect(payload.attention.some((a) => a.id === 'stock-req-pending')).toBe(true);
  });
});
