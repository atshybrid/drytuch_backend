import {
  BadRequestException,
  ForbiddenException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  ManufactureFaceEnrollmentStatus,
  ManufactureRetailCounterSessionStatus,
  ManufacturePaymentApprovalStatus,
  ManufactureRetailSaleReturnStatus,
  ManufactureSupplyBillStatus,
} from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ManufacturingBranchService } from './manufacturing-branch.service';
import {
  addIstCalendarDays,
  businessDateFromDb,
  dbDateFromIstCalendar,
  istCalendarDate,
  parseIstCalendarDate,
  retailSaleCalendarDay,
} from './manufacturing-date.util';
import {
  encodeCounterHandoverSettlementNotes,
  listActiveBranchManagers,
  parseCounterHandoverManagerEmployeeId,
  resolveHandoverManagerEmployeeId,
} from './manufacturing-branch-handover.util';
import { round2 } from './manufacturing-branch-incentive.util';
import type {
  ApproveRetailBranchCounterSettlementDto,
  CloseRetailBranchCounterDto,
  OpenRetailBranchCounterDto,
} from './dto/manufacturing.dto';
import { ManufacturingTreasuryService } from './manufacturing-treasury.service';

export type BranchCounterBillingStatus =
  | 'NOT_OPENED'
  | 'OPEN'
  | 'OPEN_STALE'
  | 'CLOSED_PENDING'
  | 'CLOSED';

/** Single next step for counter desk UI (mobile / web). */
export type BranchCounterDeskAction =
  | 'OPEN_COUNTER'
  | 'CLOSE_HANDOVER'
  | 'WAIT_MANAGER_APPROVAL'
  | 'BILL'
  | 'MANAGER_BILL';

@Injectable()
export class ManufacturingBranchCounterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly branches: ManufacturingBranchService,
    @Optional()
    @Inject(forwardRef(() => ManufacturingTreasuryService))
    private readonly treasury?: ManufacturingTreasuryService,
  ) {}

  private hasPerm(permissions: string[] | undefined, code: string) {
    const p = permissions ?? [];
    return p.includes(code) || p.includes('manufacture.manage');
  }

  private isManager(permissions?: string[]) {
    return this.hasPerm(permissions, 'manufacture.branch.manage');
  }

  resolvePermissions(permissions?: string[]) {
    const manager = this.isManager(permissions);
    const canSales =
      manager ||
      this.hasPerm(permissions, 'manufacture.branch.sales') ||
      this.hasPerm(permissions, 'manufacture.sales.create');
    return {
      mustOpenCounterToBill: canSales && !manager,
      canOpenCounter: canSales,
      canCloseCounter: canSales,
      canBillWithoutCounterOpen: manager,
      canApproveCounterSettlement: manager,
    };
  }

  private mapSession(
    row: {
      id: string;
      retailBranchId: string;
      businessDate: Date;
      operatorUserId: string;
      status: ManufactureRetailCounterSessionStatus;
      openingCash: unknown;
      openedAt: Date | null;
    },
    employeeName: string,
  ) {
    const businessDate = businessDateFromDb(row.businessDate);
    const runningMinutes =
      row.openedAt && row.status === 'OPEN'
        ? Math.max(0, Math.floor((Date.now() - row.openedAt.getTime()) / 60_000))
        : undefined;
    return {
      id: row.id,
      retailBranchId: row.retailBranchId,
      employeeUserId: row.operatorUserId,
      employeeName,
      businessDate,
      status: row.status,
      openedAt: row.openedAt?.toISOString() ?? null,
      openingCash: Number(row.openingCash),
      runningMinutes,
    };
  }

  private async operatorName(tenantId: string, userId: string) {
    const u = await this.prisma.user.findFirst({
      where: { id: userId, tenantId },
      select: { firstName: true, lastName: true },
    });
    if (!u) return 'Staff';
    return `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || 'Staff';
  }

  private dayRange(dateStr: string) {
    const start = parseIstCalendarDate(dateStr);
    const end = parseIstCalendarDate(addIstCalendarDays(dateStr, 1));
    return { start, end };
  }

  async computeShiftTotals(
    tenantId: string,
    retailBranchId: string,
    operatorUserId: string,
    businessDateStr: string,
    openingCash: number,
    opts?: { sessionOpenedAt?: Date | null },
  ) {
    const day = businessDateStr.slice(0, 10);
    const prevDay = addIstCalendarDays(day, -1);
    const nextDay = addIstCalendarDays(day, 1);
    const rangeStart = parseIstCalendarDate(prevDay);
    const rangeEnd = parseIstCalendarDate(addIstCalendarDays(nextDay, 1));
    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId,
        retailBranchId,
        createdBy: operatorUserId,
        status: { not: ManufactureSupplyBillStatus.CANCELLED },
        createdAt: { gte: rangeStart, lt: rangeEnd },
      },
      select: {
        paymentMode: true,
        grandTotal: true,
        status: true,
        billDate: true,
        createdAt: true,
        payments: { select: { amount: true, paymentMode: true } },
      },
    });

    let cashSales = 0;
    let upiSales = 0;
    let cardSales = 0;
    let otherSales = 0;
    let returns = 0;
    let billCount = 0;
    for (const b of bills) {
      const saleDay = retailSaleCalendarDay(b.billDate, b.createdAt);
      if (saleDay !== day) continue;
      if (opts?.sessionOpenedAt && b.createdAt < opts.sessionOpenedAt) continue;

      const total = Number(b.grandTotal);
      if (total < 0 || String(b.status).includes('RETURN')) {
        returns += Math.abs(total);
        continue;
      }
      const payRows = b.payments?.filter((p) => Number(p.amount) > 0) ?? [];
      if (payRows.length > 0) {
        for (const p of payRows) {
          const amt = Number(p.amount);
          const mode = String(p.paymentMode ?? '').toUpperCase();
          if (mode === 'CASH') cashSales += amt;
          else if (mode === 'UPI') upiSales += amt;
          else if (mode === 'BANK') cardSales += amt;
          else otherSales += amt;
        }
        billCount += 1;
        continue;
      }
      const mode = String(b.paymentMode).toUpperCase();
      if (mode === 'SPLIT') {
        otherSales += total;
        continue;
      }
      if (mode === 'CASH') cashSales += total;
      else if (mode === 'UPI') upiSales += total;
      else if (mode === 'BANK') cardSales += total;
      else otherSales += total;
      billCount += 1;
    }

    const { start, end } = this.dayRange(day);
    const expenses = await this.prisma.manufactureExpense.findMany({
      where: {
        tenantId,
        retailBranchId,
        createdBy: operatorUserId,
        expenseDate: { gte: start, lt: end },
        approvalStatus: { not: ManufacturePaymentApprovalStatus.REJECTED },
      },
      select: { amount: true, paidVia: true },
    });
    const cashExpenses = expenses
      .filter((e) => String(e.paidVia ?? '').toUpperCase() === 'CASH')
      .reduce((s, e) => s + Number(e.amount), 0);

    const refundedReturns = await this.prisma.manufactureRetailSaleReturn.findMany({
      where: {
        tenantId,
        retailBranchId,
        status: ManufactureRetailSaleReturnStatus.REFUNDED,
        refundedAt: { gte: rangeStart, lt: rangeEnd },
        supplyBill: { createdBy: operatorUserId },
      },
      select: {
        id: true,
        returnNo: true,
        refundTotal: true,
        refundMode: true,
        refundedAt: true,
        supplyBill: { select: { billNo: true } },
      },
      orderBy: { refundedAt: 'desc' },
      take: 50,
    });

    let saleReturnCashRefunds = 0;
    const saleReturnRefunds: Array<{
      id: string;
      returnNo: string;
      billNo: string;
      refundTotal: number;
      refundMode: string;
      refundedAt: string;
    }> = [];
    for (const r of refundedReturns) {
      const refundDay = r.refundedAt ? istCalendarDate(r.refundedAt) : null;
      if (refundDay !== day) continue;
      const amt = Number(r.refundTotal);
      const mode = String(r.refundMode ?? 'CASH').toUpperCase();
      saleReturnRefunds.push({
        id: r.id,
        returnNo: r.returnNo,
        billNo: r.supplyBill?.billNo ?? '—',
        refundTotal: round2(amt),
        refundMode: mode,
        refundedAt: r.refundedAt?.toISOString() ?? '',
      });
      if (mode === 'CASH') {
        saleReturnCashRefunds += amt;
        returns += amt;
      }
    }

    const totalSales = round2(cashSales + upiSales + cardSales + otherSales);
    const expectedCashInDrawer = round2(openingCash + cashSales - cashExpenses - returns);
    return {
      cashSales: round2(cashSales),
      upiSales: round2(upiSales),
      cardSales: round2(cardSales),
      otherSales: round2(otherSales),
      totalSales,
      billCount,
      cashExpenses: round2(cashExpenses),
      returns: round2(returns),
      saleReturnCashRefunds: round2(saleReturnCashRefunds),
      saleReturnRefunds,
      expectedCashInDrawer,
      netHandoverCash: expectedCashInDrawer,
    };
  }

  private async isQuietOpenSession(
    tenantId: string,
    retailBranchId: string,
    operatorUserId: string,
    session: { businessDate: Date; openingCash: unknown },
  ) {
    const businessDateStr = istCalendarDate(session.businessDate);
    const openingCash = Number(session.openingCash);
    const totals = await this.computeShiftTotals(
      tenantId,
      retailBranchId,
      operatorUserId,
      businessDateStr,
      openingCash,
    );
    return (
      totals.billCount === 0 &&
      totals.totalSales === 0 &&
      totals.cashExpenses === 0
    );
  }

  /** Auto-approve close when shift had no sales/expenses (drawer = opening cash). */
  private async tryAutoCloseQuietOpenSession(
    tenantId: string,
    retailBranchId: string,
    operatorUserId: string,
    session: {
      id: string;
      businessDate: Date;
      openingCash: unknown;
    },
    settlementNotes: string,
  ): Promise<boolean> {
    const quiet = await this.isQuietOpenSession(
      tenantId,
      retailBranchId,
      operatorUserId,
      session,
    );
    if (!quiet) return false;

    const businessDateStr = istCalendarDate(session.businessDate);
    const openingCash = Number(session.openingCash);
    const totals = await this.computeShiftTotals(
      tenantId,
      retailBranchId,
      operatorUserId,
      businessDateStr,
      openingCash,
    );
    const expectedCash = totals.expectedCashInDrawer;
    const rollNow = new Date();
    await this.prisma.manufactureRetailBranchCounterSession.update({
      where: { id: session.id },
      data: {
        status: ManufactureRetailCounterSessionStatus.APPROVED,
        closedAt: rollNow,
        closedBy: operatorUserId,
        expectedCash,
        actualCash: expectedCash,
        cashVariance: 0,
        settlementNotes,
        approvedBy: operatorUserId,
        approvedAt: rollNow,
      },
    });
    return true;
  }

  private istMinutesNow(): number {
    const parts = new Date()
      .toLocaleString('en-GB', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
      .split(':');
    return Number(parts[0]) * 60 + Number(parts[1]);
  }

  /** IST end of retail calendar day for auto-close (11:59 PM — not branchWorkEnd). */
  private static readonly CALENDAR_DAY_END_IST_MINUTES = 23 * 60 + 59;

  /**
   * True when the session business date may be auto-closed:
   * prior IST calendar day, or same day at/after 11:59 PM IST.
   */
  private shouldForceCounterHygiene(businessDateStr: string): boolean {
    const today = istCalendarDate();
    if (businessDateStr < today) return true;
    if (businessDateStr > today) return false;
    return this.istMinutesNow() >= ManufacturingBranchCounterService.CALENDAR_DAY_END_IST_MINUTES;
  }

  /** One biller → at most one CLOSED_PENDING; older backlog should not grow via auto-close. */
  private async oldestPendingHandover(
    tenantId: string,
    retailBranchId: string,
    operatorUserId: string,
  ): Promise<{ id: string; businessDate: string } | null> {
    const row = await this.prisma.manufactureRetailBranchCounterSession.findFirst({
      where: {
        tenantId,
        retailBranchId,
        operatorUserId,
        status: ManufactureRetailCounterSessionStatus.CLOSED_PENDING,
      },
      orderBy: { businessDate: 'asc' },
      select: { id: true, businessDate: true },
    });
    if (!row) return null;
    return { id: row.id, businessDate: istCalendarDate(row.businessDate) };
  }

  private async flagCounterNegligence(
    tenantId: string,
    operatorUserId: string,
    message: string,
    sessionId: string,
  ) {
    const emp = await this.prisma.manufactureEmployee.findFirst({
      where: { tenantId, userId: operatorUserId },
      select: { id: true },
    });
    if (!emp) return;
    await this.prisma.manufactureAttendanceFlag.create({
      data: {
        tenantId,
        employeeId: emp.id,
        flagType: 'COUNTER_LEFT_OPEN',
        severity: 'HIGH',
        message: message.slice(0, 500),
        metadata: { sessionId, negligence: true },
      },
    });
  }

  private async forceCloseOpenSessionForHygiene(
    tenantId: string,
    retailBranchId: string,
    operatorUserId: string,
    session: { id: string; businessDate: Date; openingCash: unknown; openedAt: Date | null },
    settlementNotes: string,
  ): Promise<boolean> {
    if (!session.openedAt) {
      return false;
    }
    const quiet = await this.isQuietOpenSession(
      tenantId,
      retailBranchId,
      operatorUserId,
      session,
    );
    if (quiet) {
      return this.tryAutoCloseQuietOpenSession(
        tenantId,
        retailBranchId,
        operatorUserId,
        session,
        settlementNotes,
      );
    }
    const businessDateStr = istCalendarDate(session.businessDate);
    const alreadyPending = await this.oldestPendingHandover(
      tenantId,
      retailBranchId,
      operatorUserId,
    );
    if (alreadyPending) {
      await this.flagCounterNegligence(
        tenantId,
        operatorUserId,
        `Counter still open for ${businessDateStr} — approve handover for ${alreadyPending.businessDate} first (no second pending queue).`,
        session.id,
      );
      return false;
    }
    const openingCash = Number(session.openingCash);
    const totals = await this.computeShiftTotals(
      tenantId,
      retailBranchId,
      operatorUserId,
      businessDateStr,
      openingCash,
    );
    const expectedCash = totals.expectedCashInDrawer;
    const now = new Date();
    await this.prisma.manufactureRetailBranchCounterSession.update({
      where: { id: session.id },
      data: {
        status: ManufactureRetailCounterSessionStatus.CLOSED_PENDING,
        closedAt: now,
        closedBy: operatorUserId,
        expectedCash,
        actualCash: expectedCash,
        cashVariance: 0,
        settlementNotes: settlementNotes.slice(0, 500),
      },
    });
    await this.flagCounterNegligence(
      tenantId,
      operatorUserId,
      `Counter auto-closed: ${settlementNotes}`,
      session.id,
    );
    return true;
  }

  /**
   * Auto-close only for counters opened in the app (`openedAt` set), after the IST calendar day
   * ends (11:59 PM) or on a later calendar day. Does not run mid-shift while drawer is in use.
   */
  private async applyCounterHygieneSessions(
    tenantId: string,
    retailBranchId: string,
    operatorUserId?: string,
  ) {
    const openSessions = await this.prisma.manufactureRetailBranchCounterSession.findMany({
      where: {
        tenantId,
        retailBranchId,
        status: ManufactureRetailCounterSessionStatus.OPEN,
        openedAt: { not: null },
        ...(operatorUserId ? { operatorUserId } : {}),
      },
      orderBy: { businessDate: 'asc' },
    });
    const today = istCalendarDate();
    for (const session of openSessions) {
      const businessDateStr = businessDateFromDb(session.businessDate);
      if (
        session.openedAt &&
        Date.now() - session.openedAt.getTime() < 30 * 60_000
      ) {
        continue;
      }
      if (!this.shouldForceCounterHygiene(businessDateStr)) continue;
      const note =
        businessDateStr < today
          ? 'Auto-closed: prior calendar day ended without handover (negligence flagged for HR).'
          : 'Auto-closed: calendar day ended (11:59 PM IST) without handover (negligence flagged).';
      await this.forceCloseOpenSessionForHygiene(
        tenantId,
        retailBranchId,
        session.operatorUserId,
        session,
        note,
      );
    }
  }

  /** Manager cash desk — all billers at branch. */
  async applyCounterHygieneForBranch(tenantId: string, retailBranchId: string) {
    await this.applyCounterHygieneSessions(tenantId, retailBranchId);
  }

  /** Biller counter/today — only this operator (no side-effect on teammates). */
  private async applyCounterHygieneForOperator(
    tenantId: string,
    retailBranchId: string,
    operatorUserId: string,
  ) {
    await this.applyCounterHygieneSessions(tenantId, retailBranchId, operatorUserId);
  }

  async assertCanAttendanceCheckOut(
    tenantId: string,
    retailBranchId: string,
    operatorUserId: string,
  ) {
    const open = await this.prisma.manufactureRetailBranchCounterSession.findFirst({
      where: {
        tenantId,
        retailBranchId,
        operatorUserId,
        status: ManufactureRetailCounterSessionStatus.OPEN,
      },
    });
    if (open) {
      throw new BadRequestException({
        message:
          'Close your counter and submit cash handover before attendance check-out. Open drawer blocks check-out.',
        error: 'COUNTER_OPEN_CHECKOUT_BLOCKED',
      });
    }
    const pending = await this.prisma.manufactureRetailBranchCounterSession.findFirst({
      where: {
        tenantId,
        retailBranchId,
        operatorUserId,
        status: ManufactureRetailCounterSessionStatus.CLOSED_PENDING,
      },
    });
    if (pending) {
      throw new BadRequestException({
        message:
          'Your counter handover is waiting for manager approval. Complete handover before attendance check-out.',
        error: 'COUNTER_HANDOVER_PENDING_CHECKOUT',
      });
    }
  }

  /**
   * When biller checks out, close any open counter for that operator.
   * Quiet shifts auto-approve; shifts with sales go to manager handover (expected cash).
   */
  async autoCloseCounterOnAttendanceCheckout(
    tenantId: string,
    retailBranchId: string,
    operatorUserId: string,
  ): Promise<{ closed: boolean; pending: boolean }> {
    const openSession = await this.prisma.manufactureRetailBranchCounterSession.findFirst({
      where: {
        tenantId,
        retailBranchId,
        operatorUserId,
        status: ManufactureRetailCounterSessionStatus.OPEN,
      },
      orderBy: { businessDate: 'desc' },
    });
    if (!openSession || !openSession.openedAt) return { closed: false, pending: false };

    const quiet = await this.isQuietOpenSession(
      tenantId,
      retailBranchId,
      operatorUserId,
      openSession,
    );
    if (quiet) {
      const ok = await this.tryAutoCloseQuietOpenSession(
        tenantId,
        retailBranchId,
        operatorUserId,
        openSession,
        'Auto-closed on attendance check-out (no sales)',
      );
      return { closed: ok, pending: false };
    }

    const businessDateStr = istCalendarDate(openSession.businessDate);
    const openingCash = Number(openSession.openingCash);
    const totals = await this.computeShiftTotals(
      tenantId,
      retailBranchId,
      operatorUserId,
      businessDateStr,
      openingCash,
    );
    const existingPending = await this.oldestPendingHandover(
      tenantId,
      retailBranchId,
      operatorUserId,
    );
    if (existingPending) {
      return { closed: false, pending: true };
    }

    const expectedCash = totals.expectedCashInDrawer;
    const now = new Date();
    await this.prisma.manufactureRetailBranchCounterSession.update({
      where: { id: openSession.id },
      data: {
        status: ManufactureRetailCounterSessionStatus.CLOSED_PENDING,
        closedAt: now,
        closedBy: operatorUserId,
        expectedCash,
        actualCash: expectedCash,
        cashVariance: 0,
        settlementNotes:
          'Handover on attendance check-out — manager to verify cash',
      },
    });
    return { closed: false, pending: true };
  }

  private async salesTrend(tenantId: string, retailBranchId: string, todayTotal: number, todayBills: number) {
    const today = istCalendarDate();
    const yesterday = addIstCalendarDays(today, -1);
    const { start, end } = this.dayRange(yesterday);
    const agg = await this.prisma.manufactureSupplyBill.aggregate({
      where: { tenantId, retailBranchId, billDate: { gte: start, lt: end } },
      _sum: { grandTotal: true },
      _count: { _all: true },
    });
    const prevSales = Number(agg._sum.grandTotal ?? 0);
    const prevBills = agg._count._all;
    const pct = (cur: number, prev: number) => {
      if (prev <= 0) return null;
      return Math.round(((cur - prev) / prev) * 1000) / 10;
    };
    return {
      totalSalesPctVsYesterday: pct(todayTotal, prevSales),
      billCountPctVsYesterday: pct(todayBills, prevBills),
    };
  }

  async counterToday(
    tenantId: string,
    retailBranchId: string,
    userId: string,
    permissions?: string[],
  ) {
    await this.branches.getRetailBranch(tenantId, retailBranchId);
    await this.applyCounterHygieneForOperator(tenantId, retailBranchId, userId);
    const today = istCalendarDate();
    const perms = this.resolvePermissions(permissions);
    const name = await this.operatorName(tenantId, userId);

    const [openSessionRow, pendingSessions] = await Promise.all([
      this.prisma.manufactureRetailBranchCounterSession.findFirst({
        where: {
          tenantId,
          retailBranchId,
          operatorUserId: userId,
          status: ManufactureRetailCounterSessionStatus.OPEN,
        },
        orderBy: { businessDate: 'desc' },
      }),
      this.prisma.manufactureRetailBranchCounterSession.findMany({
        where: {
          tenantId,
          retailBranchId,
          operatorUserId: userId,
          status: ManufactureRetailCounterSessionStatus.CLOSED_PENDING,
        },
        orderBy: { businessDate: 'asc' },
      }),
    ]);
    let openSession = openSessionRow;
    const pendingSession = pendingSessions[0] ?? null;
    const pendingHandoverCount = pendingSessions.length;

    if (openSession) {
      const openDate = businessDateFromDb(openSession.businessDate);
      const openedToday =
        openSession.openedAt != null && istCalendarDate(openSession.openedAt) >= today;
      const staleDateStr = businessDateFromDb(openSession.businessDate);
      if (
        openSession.openedAt &&
        openDate < today &&
        !openedToday &&
        this.shouldForceCounterHygiene(staleDateStr)
      ) {
        const autoClosed = await this.tryAutoCloseQuietOpenSession(
          tenantId,
          retailBranchId,
          userId,
          openSession,
          'Auto-closed: prior calendar day had no sales',
        );
        if (autoClosed) openSession = null;
      }
    }

    let billingStatus: BranchCounterBillingStatus = 'NOT_OPENED';
    let session = null as ReturnType<typeof this.mapSession> | null;
    let staleSession = null as ReturnType<typeof this.mapSession> | null;
    let businessDate = today;
    let requiresPriorSettlement = false;
    let pendingSettlementDate: string | null = null;
    let awaitingManagerApproval = false;

    if (openSession) {
      businessDate = businessDateFromDb(openSession.businessDate);
      session = this.mapSession(openSession, name);
      const openedToday =
        openSession.openedAt != null && istCalendarDate(openSession.openedAt) >= today;
      if (businessDate < today && !openedToday) {
        billingStatus = 'OPEN_STALE';
        staleSession = session;
        session = null;
        requiresPriorSettlement = true;
      } else {
        billingStatus = 'OPEN';
        businessDate = businessDate < today && openedToday ? today : businessDate;
      }
    } else if (pendingSession) {
      billingStatus = 'CLOSED_PENDING';
      businessDate = businessDateFromDb(pendingSession.businessDate);
      pendingSettlementDate = businessDate;
      awaitingManagerApproval = true;
      requiresPriorSettlement = true;
      perms.canOpenCounter = false;
    }

    /** Manager approval outstanding — never bill on a newer OPEN row until pending is cleared. */
    if (pendingSession) {
      const pendingDate = businessDateFromDb(pendingSession.businessDate);
      if (billingStatus === 'OPEN' && session) {
        staleSession = session;
        session = null;
      }
      billingStatus = 'CLOSED_PENDING';
      businessDate = pendingDate;
      pendingSettlementDate = pendingDate;
      awaitingManagerApproval = true;
      requiresPriorSettlement = true;
      perms.canOpenCounter = false;
    }

    const activeForTotals = pendingSession ?? openSession;
    const openingCash = activeForTotals ? Number(activeForTotals.openingCash) : 0;
    const totalsDate =
      activeForTotals ? istCalendarDate(activeForTotals.businessDate) : today;
    const shiftTotals = await this.computeShiftTotals(
      tenantId,
      retailBranchId,
      userId,
      totalsDate,
      openingCash,
      { sessionOpenedAt: activeForTotals?.openedAt ?? null },
    );

    const displayDate = parseIstCalendarDate(today).toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    });

    const salesTrend = await this.salesTrend(
      tenantId,
      retailBranchId,
      shiftTotals.totalSales,
      shiftTotals.billCount,
    );

    const retailBranchRow = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: retailBranchId, tenantId },
      select: { branchProfile: true },
    });
    const managerRows = await listActiveBranchManagers(this.prisma, tenantId, retailBranchId);
    const defaultHandoverManagerEmployeeId = await resolveHandoverManagerEmployeeId(
      this.prisma,
      tenantId,
      retailBranchId,
      retailBranchRow?.branchProfile,
    );
    const handoverManagers = managerRows.map((m) => ({
      id: m.employeeId,
      name: m.employee.fullName ?? 'Branch manager',
      role: m.isPrimary ? 'Branch manager' : 'Branch manager',
      isPrimary: m.isPrimary,
    }));

    let pendingHandover: {
      amount: number;
      managerEmployeeId: string | null;
      managerName: string | null;
      sentAt: string | null;
    } | null = null;
    if (pendingSession) {
      const chosenId = parseCounterHandoverManagerEmployeeId(pendingSession.settlementNotes);
      const mgrEmp = chosenId
        ? managerRows.find((m) => m.employeeId === chosenId)?.employee
        : defaultHandoverManagerEmployeeId
          ? managerRows.find((m) => m.employeeId === defaultHandoverManagerEmployeeId)?.employee
          : managerRows[0]?.employee;
      pendingHandover = {
        amount: pendingSession.actualCash != null ? Number(pendingSession.actualCash) : 0,
        managerEmployeeId: mgrEmp ? chosenId ?? defaultHandoverManagerEmployeeId : null,
        managerName: mgrEmp?.fullName ?? null,
        sentAt: pendingSession.closedAt
          ? pendingSession.closedAt.toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
              timeZone: 'Asia/Kolkata',
            })
          : null,
      };
    }

    if (pendingSession && billingStatus !== 'OPEN') {
      perms.canOpenCounter = false;
    } else if (billingStatus === 'OPEN_STALE') {
      const quietStale =
        shiftTotals.billCount === 0 &&
        shiftTotals.totalSales === 0 &&
        shiftTotals.cashExpenses === 0;
      perms.canOpenCounter = quietStale;
    } else if (billingStatus === 'OPEN' || billingStatus === 'CLOSED_PENDING') {
      perms.canOpenCounter = false;
    }

    let deskAction: BranchCounterDeskAction = 'OPEN_COUNTER';
    if (perms.canBillWithoutCounterOpen) {
      deskAction = 'MANAGER_BILL';
    } else if (billingStatus === 'CLOSED_PENDING') {
      deskAction = 'WAIT_MANAGER_APPROVAL';
    } else if (billingStatus === 'OPEN_STALE') {
      deskAction = 'CLOSE_HANDOVER';
    } else if (billingStatus === 'OPEN') {
      deskAction = 'BILL';
    } else {
      deskAction = 'OPEN_COUNTER';
    }

    const blockingSessionDate =
      staleSession?.businessDate ??
      (billingStatus === 'CLOSED_PENDING' ? pendingSettlementDate : null);

    return {
      billingStatus,
      billingOpen: billingStatus === 'OPEN',
      businessDate,
      todayCalendarDate: today,
      displayDate,
      deskAction,
      blockingSessionDate,
      requiresPriorSettlement,
      pendingSettlementDate,
      awaitingManagerApproval,
      pendingSettlement: pendingSession
        ? {
            id: pendingSession.id,
            businessDate: istCalendarDate(pendingSession.businessDate),
            actualCash: pendingSession.actualCash != null ? Number(pendingSession.actualCash) : null,
            expectedCash: pendingSession.expectedCash != null ? Number(pendingSession.expectedCash) : null,
          }
        : null,
      pendingHandoverCount,
      pendingHandoverDates: pendingSessions.map((s) => istCalendarDate(s.businessDate)),
      permissions: perms,
      session,
      staleSession,
      shiftTotals,
      salesTrend,
      handoverManagers,
      defaultHandoverManagerEmployeeId,
      pendingHandover,
    };
  }

  private counterNo(sessionId: string) {
    return `#CNT-${sessionId.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
  }

  private shiftDurationMinutes(openedAt: Date | null, closedAt: Date | null, runningMinutes?: number) {
    if (runningMinutes != null) return runningMinutes;
    if (!openedAt) return 0;
    const end = closedAt ?? new Date();
    return Math.max(0, Math.floor((end.getTime() - openedAt.getTime()) / 60_000));
  }

  private formatDurationMinutes(mins: number) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h <= 0) return `${m}m`;
    return `${h}h ${m}m`;
  }

  private async enrichSessionCard(
    tenantId: string,
    retailBranchId: string,
    row: {
      id: string;
      retailBranchId: string;
      businessDate: Date;
      operatorUserId: string;
      status: ManufactureRetailCounterSessionStatus;
      openingCash: unknown;
      openedAt: Date | null;
      closedAt: Date | null;
      expectedCash: unknown;
      actualCash: unknown;
    },
    operatorName: string,
  ) {
    const businessDateStr = istCalendarDate(row.businessDate);
    const openingCash = Number(row.openingCash);
    const shiftTotals = await this.computeShiftTotals(
      tenantId,
      retailBranchId,
      row.operatorUserId,
      businessDateStr,
      openingCash,
    );
    const runningMinutes =
      row.status === ManufactureRetailCounterSessionStatus.OPEN && row.openedAt
        ? Math.max(0, Math.floor((Date.now() - row.openedAt.getTime()) / 60_000))
        : undefined;
    const durationMinutes = this.shiftDurationMinutes(row.openedAt, row.closedAt, runningMinutes);
    const initials = operatorName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('');
    return {
      id: row.id,
      counterNo: this.counterNo(row.id),
      businessDate: businessDateStr,
      operatorUserId: row.operatorUserId,
      operatorName,
      operatorInitials: initials || '?',
      status: row.status,
      openedAt: row.openedAt?.toISOString() ?? null,
      closedAt: row.closedAt?.toISOString() ?? null,
      durationMinutes,
      durationLabel: this.formatDurationMinutes(durationMinutes),
      openingCash,
      expectedCash: row.expectedCash != null ? Number(row.expectedCash) : shiftTotals.expectedCashInDrawer,
      actualCash: row.actualCash != null ? Number(row.actualCash) : null,
      shiftTotals,
    };
  }

  /** Manager: branch-wide counter sessions. Biller: use counter/today only. */
  async listBranchCounterSessions(
    tenantId: string,
    retailBranchId: string,
    scope: 'pending' | 'today' | 'all',
    permissions?: string[],
  ) {
    if (!this.isManager(permissions)) {
      throw new ForbiddenException('NOT_APPROVER: Branch manager access required');
    }
    await this.branches.getRetailBranch(tenantId, retailBranchId);
    const today = istCalendarDate();
    const todayStart = parseIstCalendarDate(today);
    const tomorrowStart = parseIstCalendarDate(addIstCalendarDays(today, 1));

    const whereBase = { tenantId, retailBranchId };
    let where: Record<string, unknown> = whereBase;
    if (scope === 'pending') {
      where = {
        ...whereBase,
        status: ManufactureRetailCounterSessionStatus.CLOSED_PENDING,
      };
    } else if (scope === 'today') {
      where = {
        ...whereBase,
        businessDate: { gte: todayStart, lt: tomorrowStart },
      };
    } else {
      const monthAgo = parseIstCalendarDate(addIstCalendarDays(today, -30));
      where = {
        ...whereBase,
        businessDate: { gte: monthAgo },
      };
    }

    const rows = await this.prisma.manufactureRetailBranchCounterSession.findMany({
      where,
      orderBy:
        scope === 'pending'
          ? [{ businessDate: 'asc' }, { openedAt: 'asc' }]
          : [{ businessDate: 'desc' }, { openedAt: 'desc' }],
      take: scope === 'all' ? 50 : 30,
    });

    const userIds = [...new Set(rows.map((r) => r.operatorUserId))];
    const users = userIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: userIds }, tenantId },
          select: { id: true, firstName: true, lastName: true },
        })
      : [];
    const nameMap = new Map(
      users.map((u) => [u.id, `${u.firstName} ${u.lastName}`.trim()]),
    );

    const employees = userIds.length
      ? await this.prisma.manufactureEmployee.findMany({
          where: { tenantId, userId: { in: userIds } },
          select: { id: true, userId: true, employeeCode: true },
        })
      : [];
    const empByUserId = new Map(
      employees.filter((e) => e.userId).map((e) => [e.userId!, e]),
    );
    const empIds = employees.map((e) => e.id);
    const faceRows = empIds.length
      ? await this.prisma.manufactureEmployeeFaceEnrollment.findMany({
          where: {
            tenantId,
            employeeId: { in: empIds },
            status: ManufactureFaceEnrollmentStatus.ACTIVE,
          },
          select: { employeeId: true, photoUrl: true },
          orderBy: { enrolledAt: 'desc' },
        })
      : [];
    const photoByEmpId = new Map<string, string>();
    for (const f of faceRows) {
      if (f.photoUrl && !photoByEmpId.has(f.employeeId)) {
        photoByEmpId.set(f.employeeId, f.photoUrl);
      }
    }

    const counters = await Promise.all(
      rows.map(async (r) => {
        const card = await this.enrichSessionCard(
          tenantId,
          retailBranchId,
          r,
          nameMap.get(r.operatorUserId) ?? 'Staff',
        );
        const emp = empByUserId.get(r.operatorUserId);
        return {
          ...card,
          employeeCode: emp?.employeeCode ?? null,
          operatorPhotoUrl: emp ? photoByEmpId.get(emp.id) ?? null : null,
        };
      }),
    );

    return {
      scope,
      summary: {
        pendingCount: counters.filter((c) => c.status === 'CLOSED_PENDING').length,
        todayCount: counters.length,
      },
      counters,
    };
  }

  async listPendingSettlements(tenantId: string, retailBranchId: string, permissions?: string[]) {
    const payload = await this.listBranchCounterSessions(
      tenantId,
      retailBranchId,
      'pending',
      permissions,
    );
    return {
      settlements: payload.counters.map((c) => ({
        id: c.id,
        businessDate: c.businessDate,
        operatorUserId: c.operatorUserId,
        operatorName: c.operatorName,
        expectedCash: c.expectedCash,
        actualCash: c.actualCash,
        closedAt: c.closedAt,
        counterNo: c.counterNo,
        shiftTotals: c.shiftTotals,
      })),
      pendingCount: payload.counters.length,
    };
  }

  /** Cash desk insight for treasury / manager mobile — open counters & pending handovers per biller. */
  async cashDeskSnapshot(tenantId: string, retailBranchId: string) {
    await this.applyCounterHygieneForBranch(tenantId, retailBranchId);
    const today = istCalendarDate();
    const rows = await this.prisma.manufactureRetailBranchCounterSession.findMany({
      where: {
        tenantId,
        retailBranchId,
        status: {
          in: [
            ManufactureRetailCounterSessionStatus.OPEN,
            ManufactureRetailCounterSessionStatus.CLOSED_PENDING,
          ],
        },
      },
      orderBy: [{ businessDate: 'desc' }, { openedAt: 'desc' }],
      take: 40,
    });

    const userIds = [...new Set(rows.map((r) => r.operatorUserId))];
    const users = userIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: userIds }, tenantId },
          select: { id: true, firstName: true, lastName: true },
        })
      : [];
    const nameMap = new Map(
      users.map((u) => [u.id, `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || 'Biller']),
    );

    type AlertTone = 'danger' | 'warning' | 'info';
    const alerts: Array<{
      id: string;
      tone: AlertTone;
      title: string;
      message: string;
      operatorUserId?: string;
      sessionId?: string;
      amount?: number;
    }> = [];

    const billers: Array<{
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
    }> = [];

    let totalCashWithBillers = 0;

    for (const row of rows) {
      const operatorName = nameMap.get(row.operatorUserId) ?? 'Biller';
      const card = await this.enrichSessionCard(
        tenantId,
        retailBranchId,
        row,
        operatorName,
      );
      const businessDate = card.businessDate;
      const isStaleOpen =
        card.status === ManufactureRetailCounterSessionStatus.OPEN && businessDate < today;
      const cashInDrawer =
        card.status === ManufactureRetailCounterSessionStatus.CLOSED_PENDING
          ? Number(card.actualCash ?? card.expectedCash ?? 0)
          : Number(card.expectedCash ?? card.shiftTotals?.expectedCashInDrawer ?? 0);
      const cashSales = Number(card.shiftTotals?.cashSales ?? 0);

      totalCashWithBillers = round2(totalCashWithBillers + cashInDrawer);

      billers.push({
        sessionId: card.id,
        operatorUserId: card.operatorUserId,
        operatorName: card.operatorName,
        businessDate,
        status: card.status,
        cashInDrawer,
        cashSales,
        openingCash: card.openingCash,
        isStaleOpen,
        needsManagerApproval: card.status === ManufactureRetailCounterSessionStatus.CLOSED_PENDING,
      });

      if (isStaleOpen) {
        alerts.push({
          id: `stale-${card.id}`,
          tone: 'danger',
          title: 'Counter not closed',
          message: `${card.operatorName} still has ${businessDate} counter open — day ended but handover not done.`,
          operatorUserId: card.operatorUserId,
          sessionId: card.id,
          amount: cashInDrawer,
        });
      } else if (card.status === ManufactureRetailCounterSessionStatus.OPEN) {
        alerts.push({
          id: `open-${card.id}`,
          tone: 'info',
          title: 'Counter open',
          message: `${card.operatorName} · ₹${cashInDrawer.toLocaleString('en-IN')} in drawer (${businessDate}).`,
          operatorUserId: card.operatorUserId,
          sessionId: card.id,
          amount: cashInDrawer,
        });
      } else if (card.status === ManufactureRetailCounterSessionStatus.CLOSED_PENDING) {
        alerts.push({
          id: `pending-${card.id}`,
          tone: 'warning',
          title: 'Approve handover',
          message: `${card.operatorName} submitted ${businessDate} close — ₹${cashInDrawer.toLocaleString('en-IN')} waiting for you.`,
          operatorUserId: card.operatorUserId,
          sessionId: card.id,
          amount: cashInDrawer,
        });
      }
    }

    alerts.sort((a, b) => {
      const rank = { danger: 0, warning: 1, info: 2 };
      return rank[a.tone] - rank[b.tone];
    });

    return {
      today,
      totalCashWithBillers,
      billers,
      alerts,
      staleOpenCount: billers.filter((b) => b.isStaleOpen).length,
      pendingApprovalCount: billers.filter((b) => b.needsManagerApproval).length,
    };
  }

  async openCounter(
    tenantId: string,
    retailBranchId: string,
    userId: string,
    dto: OpenRetailBranchCounterDto,
    permissions?: string[],
  ) {
    const perms = this.resolvePermissions(permissions);
    if (!perms.canOpenCounter) {
      throw new ForbiddenException({
        message: 'You are not allowed to open counter',
        error: 'COUNTER_OPEN_NOT_ALLOWED',
      });
    }
    await this.branches.getRetailBranch(tenantId, retailBranchId);

    const today = istCalendarDate();
    const dateStr = dto.businessDate?.slice(0, 10) || today;
    if (dateStr > today) {
      throw new BadRequestException({
        message: 'Future business date not allowed',
        error: 'BUSINESS_DATE_INVALID',
      });
    }

    const pendingRows = await this.prisma.manufactureRetailBranchCounterSession.findMany({
      where: {
        tenantId,
        retailBranchId,
        operatorUserId: userId,
        status: ManufactureRetailCounterSessionStatus.CLOSED_PENDING,
      },
      orderBy: { businessDate: 'asc' },
    });
    if (pendingRows.length > 0) {
      const dates = pendingRows.map((r) => istCalendarDate(r.businessDate));
      const dateList = dates.join(', ');
      throw new BadRequestException({
        message:
          pendingRows.length === 1
            ? `Handover for ${dateList} is waiting for branch manager approval (Biller counters — not bank transfer).`
            : `Handovers still waiting for manager approval: ${dateList}. Approve every pending handover in Biller counters.`,
        error: 'PRIOR_SETTLEMENT_PENDING',
        pendingDates: dates,
      });
    }

    const openAny = await this.prisma.manufactureRetailBranchCounterSession.findFirst({
      where: {
        tenantId,
        retailBranchId,
        operatorUserId: userId,
        status: ManufactureRetailCounterSessionStatus.OPEN,
      },
    });
    if (openAny) {
      const staleDate = istCalendarDate(openAny.businessDate);
      if (
        staleDate < today &&
        openAny.openedAt &&
        this.shouldForceCounterHygiene(staleDate)
      ) {
        const autoClosed = await this.tryAutoCloseQuietOpenSession(
          tenantId,
          retailBranchId,
          userId,
          openAny,
          'Auto-closed: no sales, after calendar day end',
        );
        if (!autoClosed) {
          const openingCashStale = Number(openAny.openingCash);
          const staleTotals = await this.computeShiftTotals(
            tenantId,
            retailBranchId,
            userId,
            staleDate,
            openingCashStale,
          );
          throw new BadRequestException({
            message: `${staleDate} shift is still open (${staleTotals.billCount} bill(s)). Close and handover that day first, then open ${today}.`,
            error: 'STALE_SHIFT_MUST_CLOSE',
          });
        }
      } else if (staleDate === today) {
        throw new BadRequestException({
          message: 'Counter already open for today',
          error: 'COUNTER_ALREADY_OPEN',
        });
      } else {
        throw new BadRequestException({
          message: `Counter still open for ${staleDate}. Close and settle first.`,
          error: 'STALE_SHIFT_MUST_CLOSE',
        });
      }
    }

    if (dto.openingCash < 0 || !Number.isFinite(dto.openingCash)) {
      throw new BadRequestException({
        message: 'Opening cash must be zero or positive',
        error: 'OPENING_CASH_INVALID',
      });
    }

    const businessDate = dbDateFromIstCalendar(dateStr);
    const now = new Date();
    const existing = await this.prisma.manufactureRetailBranchCounterSession.findUnique({
      where: {
        tenantId_retailBranchId_businessDate_operatorUserId: {
          tenantId,
          retailBranchId,
          businessDate,
          operatorUserId: userId,
        },
      },
    });
    if (existing?.status === ManufactureRetailCounterSessionStatus.OPEN) {
      throw new BadRequestException({
        message: 'Counter already open',
        error: 'COUNTER_ALREADY_OPEN',
      });
    }
    if (existing?.status === ManufactureRetailCounterSessionStatus.CLOSED_PENDING) {
      throw new BadRequestException({
        message: 'Counter settlement is pending approval',
        error: 'PRIOR_SETTLEMENT_PENDING',
      });
    }
    if (
      existing?.status === ManufactureRetailCounterSessionStatus.APPROVED &&
      businessDateFromDb(existing.businessDate) === dateStr
    ) {
      throw new BadRequestException({
        message:
          'This business date is already settled and approved. Open counter only once per day after manager approves handover.',
        error: 'COUNTER_ALREADY_SETTLED',
      });
    }

    const row = await this.prisma.manufactureRetailBranchCounterSession.upsert({
      where: {
        tenantId_retailBranchId_businessDate_operatorUserId: {
          tenantId,
          retailBranchId,
          businessDate,
          operatorUserId: userId,
        },
      },
      create: {
        tenantId,
        retailBranchId,
        businessDate,
        operatorUserId: userId,
        status: ManufactureRetailCounterSessionStatus.OPEN,
        openingCash: dto.openingCash,
        openedAt: now,
        openedBy: userId,
        notes: dto.notes?.trim() || null,
      },
      update: {
        status: ManufactureRetailCounterSessionStatus.OPEN,
        openingCash: dto.openingCash,
        openedAt: now,
        openedBy: userId,
        closedAt: null,
        closedBy: null,
        expectedCash: null,
        actualCash: null,
        cashVariance: null,
        settlementNotes: null,
        notes: dto.notes?.trim() || null,
      },
    });

    // Return the row we just opened — counterToday() can clear session when an older
    // CLOSED_PENDING handover exists on the same operator (mobile must not treat that as failed open).
    const businessDateStr = businessDateFromDb(row.businessDate);
    const name = await this.operatorName(tenantId, userId);
    const session = this.mapSession(row, name);
    perms.canOpenCounter = false;
    const openingCashNum = Number(row.openingCash);
    const shiftTotals = await this.computeShiftTotals(
      tenantId,
      retailBranchId,
      userId,
      businessDateStr,
      openingCashNum,
      { sessionOpenedAt: row.openedAt },
    );
    const displayDate = parseIstCalendarDate(today).toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    });
    const salesTrend = await this.salesTrend(
      tenantId,
      retailBranchId,
      shiftTotals.totalSales,
      shiftTotals.billCount,
    );
    const deskAction: BranchCounterDeskAction = perms.canBillWithoutCounterOpen
      ? 'MANAGER_BILL'
      : 'BILL';

    return {
      billingStatus: 'OPEN',
      billingOpen: true,
      businessDate: businessDateStr,
      todayCalendarDate: today,
      displayDate,
      deskAction,
      blockingSessionDate: null,
      requiresPriorSettlement: false,
      pendingSettlementDate: null,
      awaitingManagerApproval: false,
      pendingSettlement: null,
      pendingHandoverCount: 0,
      pendingHandoverDates: [],
      permissions: perms,
      session,
      staleSession: null,
      shiftTotals,
      salesTrend,
    };
  }

  async closeCounter(
    tenantId: string,
    retailBranchId: string,
    userId: string,
    dto: CloseRetailBranchCounterDto,
    permissions?: string[],
  ) {
    const perms = this.resolvePermissions(permissions);
    if (!perms.canCloseCounter) {
      throw new ForbiddenException({
        message: 'You are not allowed to close counter',
        error: 'COUNTER_CLOSE_NOT_ALLOWED',
      });
    }

    const session = await this.prisma.manufactureRetailBranchCounterSession.findFirst({
      where: {
        tenantId,
        retailBranchId,
        operatorUserId: userId,
        status: ManufactureRetailCounterSessionStatus.OPEN,
      },
      orderBy: { businessDate: 'desc' },
    });
    if (!session) {
      const pending = await this.prisma.manufactureRetailBranchCounterSession.findFirst({
        where: {
          tenantId,
          retailBranchId,
          operatorUserId: userId,
          status: ManufactureRetailCounterSessionStatus.CLOSED_PENDING,
        },
        orderBy: { businessDate: 'desc' },
      });
      if (pending) {
        throw new BadRequestException({
          message:
            'Your last counter handover is still waiting for manager approval. You cannot close again until it is approved.',
          error: 'COUNTER_SETTLEMENT_PENDING',
        });
      }
      const last = await this.prisma.manufactureRetailBranchCounterSession.findFirst({
        where: { tenantId, retailBranchId, operatorUserId: userId },
        orderBy: { openedAt: 'desc' },
      });
      if (last && last.status !== ManufactureRetailCounterSessionStatus.OPEN) {
        throw new BadRequestException({
          message:
            'Your counter is not open. Open counter with opening cash before billing, or wait if a handover is already in progress.',
          error: 'COUNTER_NOT_OPEN',
        });
      }
      throw new BadRequestException({
        message: 'Your counter is not open. Tap Open counter on the dashboard before billing.',
        error: 'COUNTER_NOT_OPEN',
      });
    }

    const businessDateStr = dto.businessDate?.slice(0, 10) || istCalendarDate(session.businessDate);
    const openingCash = Number(session.openingCash);
    const totals = await this.computeShiftTotals(
      tenantId,
      retailBranchId,
      userId,
      businessDateStr,
      openingCash,
      { sessionOpenedAt: session.openedAt },
    );
    const expectedCash = totals.expectedCashInDrawer;
    const actualCash = round2(dto.actualCash);
    const variance = round2(actualCash - expectedCash);
    const now = new Date();
    const nextStatus = ManufactureRetailCounterSessionStatus.CLOSED_PENDING;

    const otherPending = await this.oldestPendingHandover(tenantId, retailBranchId, userId);
    if (otherPending && otherPending.id !== session.id) {
      throw new BadRequestException({
        message: `Handover for ${otherPending.businessDate} is still waiting for manager approval. Only one pending handover per biller — approve that first.`,
        error: 'PRIOR_SETTLEMENT_PENDING',
        pendingDates: [otherPending.businessDate],
      });
    }

    const retailBranch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: retailBranchId, tenantId },
      select: { branchProfile: true },
    });
    const managers = await listActiveBranchManagers(this.prisma, tenantId, retailBranchId);
    const managerIds = new Set(managers.map((m) => m.employeeId));
    let handoverManagerEmployeeId =
      dto.handoverManagerEmployeeId?.trim() ||
      (await resolveHandoverManagerEmployeeId(
        this.prisma,
        tenantId,
        retailBranchId,
        retailBranch?.branchProfile,
      ));
    // Multiple managers: allow profile default / primary manager from resolveHandoverManagerEmployeeId.
    // Require explicit pick only when we still cannot resolve a receiver.
    if (!handoverManagerEmployeeId && managers.length > 1) {
      throw new BadRequestException({
        message: 'Select which branch manager should receive the cash handover.',
        error: 'HANDOVER_MANAGER_REQUIRED',
      });
    }
    if (handoverManagerEmployeeId && !managerIds.has(handoverManagerEmployeeId)) {
      throw new BadRequestException({
        message: 'Handover manager must be an active branch manager on this outlet.',
        error: 'INVALID_HANDOVER_MANAGER',
      });
    }
    if (managers.length === 1) {
      handoverManagerEmployeeId = managers[0].employeeId;
    }

    const settlementNotes =
      handoverManagerEmployeeId
        ? encodeCounterHandoverSettlementNotes(handoverManagerEmployeeId, dto.notes)
        : dto.notes?.trim() || null;

    const updated = await this.prisma.manufactureRetailBranchCounterSession.update({
      where: { id: session.id },
      data: {
        status: nextStatus,
        closedAt: now,
        closedBy: userId,
        expectedCash,
        actualCash,
        cashVariance: variance,
        settlementNotes,
      },
    });

    return {
      settlement: {
        id: updated.id,
        status: nextStatus,
        businessDate: businessDateStr,
        expectedCash,
        actualCash,
        variance,
        shiftTotals: totals,
      },
      billingStatus: 'CLOSED_PENDING',
      billingOpen: false,
    };
  }

  async approveSettlement(
    tenantId: string,
    retailBranchId: string,
    settlementId: string,
    approverUserId: string,
    dto: ApproveRetailBranchCounterSettlementDto,
    permissions?: string[],
  ) {
    const perms = this.resolvePermissions(permissions);
    if (!perms.canApproveCounterSettlement) {
      throw new ForbiddenException({
        message: 'Only branch manager can approve counter settlement',
        error: 'NOT_APPROVER',
      });
    }

    const row = await this.prisma.manufactureRetailBranchCounterSession.findFirst({
      where: { id: settlementId, tenantId, retailBranchId },
    });
    if (!row) {
      throw new NotFoundException('SETTLEMENT_NOT_FOUND: Settlement not found');
    }
    if (row.status !== ManufactureRetailCounterSessionStatus.CLOSED_PENDING) {
      throw new BadRequestException({
        message: 'Settlement is not pending approval',
        error: 'ALREADY_APPROVED',
      });
    }

    if (dto.approved && row.operatorUserId === approverUserId) {
      throw new BadRequestException({
        message:
          'You cannot approve your own counter handover. Ask another branch manager to approve from Biller counters.',
        error: 'SELF_HANDOVER_APPROVAL_BLOCKED',
      });
    }

    const isOwnerDesk = this.hasPerm(permissions, 'manufacture.manage');
    if (dto.approved && !isOwnerDesk) {
      const retailBranch = await this.prisma.manufactureRetailBranch.findFirst({
        where: { id: retailBranchId, tenantId },
        select: { branchProfile: true },
      });
      const fromSettlement = parseCounterHandoverManagerEmployeeId(row.settlementNotes);
      const handoverEmployeeId =
        fromSettlement ??
        (await resolveHandoverManagerEmployeeId(
          this.prisma,
          tenantId,
          retailBranchId,
          retailBranch?.branchProfile,
        ));
      if (handoverEmployeeId) {
        const handoverEmp = await this.prisma.manufactureEmployee.findFirst({
          where: { id: handoverEmployeeId, tenantId, isActive: true },
          select: { userId: true, fullName: true },
        });
        const managers = await listActiveBranchManagers(this.prisma, tenantId, retailBranchId);
        if (handoverEmp?.userId && handoverEmp.userId !== approverUserId) {
          const onlyOne = managers.length <= 1;
          throw new BadRequestException({
            message: onlyOne
              ? `${handoverEmp.fullName ?? 'Branch manager'} is the handover approver for this outlet.`
              : `Counter handover must be approved by ${handoverEmp.fullName ?? 'the default branch manager'} (set under Branch settings).`,
            error: 'HANDOVER_APPROVER_MISMATCH',
          });
        }
      }
    }

    const now = new Date();

    if (!dto.approved) {
      await this.prisma.manufactureRetailBranchCounterSession.update({
        where: { id: row.id },
        data: {
          status: ManufactureRetailCounterSessionStatus.OPEN,
          approvedBy: approverUserId,
          approvedAt: now,
          rejectionReason: dto.remarks?.trim() || 'Rejected — recount cash and submit handover again',
          closedAt: null,
          closedBy: null,
          expectedCash: null,
          actualCash: null,
          cashVariance: null,
          settlementNotes: null,
        },
      });
      const remainingPending = await this.prisma.manufactureRetailBranchCounterSession.count({
        where: {
          tenantId,
          retailBranchId,
          operatorUserId: row.operatorUserId,
          status: ManufactureRetailCounterSessionStatus.CLOSED_PENDING,
        },
      });
      return {
        settlementId: row.id,
        status: ManufactureRetailCounterSessionStatus.REJECTED,
        billingStatus: 'OPEN',
        billingOpen: true,
        ledgerRelease: null,
        operatorUserId: row.operatorUserId,
        remainingPendingForOperator: remainingPending,
        reopenedForRehandover: true,
      };
    }

    await this.prisma.manufactureRetailBranchCounterSession.update({
      where: { id: row.id },
      data: {
        status: ManufactureRetailCounterSessionStatus.APPROVED,
        approvedBy: approverUserId,
        approvedAt: now,
        rejectionReason: null,
      },
    });

    let ledgerRelease: Awaited<
      ReturnType<ManufacturingTreasuryService['releaseCounterSettlement']>
    > | null = null;
    if (this.treasury) {
      try {
        ledgerRelease = await this.treasury.releaseCounterSettlement(
          tenantId,
          row.id,
          approverUserId,
        );
      } catch {
        ledgerRelease = { released: false, reason: 'ledger_error' };
      }
    }

    const remainingPending = await this.prisma.manufactureRetailBranchCounterSession.count({
      where: {
        tenantId,
        retailBranchId,
        operatorUserId: row.operatorUserId,
        status: ManufactureRetailCounterSessionStatus.CLOSED_PENDING,
      },
    });

    return {
      settlementId: row.id,
      status: ManufactureRetailCounterSessionStatus.APPROVED,
      billingStatus: 'CLOSED',
      billingOpen: false,
      ledgerRelease,
      operatorUserId: row.operatorUserId,
      remainingPendingForOperator: remainingPending,
    };
  }

  async assertCanBillRetail(
    tenantId: string,
    retailBranchId: string,
    userId: string,
    permissions?: string[],
  ) {
    const perms = this.resolvePermissions(permissions);
    if (perms.canBillWithoutCounterOpen) {
      return;
    }

    const desk = await this.counterToday(tenantId, retailBranchId, userId, permissions);
    if (desk.billingStatus === 'CLOSED_PENDING') {
      throw new BadRequestException({
        message: 'Counter settlement pending manager approval',
        error: 'PRIOR_SETTLEMENT_PENDING',
      });
    }
    if (desk.billingStatus === 'OPEN_STALE') {
      throw new BadRequestException({
        message: 'Close prior day counter before billing',
        error: 'STALE_SHIFT_MUST_CLOSE',
      });
    }
    if (desk.billingStatus !== 'OPEN') {
      throw new BadRequestException({
        message: 'Your counter is not open. Open counter with opening cash before billing.',
        error: 'COUNTER_NOT_OPEN',
      });
    }
  }
}
