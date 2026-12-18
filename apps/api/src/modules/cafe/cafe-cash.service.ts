import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  CafeBankDepositStatus,
  CafeCashHandoverStatus,
  CafeCashSessionStatus,
  CafeExpenseStatus,
  CafePaymentMethod,
  CafePurchasePaymentStatus,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { AuthenticatedUser } from '@gumasta/types';
import {
  CloseCafeCounterDto,
  CreateCafeBankDepositDto,
  CreateCafeExpenseDto,
  OpenCafeCounterDto,
  SubmitCafeCashHandoverDto,
  UpsertCafeCashSessionDto,
} from './dto/cafe-cash.dto';
import { CafeTreasuryService } from './cafe-treasury.service';
import { CafeBankAccountService } from './cafe-bank-account.service';
import {
  approverMeetsHandoverRule,
  cafeHandoverActorFromDbRoles,
  isCafeManagerUser,
  isCafeOwnerUser,
  isCafeShiftManagerRole,
} from './cafe-user.util';
import { normalizeCashSession } from './cafe-counter-session.util';

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function istDayRange(dateStr: string) {
  const start = new Date(`${dateStr}T00:00:00+05:30`);
  const end = new Date(`${dateStr}T23:59:59+05:30`);
  const businessDate = new Date(`${dateStr}T00:00:00+05:30`);
  return { start, end, businessDate };
}

function todayIstDate() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

/** Prisma `@db.Date` → `YYYY-MM-DD` (IST calendar day) */
function businessDateToStr(d: Date): string {
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function sessionBusinessDateStr(session: { businessDate?: string | Date | null } | null): string {
  if (!session?.businessDate) return todayIstDate();
  const raw = session.businessDate;
  if (typeof raw === 'string') {
    const m = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
    return businessDateToStr(new Date(raw));
  }
  return businessDateToStr(raw);
}

@Injectable()
export class CafeCashService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly treasury: CafeTreasuryService,
    private readonly bankAccounts: CafeBankAccountService,
  ) {}

  async getTreasuryBalances(tenantId: string) {
    try {
      const balances = await this.treasury.getBalances(tenantId);
      return { ...balances, ledgerReady: true as const };
    } catch {
      return {
        counter: 0,
        cash: 0,
        bank: 0,
        uncleared: 0,
        accounts: { COUNTER: 0, UNCLEARED: 0, CASH: 0, BANK: 0 },
        ledgerReady: false as const,
      };
    }
  }

  async recordCashSaleLedger(tenantId: string, billId: string, amount: number, userId?: string) {
    const dateStr = todayIstDate();
    const { businessDate } = istDayRange(dateStr);
    await this.treasury.postCashSaleToCounter(tenantId, billId, amount, businessDate, userId);
  }

  async recordDigitalSaleLedger(
    tenantId: string,
    billId: string,
    amount: number,
    method: 'UPI' | 'CARD',
    userId?: string,
  ) {
    const bank = await this.bankAccounts.requireDefault(tenantId);
    const dateStr = todayIstDate();
    const { businessDate } = istDayRange(dateStr);
    await this.treasury.postUpiOrCardSaleToBank(
      tenantId,
      billId,
      amount,
      method,
      businessDate,
      bank.id,
      userId,
    );
  }

  private async postHandoverLedger(
    tenantId: string,
    handoverId: string,
    actualCash: number,
    businessDate: Date,
    userId: string,
  ) {
    const row = await this.prisma.cafeCashHandover.findFirst({
      where: { id: handoverId, tenantId },
    });
    if (!row || row.ledgerPostedAt) return;
    await this.treasury.postHandoverToCash(
      tenantId,
      handoverId,
      actualCash,
      businessDate,
      userId,
    );
    await this.prisma.cafeCashHandover.update({
      where: { id: handoverId },
      data: { ledgerPostedAt: new Date() },
    });
  }

  /** Close/submit: drawer → uncleared (not cleared office cash until manager approves). */
  private async postHandoverUnclearedLedger(
    tenantId: string,
    handoverId: string,
    actualCash: number,
    businessDate: Date,
    userId: string,
  ) {
    const row = await this.prisma.cafeCashHandover.findFirst({
      where: { id: handoverId, tenantId },
    });
    if (!row || row.unclearedPostedAt) return;
    try {
      await this.treasury.postHandoverToUncleared(
        tenantId,
        handoverId,
        actualCash,
        businessDate,
        userId,
      );
      await this.prisma.cafeCashHandover.update({
        where: { id: handoverId },
        data: { unclearedPostedAt: new Date() },
      });
    } catch {
      /* UNCLEARED enum missing — run manual_cafe_uncleared_cash.sql */
    }
  }

  private handoverStage(row: {
    status: CafeCashHandoverStatus;
    receivedAt?: Date | null;
    unclearedPostedAt?: Date | null;
    ledgerPostedAt?: Date | null;
  }): 'AWAITING_RECEIVE' | 'AWAITING_CLEAR' | 'APPROVED' | 'REJECTED' | 'OTHER' {
    if (row.status === CafeCashHandoverStatus.APPROVED) return 'APPROVED';
    if (row.status === CafeCashHandoverStatus.REJECTED) return 'REJECTED';
    if (row.status === CafeCashHandoverStatus.SUBMITTED) {
      if (row.unclearedPostedAt && !row.receivedAt) return 'AWAITING_RECEIVE';
      if (row.receivedAt && !row.ledgerPostedAt) return 'AWAITING_CLEAR';
      return 'AWAITING_RECEIVE';
    }
    return 'OTHER';
  }

  async getTreasurySummary(tenantId: string, _viewer?: AuthenticatedUser) {
    const balances = await this.getTreasuryBalances(tenantId);
    const submitted = await this.prisma.cafeCashHandover.findMany({
      where: { tenantId, status: CafeCashHandoverStatus.SUBMITTED },
      select: {
        id: true,
        actualCash: true,
        receivedAt: true,
        receivedCash: true,
        submittedBy: true,
        submittedAt: true,
        sessionId: true,
      },
    });
    let awaitingReceive = 0;
    let awaitingReceiveAmount = 0;
    let awaitingClear = 0;
    let awaitingClearAmount = 0;
    for (const h of submitted) {
      const amt = Number(h.actualCash ?? 0);
      if (!h.receivedAt) {
        awaitingReceive += 1;
        awaitingReceiveAmount += amt;
      } else {
        awaitingClear += 1;
        awaitingClearAmount += Number(h.receivedCash ?? h.actualCash ?? 0);
      }
    }
    return {
      balances: {
        counter: balances.counter,
        uncleared: balances.uncleared ?? 0,
        clearedCash: balances.cash,
        bank: balances.bank,
        ledgerReady: balances.ledgerReady,
      },
      handovers: {
        awaitingReceive,
        awaitingReceiveAmount: round2(awaitingReceiveAmount),
        awaitingClear,
        awaitingClearAmount: round2(awaitingClearAmount),
      },
    };
  }

  private shiftBillScope(scope?: { operatorUserId?: string; sessionId?: string }) {
    if (!scope?.operatorUserId && !scope?.sessionId) return {};
    if (scope.sessionId && scope.operatorUserId) {
      return {
        OR: [
          { cashSessionId: scope.sessionId },
          { billedByUserId: scope.operatorUserId },
        ],
      };
    }
    if (scope.sessionId) return { cashSessionId: scope.sessionId };
    return { billedByUserId: scope.operatorUserId };
  }

  private serializeSession<
    T extends {
      id: string;
      openingCash: unknown;
      openedAt?: Date | null;
      closedAt?: Date | null;
      businessDate?: Date;
      openedBy?: string | null;
      closedBy?: string | null;
    },
  >(session: T) {
    return {
      ...session,
      id: session.id,
      openingCash: Number(session.openingCash),
      openedAt: session.openedAt?.toISOString() ?? null,
      closedAt: session.closedAt?.toISOString() ?? null,
      openedBy: session.openedBy ?? null,
      closedBy: session.closedBy ?? null,
      businessDate: session.businessDate ? businessDateToStr(session.businessDate) : undefined,
    };
  }

  /** Any day’s row still marked OPEN (e.g. forgot close before midnight). */
  private async findOpenCounterSession(tenantId: string, operatorUserId?: string) {
    const row = await this.prisma.cafeCashSession.findFirst({
      where: {
        tenantId,
        status: CafeCashSessionStatus.OPEN,
        ...(operatorUserId ? { operatorUserId } : {}),
      },
      orderBy: { businessDate: 'desc' },
    });
    if (!row) return null;
    return this.serializeSession(normalizeCashSession(row));
  }

  /** Oldest OPEN shift on a calendar day before today (IST) — must close before billing today. */
  private async findPriorDayOpenCounterSession(
    tenantId: string,
    operatorUserId: string,
    calendarToday = todayIstDate(),
  ) {
    const { start: todayStart } = istDayRange(calendarToday);
    const row = await this.prisma.cafeCashSession.findFirst({
      where: {
        tenantId,
        operatorUserId,
        status: CafeCashSessionStatus.OPEN,
        businessDate: { lt: todayStart },
      },
      orderBy: { businessDate: 'asc' },
    });
    if (!row) return null;
    return this.serializeSession(normalizeCashSession(row));
  }

  /** Session to close: prior-day OPEN first, else today’s OPEN. */
  private async findOpenCounterSessionToClose(tenantId: string, operatorUserId: string) {
    const calendarToday = todayIstDate();
    const prior = await this.findPriorDayOpenCounterSession(tenantId, operatorUserId, calendarToday);
    if (prior) return prior;
    const today = await this.getSessionForOperatorDate(tenantId, calendarToday, operatorUserId);
    if (today?.status === CafeCashSessionStatus.OPEN) return today;
    return this.findOpenCounterSession(tenantId, operatorUserId);
  }

  private async getSessionForOperatorDate(
    tenantId: string,
    dateStr: string,
    operatorUserId: string,
  ) {
    const { businessDate } = istDayRange(dateStr);
    const row = await this.prisma.cafeCashSession.findUnique({
      where: {
        tenantId_businessDate_operatorUserId: {
          tenantId,
          businessDate,
          operatorUserId,
        },
      },
    });
    if (!row) return null;
    return this.serializeSession(normalizeCashSession(row));
  }

  private shiftSalesWindow(
    ctx: { shiftDateStr: string; calendarToday: string; carryover: boolean },
    session: { status: CafeCashSessionStatus; openedAt?: string | null; closedAt?: string | null } | null,
  ) {
    const { start, end } = istDayRange(ctx.shiftDateStr);
    if (session?.status === CafeCashSessionStatus.OPEN) {
      const from = session.openedAt ? new Date(String(session.openedAt)) : start;
      if (ctx.carryover) {
        return { from: start, to: new Date() };
      }
      return {
        from,
        to: session.closedAt ? new Date(String(session.closedAt)) : new Date(),
      };
    }
    if (ctx.carryover) {
      return { from: start, to: new Date() };
    }
    return { from: start, to: end };
  }

  /** Reliable IST calendar-day lookup (avoids Prisma @db.Date timezone mismatches). */
  private async getSessionForBusinessDate(tenantId: string, dateStr: string) {
    const rows = await this.prisma.cafeCashSession.findMany({
      where: { tenantId },
      orderBy: { businessDate: 'desc' },
      take: 14,
    });
    const session = rows.find((r) => businessDateToStr(r.businessDate) === dateStr);
    if (!session) return null;
    return this.serializeSession(normalizeCashSession(session));
  }

  async getTodaySession(tenantId: string, dateStr = todayIstDate()) {
    return this.getSessionForBusinessDate(tenantId, dateStr);
  }

  /** Submitted handover still awaiting manager/owner (even if session row was not updated). */
  private async findSubmittedHandoverForOperator(tenantId: string, operatorUserId: string) {
    return this.prisma.cafeCashHandover.findFirst({
      where: {
        tenantId,
        submittedBy: operatorUserId,
        status: CafeCashHandoverStatus.SUBMITTED,
      },
      orderBy: { submittedAt: 'desc' },
    });
  }

  /** Billing gate: this employee’s OPEN counter for today (IST). */
  async getBillingSnapshot(tenantId: string, operatorUserId: string) {
    const pending = await this.findPendingSettlement(tenantId, operatorUserId);
    if (pending) {
      return {
        billingStatus: CafeCashSessionStatus.CLOSED_PENDING,
        session: null as ReturnType<typeof this.serializeSession> | null,
        billingOpen: false,
        awaitingManagerApproval: true,
      };
    }
    const submitted = await this.findSubmittedHandoverForOperator(tenantId, operatorUserId);
    if (submitted) {
      let session: ReturnType<typeof this.serializeSession> | null = null;
      if (submitted.sessionId) {
        const row = await this.prisma.cafeCashSession.findFirst({
          where: { tenantId, id: String(submitted.sessionId) },
        });
        if (row) {
          if (row.status === CafeCashSessionStatus.OPEN) {
            const fixed = await this.prisma.cafeCashSession.update({
              where: { id: row.id },
              data: {
                status: CafeCashSessionStatus.CLOSED_PENDING,
                closedAt: submitted.submittedAt,
                closedBy: submitted.submittedBy,
              },
            });
            session = this.serializeSession(normalizeCashSession(fixed));
          } else {
            session = this.serializeSession(normalizeCashSession(row));
          }
        }
      }
      return {
        billingStatus: CafeCashSessionStatus.CLOSED_PENDING,
        session,
        billingOpen: false,
        awaitingManagerApproval: true,
      };
    }
    const calendarToday = todayIstDate();
    const priorOpen = await this.findPriorDayOpenCounterSession(
      tenantId,
      operatorUserId,
      calendarToday,
    );
    if (priorOpen) {
      return {
        billingStatus: CafeCashSessionStatus.NOT_OPENED,
        session: priorOpen,
        billingOpen: false,
      };
    }
    const todaySession = await this.getSessionForOperatorDate(
      tenantId,
      calendarToday,
      operatorUserId,
    );
    const open = todaySession?.status === CafeCashSessionStatus.OPEN;
    return {
      billingStatus: open
        ? CafeCashSessionStatus.OPEN
        : this.billingStatusForToday(todaySession, null),
      session: todaySession,
      billingOpen: open,
    };
  }

  private async findPendingSettlement(tenantId: string, operatorUserId?: string) {
    return this.prisma.cafeCashSession.findFirst({
      where: {
        tenantId,
        status: CafeCashSessionStatus.CLOSED_PENDING,
        ...(operatorUserId ? { operatorUserId } : {}),
      },
      orderBy: { businessDate: 'desc' },
    });
  }

  /** Billing / desk CTA: settled (APPROVED) days can open again; only OPEN allows sales. */
  private billingStatusForToday(
    deskSession: { status?: CafeCashSessionStatus } | null,
    pending: { businessDate: Date } | null,
    activeShift?: { status?: CafeCashSessionStatus } | null,
  ): CafeCashSessionStatus {
    if (pending) return CafeCashSessionStatus.CLOSED_PENDING;
    const candidates = [deskSession, activeShift];
    for (const s of candidates) {
      if (s?.status === CafeCashSessionStatus.OPEN) return CafeCashSessionStatus.OPEN;
      if (s?.status === CafeCashSessionStatus.CLOSED_PENDING) {
        return CafeCashSessionStatus.CLOSED_PENDING;
      }
    }
    return CafeCashSessionStatus.NOT_OPENED;
  }

  async getTodayCounter(tenantId: string, operatorUserId: string) {
    const calendarToday = todayIstDate();
    const billing = await this.getBillingSnapshot(tenantId, operatorUserId);
    const pending = await this.findPendingSettlement(tenantId, operatorUserId);
    const submitted = await this.findSubmittedHandoverForOperator(tenantId, operatorUserId);
    const awaitingApproval = Boolean(
      pending || submitted || billing.awaitingManagerApproval,
    );
    const priorOpen = awaitingApproval
      ? null
      : await this.findPriorDayOpenCounterSession(tenantId, operatorUserId, calendarToday);
    const pendingSession = pending
      ? this.serializeSession(normalizeCashSession(pending))
      : null;
    const shiftDateStr = priorOpen
      ? String(priorOpen.businessDate ?? calendarToday).slice(0, 10)
      : pending
        ? businessDateToStr(pending.businessDate)
        : submitted
          ? businessDateToStr(submitted.businessDate)
          : calendarToday;
    const carryover = Boolean(priorOpen) && !awaitingApproval;
    const session = billing.session ?? pendingSession;
    let shift: {
      openingCash: number;
      cashSales: number;
      cashExpenses: number;
      expectedInDrawer: number;
    } | undefined;
    let sales:
      | {
          billCount: number;
          totalSales: number;
          byPayment: Record<string, number>;
          topItems: Array<{ name: string; qty: number; amount: number }>;
        }
      | undefined;
    if (session) {
      const salesWindow = session.openedAt
        ? {
            from: new Date(String(session.openedAt)),
            to: session.closedAt ? new Date(String(session.closedAt)) : new Date(),
          }
        : (() => {
            const { start, end } = istDayRange(shiftDateStr);
            return { from: start, to: end };
          })();
      const scope = {
        operatorUserId,
        sessionId: session.id ? String(session.id) : undefined,
      };
      const preview = await this.computeHandoverSnapshot(
        tenantId,
        shiftDateStr,
        salesWindow,
        scope,
      );
      shift = {
        openingCash: preview.openingCash,
        cashSales: preview.cashSales,
        cashExpenses: preview.cashExpenses,
        expectedInDrawer: preview.expectedCash,
      };
      sales = await this.computeShiftSalesSummary(tenantId, salesWindow, scope);
    }
    const closeSession = await this.findOpenCounterSessionToClose(tenantId, operatorUserId);
    const closingShiftBusinessDate = closeSession
      ? sessionBusinessDateStr(closeSession)
      : shiftDateStr;
    const requiresLateCloseReason = closingShiftBusinessDate !== calendarToday;
    return {
      businessDate: calendarToday,
      operatorUserId,
      session,
      billingStatus: billing.billingStatus,
      billingOpen: billing.billingOpen,
      pendingSettlementDate: pending
        ? businessDateToStr(pending.businessDate)
        : submitted
          ? businessDateToStr(submitted.businessDate)
          : null,
      requiresPriorSettlement: carryover && !awaitingApproval,
      awaitingManagerApproval: awaitingApproval,
      shiftBusinessDate: shiftDateStr,
      closingShiftBusinessDate,
      requiresLateCloseReason,
      carryover,
      shift,
      sales,
    };
  }

  async getCounterDeskSummary(tenantId: string, operatorUserId: string) {
    const balances = await this.getTreasuryBalances(tenantId);
    const counter = await this.getTodayCounter(tenantId, operatorUserId);
    const calendarToday = todayIstDate();
    const todaySession = await this.getSessionForOperatorDate(
      tenantId,
      calendarToday,
      operatorUserId,
    );
    const pendingRow = await this.findPendingSettlement(tenantId, operatorUserId);
    const pendingSession = pendingRow
      ? this.serializeSession(normalizeCashSession(pendingRow))
      : null;
    const session = pendingSession
      ? pendingSession
      : counter.carryover
        ? counter.session
        : (todaySession ?? counter.session);
    const salesWindow = session?.openedAt
      ? {
          from: new Date(String(session.openedAt)),
          to: session.closedAt ? new Date(String(session.closedAt)) : new Date(),
        }
      : (() => {
          const { start, end } = istDayRange(counter.businessDate);
          return { from: start, to: end };
        })();
    const preview = await this.computeHandoverSnapshot(
      tenantId,
      counter.shiftBusinessDate,
      salesWindow,
      { operatorUserId, sessionId: session?.id ? String(session.id) : undefined },
    );
    const sales = await this.computeShiftSalesSummary(tenantId, salesWindow, {
      operatorUserId,
      sessionId: session?.id ? String(session.id) : undefined,
    });
    const closeSession = await this.findOpenCounterSessionToClose(tenantId, operatorUserId);
    const closingShiftBusinessDate = closeSession
      ? sessionBusinessDateStr(closeSession)
      : counter.shiftBusinessDate;
    const requiresLateCloseReason = closingShiftBusinessDate !== calendarToday;
    const shiftBusinessDate = pendingRow
      ? businessDateToStr(pendingRow.businessDate)
      : counter.shiftBusinessDate;
    return {
      businessDate: counter.businessDate,
      shiftBusinessDate,
      closingShiftBusinessDate,
      requiresLateCloseReason,
      carryover: pendingRow || counter.awaitingManagerApproval ? false : counter.carryover,
      requiresPriorSettlement:
        pendingRow || counter.awaitingManagerApproval ? false : counter.requiresPriorSettlement,
      awaitingManagerApproval: counter.awaitingManagerApproval,
      operatorUserId,
      session,
      todaySession: todaySession ? this.serializeSession(normalizeCashSession(todaySession)) : null,
      billingStatus: counter.billingStatus,
      billingOpen: counter.billingOpen,
      pendingSettlementDate: pendingRow ? businessDateToStr(pendingRow.businessDate) : null,
      balances,
      shift: {
        openingCash: preview.openingCash,
        cashSales: preview.cashSales,
        cashExpenses: preview.cashExpenses,
        expectedInDrawer: preview.expectedCash,
      },
      sales,
    };
  }

  async assertCounterOpen(tenantId: string, operatorUserId: string) {
    await this.assertStaffCheckedInForCounterOps(tenantId, operatorUserId);
    const snap = await this.getBillingSnapshot(tenantId, operatorUserId);
    if (snap.billingOpen && snap.session) {
      return snap.session;
    }
    const priorOpen = await this.findPriorDayOpenCounterSession(tenantId, operatorUserId);
    if (priorOpen) {
      const d = String(priorOpen.businessDate ?? '').slice(0, 10);
      throw new BadRequestException(
        `Close your counter shift from ${d} before billing today.`,
      );
    }
    throw new BadRequestException(
      'Your counter is not open. Open counter with opening cash before billing.',
    );
  }

  /** Operator-centric snapshot for work-state / gates (not calendar-first UX). */
  async getOperatorWorkSnapshot(tenantId: string, operatorUserId: string) {
    const billing = await this.getBillingSnapshot(tenantId, operatorUserId);
    const openRow = await this.prisma.cafeCashSession.findFirst({
      where: {
        tenantId,
        operatorUserId,
        status: CafeCashSessionStatus.OPEN,
      },
      orderBy: { businessDate: 'desc' },
    });
    const openSession = openRow
      ? {
          id: openRow.id,
          businessDate: businessDateToStr(openRow.businessDate),
          openedAt: openRow.openedAt?.toISOString() ?? null,
        }
      : null;
    const pending = await this.findPendingSettlement(tenantId, operatorUserId);
    let operatorCounterStatus: CafeCashSessionStatus = CafeCashSessionStatus.NOT_OPENED;
    if (billing.billingOpen) operatorCounterStatus = CafeCashSessionStatus.OPEN;
    else if (billing.awaitingManagerApproval || pending)
      operatorCounterStatus = CafeCashSessionStatus.CLOSED_PENDING;
    else if (openSession) operatorCounterStatus = CafeCashSessionStatus.OPEN;
    else if (billing.billingStatus) operatorCounterStatus = billing.billingStatus;

    return {
      billingOpen: billing.billingOpen,
      awaitingManagerApproval: Boolean(billing.awaitingManagerApproval),
      openSession,
      /** Must close existing OPEN session before opening another / billing on a new day. */
      openSessionBlocking: Boolean(openSession && !billing.billingOpen),
      operatorCounterStatus,
      sessionId: billing.session?.id ?? openSession?.id ?? null,
      accountingBusinessDate: openSession?.businessDate ?? todayIstDate(),
      openedAt: billing.session?.openedAt ?? openSession?.openedAt ?? null,
      pendingSettlementDate: pending ? businessDateToStr(pending.businessDate) : null,
    };
  }

  /** When login is linked to cafe staff roster, counter ops require today's check-in. */
  private async assertStaffCheckedInForCounterOps(tenantId: string, userId: string) {
    const login = await this.prisma.user.findFirst({
      where: { id: userId, tenantId },
      select: { mobile: true },
    });
    const mobile = login?.mobile?.replace(/\D/g, '').slice(-10);
    if (!mobile) return;
    const staff = await this.prisma.cafeStaff.findFirst({
      where: { tenantId, mobile, isActive: true },
      select: { id: true },
    });
    if (!staff) return;
    const workDate = new Date(todayIstDate());
    const att = await this.prisma.cafeStaffAttendance.findUnique({
      where: { staffId_workDate: { staffId: staff.id, workDate } },
    });
    if (!att?.checkIn || att.checkOut) {
      throw new BadRequestException(
        'ATTENDANCE_REQUIRED: Check in before using the counter.',
      );
    }
  }

  async assertOperatorCounterClosedForCheckout(tenantId: string, operatorUserId: string) {
    const open = await this.prisma.cafeCashSession.findFirst({
      where: {
        tenantId,
        operatorUserId,
        status: CafeCashSessionStatus.OPEN,
      },
    });
    if (open) {
      throw new BadRequestException(
        'COUNTER_OPEN: Close the counter before checking out.',
      );
    }
  }

  async openCounter(tenantId: string, userId: string, dto: OpenCafeCounterDto) {
    await this.assertStaffCheckedInForCounterOps(tenantId, userId);
    const dateStr = dto.businessDate?.trim() || todayIstDate();
    const { businessDate } = istDayRange(dateStr);
    const openAny = await this.prisma.cafeCashSession.findFirst({
      where: {
        tenantId,
        operatorUserId: userId,
        status: CafeCashSessionStatus.OPEN,
      },
      orderBy: { businessDate: 'desc' },
    });
    if (openAny) {
      const openDate = businessDateToStr(openAny.businessDate);
      const opened = openAny.openedAt?.toISOString() ?? '';
      throw new BadRequestException(
        `OPEN_SESSION_MUST_CLOSE: Counter still open (accounting date ${openDate}${opened ? `, opened ${opened}` : ''}). Close and settle this session first.`,
      );
    }
    const pending = await this.findPendingSettlement(tenantId, userId);
    if (pending) {
      const d = businessDateToStr(pending.businessDate);
      throw new BadRequestException(
        `Settlement for ${d} must be approved before opening a new shift`,
      );
    }
    const existing = await this.getSessionForOperatorDate(tenantId, dateStr, userId);
    if (existing?.status === CafeCashSessionStatus.OPEN) {
      return {
        session: existing,
        openedAt: existing.openedAt ?? new Date().toISOString(),
        alreadyOpen: true,
      };
    }
    if (existing?.status === CafeCashSessionStatus.CLOSED_PENDING) {
      throw new BadRequestException('Counter settlement is pending approval');
    }
    const now = new Date();
    const session = await this.prisma.cafeCashSession.upsert({
      where: {
        tenantId_businessDate_operatorUserId: {
          tenantId,
          businessDate,
          operatorUserId: userId,
        },
      },
      create: {
        tenantId,
        businessDate,
        operatorUserId: userId,
        status: CafeCashSessionStatus.OPEN,
        openingCash: dto.openingCash,
        openedAt: now,
        openedBy: userId,
        notes: dto.notes?.trim() || null,
      },
      update: {
        status: CafeCashSessionStatus.OPEN,
        openingCash: dto.openingCash,
        openedAt: now,
        openedBy: userId,
        closedAt: null,
        closedBy: null,
        notes: dto.notes?.trim() || null,
      },
    });
    await this.treasury.postOpenFloat(
      tenantId,
      session.id,
      Number(dto.openingCash),
      businessDate,
      userId,
      `open-float-${session.id}-${now.getTime()}`,
    );
    return { session: this.serializeSession(session), openedAt: now.toISOString() };
  }

  async closeCounter(
    tenantId: string,
    userId: string,
    dto: CloseCafeCounterDto,
    user: AuthenticatedUser,
  ) {
    const session = await this.findOpenCounterSessionToClose(tenantId, userId);
    const dateStr = session ? sessionBusinessDateStr(session) : todayIstDate();
    if (!session || session.status !== CafeCashSessionStatus.OPEN) {
      throw new BadRequestException('Your counter must be open to close and settle');
    }
    if (!session.openedAt) {
      throw new BadRequestException('Counter opening time missing — reopen counter');
    }
    const calendarToday = todayIstDate();
    const carryover = dateStr !== calendarToday;
    let lateReason =
      dto.lateCloseReason?.trim() ||
      dto.explanation?.match(/Late close\s*\([^)]*\):\s*([^|]+)/i)?.[1]?.trim() ||
      '';
    if (carryover && !lateReason) {
      const plainNote = dto.explanation?.trim();
      if (plainNote && plainNote.length >= 2) lateReason = plainNote;
    }
    if (carryover && !lateReason) {
      throw new BadRequestException('Late close reason is required when settling a prior day shift');
    }
    const closedAt = new Date();
    const salesWindow = this.shiftSalesWindow(
      { shiftDateStr: dateStr, calendarToday, carryover },
      session,
    );
    const snapshot = await this.computeHandoverSnapshot(
      tenantId,
      dateStr,
      { ...salesWindow, to: closedAt },
      { operatorUserId: userId, sessionId: String(session.id) },
    );
    const actualCash = round2(Number(dto.actualCash));
    const difference = round2(actualCash - snapshot.expectedCash);
    const combinedExplanation = carryover
      ? dto.explanation?.trim() || `Late close (${dateStr}): ${lateReason}`
      : dto.explanation?.trim() || null;
    if (Math.abs(difference) > 0.01 && !combinedExplanation) {
      throw new BadRequestException('Explanation required when actual cash differs from expected');
    }
    const { businessDate } = istDayRange(dateStr);
    if (dto.idempotencyKey) {
      const dup = await this.prisma.cafeCashHandover.findFirst({
        where: { tenantId, idempotencyKey: dto.idempotencyKey },
      });
      if (dup) return { handover: dup, session, duplicate: true };
    }
    const handover = await this.prisma.cafeCashHandover.create({
      data: {
        tenantId,
        sessionId: snapshot.sessionId,
        businessDate,
        status: CafeCashHandoverStatus.SUBMITTED,
        openingCash: snapshot.openingCash,
        cashSales: snapshot.cashSales,
        cashExpenses: snapshot.cashExpenses,
        otherOutflows: snapshot.otherOutflows,
        expectedCash: snapshot.expectedCash,
        actualCash,
        difference,
        explanation: combinedExplanation,
        submittedBy: userId,
        idempotencyKey: dto.idempotencyKey?.trim() || null,
      },
    });
    const updatedSession = await this.prisma.cafeCashSession.update({
      where: { id: String(session.id) },
      data: {
        status: CafeCashSessionStatus.CLOSED_PENDING,
        closedAt,
        closedBy: userId,
      },
    });
    await this.postHandoverUnclearedLedger(
      tenantId,
      handover.id,
      actualCash,
      businessDate,
      userId,
    );
    const needsOwner = isCafeShiftManagerRole(user) && !isCafeOwnerUser(user);
    return {
      session: this.serializeSession(updatedSession),
      handover: {
        ...handover,
        openingCash: Number(handover.openingCash),
        cashSales: Number(handover.cashSales),
        cashExpenses: Number(handover.cashExpenses),
        otherOutflows: Number(handover.otherOutflows),
        expectedCash: Number(handover.expectedCash),
        actualCash: Number(handover.actualCash),
        difference: Number(handover.difference),
      },
      closedAt: closedAt.toISOString(),
      duplicate: false,
      autoApproved: false,
      approvalHint: needsOwner
        ? 'Owner must approve before cash moves to office account'
        : 'Manager must approve before cash moves to office account',
    };
  }

  async upsertSession(_tenantId: string, _dto: UpsertCafeCashSessionDto) {
    throw new BadRequestException('Use POST /cafe/cash/counter/open for per-employee counter shifts');
  }

  async computeHandoverSnapshot(
    tenantId: string,
    dateStr: string,
    window?: { from: Date; to: Date },
    scope?: { operatorUserId?: string; sessionId?: string },
  ) {
    const { start, end, businessDate } = istDayRange(dateStr);
    let session =
      scope?.sessionId
        ? await this.prisma.cafeCashSession.findFirst({
            where: { id: scope.sessionId, tenantId },
          })
        : null;
    if (!session && scope?.operatorUserId) {
      session = await this.prisma.cafeCashSession.findUnique({
        where: {
          tenantId_businessDate_operatorUserId: {
            tenantId,
            businessDate,
            operatorUserId: scope.operatorUserId,
          },
        },
      });
    }
    const openingCash = session ? Number(session.openingCash) : 0;
    const rangeStart = window?.from ?? start;
    const rangeEnd = window?.to ?? end;

    const cashBills = await this.prisma.cafeBill.aggregate({
      where: {
        tenantId,
        payMethod: CafePaymentMethod.CASH,
        createdAt: { gte: rangeStart, lte: rangeEnd },
        ...this.shiftBillScope(scope),
      },
      _sum: { total: true },
    });
    const cashSales = round2(Number(cashBills._sum.total ?? 0));

    const cashExpensesAgg = await this.prisma.cafeExpense.aggregate({
      where: {
        tenantId,
        status: CafeExpenseStatus.APPROVED,
        paymentMethod: { equals: 'CASH', mode: 'insensitive' },
        expenseDate: businessDate,
      },
      _sum: { amount: true },
    });
    const cashExpenses = round2(Number(cashExpensesAgg._sum.amount ?? 0));

    const otherOutflows = 0;

    const expectedCash = round2(openingCash + cashSales - cashExpenses - otherOutflows);
    return {
      businessDate: dateStr,
      openingCash,
      cashSales,
      cashExpenses,
      otherOutflows,
      expectedCash,
      sessionId: session?.id ?? null,
      windowStart: rangeStart.toISOString(),
      windowEnd: rangeEnd.toISOString(),
      sessionStatus: session?.status ?? null,
      openedAt: session?.openedAt?.toISOString() ?? null,
      closedAt: session?.closedAt?.toISOString() ?? null,
    };
  }

  async computeShiftSalesSummary(
    tenantId: string,
    window: { from: Date; to: Date },
    scope?: { operatorUserId?: string; sessionId?: string },
  ) {
    const bills = await this.prisma.cafeBill.findMany({
      where: {
        tenantId,
        createdAt: { gte: window.from, lte: window.to },
        ...this.shiftBillScope(scope),
      },
      select: { payMethod: true, total: true, orderId: true },
    });
    const byPayment: Record<string, number> = {};
    let totalSales = 0;
    for (const b of bills) {
      const amt = round2(Number(b.total));
      totalSales = round2(totalSales + amt);
      const key = String(b.payMethod);
      byPayment[key] = round2((byPayment[key] ?? 0) + amt);
    }
    const orderIds = bills.map((b) => b.orderId);
    const itemMap = new Map<string, { qty: number; amount: number }>();
    if (orderIds.length > 0) {
      const lines = await this.prisma.cafeOrderLine.findMany({
        where: { orderId: { in: orderIds } },
        select: { itemName: true, quantity: true, lineTotal: true },
      });
      for (const line of lines) {
        const name = line.itemName.trim() || 'Item';
        const prev = itemMap.get(name) ?? { qty: 0, amount: 0 };
        itemMap.set(name, {
          qty: round2(prev.qty + Number(line.quantity)),
          amount: round2(prev.amount + Number(line.lineTotal)),
        });
      }
    }
    const topItems = [...itemMap.entries()]
      .map(([name, v]) => ({ name, qty: v.qty, amount: v.amount }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 10);
    return {
      billCount: bills.length,
      totalSales,
      byPayment,
      topItems,
      windowStart: window.from.toISOString(),
      windowEnd: window.to.toISOString(),
    };
  }

  async handoverPreview(tenantId: string, businessDate: string) {
    const session = await this.getTodaySession(tenantId, businessDate);
    const window =
      session?.openedAt
        ? {
            from: new Date(String(session.openedAt)),
            to: session.closedAt ? new Date(String(session.closedAt)) : new Date(),
          }
        : undefined;
    const snapshot = await this.computeHandoverSnapshot(tenantId, businessDate, window);
    return { preview: snapshot, session };
  }

  async submitHandover(tenantId: string, userId: string, dto: SubmitCafeCashHandoverDto) {
    if (dto.idempotencyKey) {
      const dup = await this.prisma.cafeCashHandover.findFirst({
        where: { tenantId, idempotencyKey: dto.idempotencyKey },
      });
      if (dup) return { handover: dup, duplicate: true };
    }
    const snapshot = await this.computeHandoverSnapshot(tenantId, dto.businessDate);
    const actualCash = round2(Number(dto.actualCash));
    const difference = round2(actualCash - snapshot.expectedCash);
    if (Math.abs(difference) > 0.01 && !(dto.explanation?.trim())) {
      throw new BadRequestException('Explanation required when actual cash differs from expected');
    }
    const { businessDate } = istDayRange(dto.businessDate);
    const handover = await this.prisma.cafeCashHandover.create({
      data: {
        tenantId,
        sessionId: snapshot.sessionId,
        businessDate,
        status: CafeCashHandoverStatus.SUBMITTED,
        openingCash: snapshot.openingCash,
        cashSales: snapshot.cashSales,
        cashExpenses: snapshot.cashExpenses,
        otherOutflows: snapshot.otherOutflows,
        expectedCash: snapshot.expectedCash,
        actualCash,
        difference,
        explanation: dto.explanation?.trim() || null,
        submittedBy: userId,
        idempotencyKey: dto.idempotencyKey?.trim() || null,
      },
    });
    await this.postHandoverUnclearedLedger(
      tenantId,
      handover.id,
      actualCash,
      businessDate,
      userId,
    );
    return { handover, duplicate: false };
  }

  async listHandovers(tenantId: string, viewer?: AuthenticatedUser) {
    const handovers = await this.prisma.cafeCashHandover.findMany({
      where: { tenantId },
      orderBy: { submittedAt: 'desc' },
      take: 50,
    });
    const submitterIds = [
      ...new Set(handovers.map((h) => h.submittedBy).filter((id): id is string => Boolean(id))),
    ];
    const submitters =
      submitterIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: submitterIds }, tenantId },
            include: {
              userRoles: {
                include: {
                  role: {
                    include: {
                      rolePermissions: { include: { permission: true } },
                    },
                  },
                },
              },
            },
          })
        : [];
    const submitterById = new Map(
      submitters.map((u) => [u.id, cafeHandoverActorFromDbRoles(u.id, u.userRoles)]),
    );
    const mapped = handovers.map((h) => ({
      ...h,
      openingCash: Number(h.openingCash),
      cashSales: Number(h.cashSales),
      cashExpenses: Number(h.cashExpenses),
      otherOutflows: Number(h.otherOutflows),
      expectedCash: Number(h.expectedCash),
      actualCash: Number(h.actualCash),
      difference: Number(h.difference),
      receivedCash: h.receivedCash != null ? Number(h.receivedCash) : null,
      submittedByUserId: h.submittedBy,
      handoverStage: this.handoverStage(h),
    }));
    if (!viewer) return { handovers: mapped };
    const filtered = mapped.filter((h) => {
      if (h.status !== CafeCashHandoverStatus.SUBMITTED) return true;
      if (h.submittedBy === viewer.id) return false;
      const submitter = h.submittedBy ? submitterById.get(h.submittedBy) : undefined;
      if (!submitter) {
        return isCafeOwnerUser(viewer) || isCafeManagerUser(viewer);
      }
      return approverMeetsHandoverRule(viewer, submitter).ok;
    });
    const withMeta = filtered.map((h) => ({
      ...h,
      settlementType: h.sessionId ? 'COUNTER_SETTLEMENT' : 'HANDOVER',
    }));
    return { handovers: withMeta };
  }

  private async loadHandoverSubmitter(tenantId: string, submitterId: string | null) {
    if (!submitterId) return null;
    const submitter = await this.prisma.user.findFirst({
      where: { id: submitterId, tenantId },
      include: {
        userRoles: {
          include: {
            role: {
              include: {
                rolePermissions: { include: { permission: true } },
              },
            },
          },
        },
      },
    });
    if (!submitter) return null;
    return cafeHandoverActorFromDbRoles(submitter.id, submitter.userRoles);
  }

  async receiveHandover(
    tenantId: string,
    id: string,
    receiver: AuthenticatedUser,
    dto: { receivedCash: number; managerNotes?: string },
  ) {
    const row = await this.prisma.cafeCashHandover.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException('Handover not found');
    if (row.status !== CafeCashHandoverStatus.SUBMITTED) {
      throw new BadRequestException('Handover is not awaiting receipt');
    }
    if (row.receivedAt) {
      throw new BadRequestException('Cash already received for this handover');
    }
    const submitterAuth = await this.loadHandoverSubmitter(tenantId, row.submittedBy);
    if (!submitterAuth) throw new BadRequestException('Submitter not found');
    const rule = approverMeetsHandoverRule(receiver, submitterAuth);
    if (!rule.ok) {
      throw new BadRequestException(rule.reason ?? 'Not allowed to receive this settlement');
    }
    const receivedCash = round2(Number(dto.receivedCash));
    const handover = await this.prisma.cafeCashHandover.update({
      where: { id },
      data: {
        receivedCash,
        receivedBy: receiver.id,
        receivedAt: new Date(),
        receiveNotes: dto.managerNotes?.trim() || null,
      },
    });
    return {
      handover: {
        ...handover,
        actualCash: Number(handover.actualCash),
        receivedCash: Number(handover.receivedCash ?? 0),
        handoverStage: this.handoverStage(handover),
      },
    };
  }

  async approveHandover(tenantId: string, id: string, approver: AuthenticatedUser) {
    const row = await this.prisma.cafeCashHandover.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException('Handover not found');
    if (row.status !== CafeCashHandoverStatus.SUBMITTED) {
      throw new BadRequestException('Handover is not pending review');
    }
    const submitterAuth = await this.loadHandoverSubmitter(tenantId, row.submittedBy);
    if (!submitterAuth) throw new BadRequestException('Submitter not found');
    const rule = approverMeetsHandoverRule(approver, submitterAuth);
    if (!rule.ok) {
      throw new BadRequestException(rule.reason ?? 'Not allowed to approve this settlement');
    }
    const usesUncleared = Boolean(row.unclearedPostedAt);
    if (usesUncleared && !row.receivedAt) {
      throw new BadRequestException(
        'HANDOVER_RECEIVE_REQUIRED: Confirm cash received before clearing to office cash.',
      );
    }
    const userId = approver.id;
    const clearAmount = round2(
      Number(row.receivedCash ?? row.actualCash ?? 0),
    );
    const handover = await this.prisma.cafeCashHandover.update({
      where: { id },
      data: {
        status: CafeCashHandoverStatus.APPROVED,
        reviewedBy: userId,
        reviewedAt: new Date(),
      },
    });
    if (row.sessionId) {
      await this.prisma.cafeCashSession.update({
        where: { id: row.sessionId },
        data: { status: CafeCashSessionStatus.APPROVED },
      });
    }
    if (usesUncleared) {
      if (!row.ledgerPostedAt) {
        try {
          await this.treasury.postUnclearedToCash(
            tenantId,
            id,
            clearAmount,
            row.businessDate,
            userId,
          );
          await this.prisma.cafeCashHandover.update({
            where: { id },
            data: { ledgerPostedAt: new Date() },
          });
        } catch {
          throw new BadRequestException(
            'Treasury ledger unavailable — run cafe uncleared cash migration',
          );
        }
      }
    } else if (!row.ledgerPostedAt) {
      await this.postHandoverLedger(tenantId, id, Number(row.actualCash), row.businessDate, userId);
    }
    return { handover };
  }

  async rejectHandover(tenantId: string, id: string, userId: string, reason: string) {
    const row = await this.prisma.cafeCashHandover.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException('Handover not found');
    if (row.status !== CafeCashHandoverStatus.SUBMITTED) {
      throw new BadRequestException('Handover is not pending review');
    }
    if (row.unclearedPostedAt && !row.ledgerPostedAt) {
      try {
        await this.treasury.postUnclearedBackToCounter(
          tenantId,
          id,
          Number(row.actualCash),
          row.businessDate,
          userId,
        );
      } catch {
        /* migration missing */
      }
    }
    const handover = await this.prisma.cafeCashHandover.update({
      where: { id },
      data: {
        status: CafeCashHandoverStatus.REJECTED,
        reviewedBy: userId,
        reviewedAt: new Date(),
        rejectionReason: reason.trim(),
      },
    });
    if (row.sessionId) {
      await this.prisma.cafeCashSession.update({
        where: { id: row.sessionId },
        data: {
          status: CafeCashSessionStatus.OPEN,
          closedAt: null,
          closedBy: null,
        },
      });
    }
    return { handover };
  }

  async createDeposit(tenantId: string, userId: string, dto: CreateCafeBankDepositDto) {
    const account = await this.bankAccounts.getById(tenantId, dto.bankAccountId);
    if (dto.idempotencyKey) {
      const dup = await this.prisma.cafeBankDeposit.findFirst({
        where: { tenantId, idempotencyKey: dto.idempotencyKey },
      });
      if (dup) return { deposit: dup, duplicate: true };
    }
    const deposit = await this.prisma.cafeBankDeposit.create({
      data: {
        tenantId,
        bankAccountId: account.id,
        amount: dto.amount,
        bankName: account.bankName,
        depositDate: new Date(dto.depositDate),
        referenceNo: dto.referenceNo?.trim() || null,
        slipUrl: dto.slipUrl?.trim() || null,
        notes: dto.notes?.trim() || null,
        status: CafeBankDepositStatus.SUBMITTED,
        submittedBy: userId,
        idempotencyKey: dto.idempotencyKey?.trim() || null,
      },
    });
    return { deposit: { ...deposit, amount: Number(deposit.amount) }, duplicate: false };
  }

  async listDeposits(tenantId: string) {
    const deposits = await this.prisma.cafeBankDeposit.findMany({
      where: { tenantId },
      orderBy: { submittedAt: 'desc' },
      take: 50,
    });
    return { deposits: deposits.map((d) => ({ ...d, amount: Number(d.amount) })) };
  }

  async approveDeposit(tenantId: string, id: string, userId: string) {
    const row = await this.prisma.cafeBankDeposit.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException('Deposit not found');
    if (row.status !== CafeBankDepositStatus.SUBMITTED) {
      throw new BadRequestException('Deposit is not pending approval');
    }
    const deposit = await this.prisma.cafeBankDeposit.update({
      where: { id },
      data: { status: CafeBankDepositStatus.APPROVED, reviewedBy: userId, reviewedAt: new Date() },
    });
    return { deposit };
  }

  async verifyDeposit(tenantId: string, id: string, userId: string) {
    const row = await this.prisma.cafeBankDeposit.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException('Deposit not found');
    if (row.status !== CafeBankDepositStatus.APPROVED) {
      throw new BadRequestException('Deposit must be approved before verification');
    }
    const deposit = await this.prisma.cafeBankDeposit.update({
      where: { id },
      data: {
        status: CafeBankDepositStatus.VERIFIED,
        reviewedBy: userId,
        verifiedAt: new Date(),
      },
    });
    const bankAccountId =
      row.bankAccountId ??
      (await this.bankAccounts.requireDefault(tenantId)).id;
    await this.treasury.postBankDepositVerified(
      tenantId,
      id,
      Number(row.amount),
      row.depositDate,
      userId,
      bankAccountId,
    );
    return { deposit };
  }

  async rejectDeposit(tenantId: string, id: string, userId: string, reason: string) {
    const row = await this.prisma.cafeBankDeposit.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException('Deposit not found');
    if (row.status === CafeBankDepositStatus.VERIFIED) {
      throw new BadRequestException('Verified deposits cannot be rejected');
    }
    const deposit = await this.prisma.cafeBankDeposit.update({
      where: { id },
      data: {
        status: CafeBankDepositStatus.REJECTED,
        reviewedBy: userId,
        reviewedAt: new Date(),
        rejectionReason: reason.trim(),
      },
    });
    return { deposit };
  }

  async createExpense(tenantId: string, userId: string, dto: CreateCafeExpenseDto) {
    const expense = await this.prisma.cafeExpense.create({
      data: {
        tenantId,
        category: dto.category.trim(),
        amount: dto.amount,
        paymentMethod: dto.paymentMethod.trim().toUpperCase(),
        bankAccountId: dto.bankAccountId?.trim() || null,
        expenseDate: new Date(dto.expenseDate),
        vendor: dto.vendor?.trim() || null,
        notes: dto.notes?.trim() || null,
        receiptUrl: dto.receiptUrl?.trim() || null,
        status: CafeExpenseStatus.DRAFT,
        submittedBy: userId,
      },
    });
    return { expense: { ...expense, amount: Number(expense.amount) } };
  }

  async listExpenses(tenantId: string, status?: CafeExpenseStatus) {
    const expenses = await this.prisma.cafeExpense.findMany({
      where: { tenantId, ...(status ? { status } : {}) },
      orderBy: { expenseDate: 'desc' },
      take: 100,
    });
    return { expenses: expenses.map((e) => ({ ...e, amount: Number(e.amount) })) };
  }

  async submitExpense(tenantId: string, id: string) {
    const row = await this.prisma.cafeExpense.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException('Expense not found');
    if (row.status !== CafeExpenseStatus.DRAFT && row.status !== CafeExpenseStatus.REJECTED) {
      throw new BadRequestException('Expense cannot be submitted');
    }
    const expense = await this.prisma.cafeExpense.update({
      where: { id },
      data: { status: CafeExpenseStatus.SUBMITTED, submittedAt: new Date() },
    });
    return { expense };
  }

  async approveExpense(tenantId: string, id: string, userId: string) {
    const row = await this.prisma.cafeExpense.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException('Expense not found');
    if (row.status !== CafeExpenseStatus.SUBMITTED) {
      throw new BadRequestException('Expense is not pending approval');
    }
    const expense = await this.prisma.cafeExpense.update({
      where: { id },
      data: {
        status: CafeExpenseStatus.APPROVED,
        reviewedBy: userId,
        reviewedAt: new Date(),
      },
    });
    const pay = row.paymentMethod.toUpperCase();
    if (pay === 'CASH') {
      await this.treasury.postExpenseCashFromCounter(
        tenantId,
        id,
        Number(row.amount),
        row.expenseDate,
        userId,
      );
    } else if (pay === 'UPI' || pay === 'BANK' || pay === 'CARD') {
      const bankId =
        row.bankAccountId ?? (await this.bankAccounts.requireDefault(tenantId)).id;
      await this.treasury.postExpenseFromBank(
        tenantId,
        id,
        Number(row.amount),
        row.expenseDate,
        bankId,
        userId,
      );
    }
    return { expense };
  }

  async rejectExpense(tenantId: string, id: string, userId: string, reason: string) {
    const row = await this.prisma.cafeExpense.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException('Expense not found');
    if (row.status !== CafeExpenseStatus.SUBMITTED) {
      throw new BadRequestException('Expense is not pending approval');
    }
    const expense = await this.prisma.cafeExpense.update({
      where: { id },
      data: {
        status: CafeExpenseStatus.REJECTED,
        reviewedBy: userId,
        reviewedAt: new Date(),
        rejectionReason: reason.trim(),
      },
    });
    return { expense };
  }

  /** Pending items this user can act on (handover filtered by approval rules). */
  async pendingCountsForViewer(tenantId: string, viewer: AuthenticatedUser) {
    const { handovers } = await this.listHandovers(tenantId, viewer);
    const handover = handovers.filter((h) => h.status === CafeCashHandoverStatus.SUBMITTED).length;
    const [deposit, expense, purchaseCash] = await Promise.all([
      this.prisma.cafeBankDeposit.count({
        where: { tenantId, status: CafeBankDepositStatus.SUBMITTED },
      }),
      this.prisma.cafeExpense.count({
        where: { tenantId, status: CafeExpenseStatus.SUBMITTED },
      }),
      this.countPendingPurchaseCashPayments(tenantId),
    ]);
    const submitted = handovers.filter((h) => h.status === CafeCashHandoverStatus.SUBMITTED);
    const handoverAwaitingReceive = submitted.filter(
      (h) => h.handoverStage === 'AWAITING_RECEIVE',
    ).length;
    const handoverAwaitingClear = submitted.filter(
      (h) => h.handoverStage === 'AWAITING_CLEAR',
    ).length;
    const handoverLatestAt = submitted.reduce<string | null>((max, h) => {
      const at = h.submittedAt ? new Date(String(h.submittedAt)).toISOString() : null;
      if (!at) return max;
      if (!max || at > max) return at;
      return max;
    }, null);
    return {
      handover,
      handoverAwaitingReceive,
      handoverAwaitingClear,
      deposit,
      expense,
      purchaseCash,
      total: handover + deposit + expense + purchaseCash,
      handoverLatestAt,
    };
  }

  /** Biller: ping managers/owner that settlement approval is needed (bumps handover submittedAt). */
  async nudgeSettlementApproval(tenantId: string, operatorUserId: string) {
    const pending = await this.findPendingSettlement(tenantId, operatorUserId);
    if (!pending) {
      throw new BadRequestException('No settlement is waiting for approval');
    }
    const handover = await this.prisma.cafeCashHandover.findFirst({
      where: {
        tenantId,
        sessionId: String(pending.id),
        status: CafeCashHandoverStatus.SUBMITTED,
      },
      orderBy: { submittedAt: 'desc' },
    });
    if (!handover) {
      throw new BadRequestException('Settlement record not found — contact manager');
    }
    const nudgedAt = new Date();
    await this.prisma.cafeCashHandover.update({
      where: { id: handover.id },
      data: { submittedAt: nudgedAt },
    });
    return {
      handoverId: handover.id,
      nudgedAt: nudgedAt.toISOString(),
      shiftDate: businessDateToStr(pending.businessDate),
    };
  }

  private async countPendingPurchaseCashPayments(tenantId: string): Promise<number> {
    try {
      return await this.prisma.cafePurchasePayment.count({
        where: { tenantId, status: CafePurchasePaymentStatus.PENDING },
      });
    } catch {
      return 0;
    }
  }

  async pendingCounts(tenantId: string) {
    const [handover, deposit, expense, purchaseCash] = await Promise.all([
      this.prisma.cafeCashHandover.count({
        where: { tenantId, status: CafeCashHandoverStatus.SUBMITTED },
      }),
      this.prisma.cafeBankDeposit.count({
        where: { tenantId, status: CafeBankDepositStatus.SUBMITTED },
      }),
      this.prisma.cafeExpense.count({
        where: { tenantId, status: CafeExpenseStatus.SUBMITTED },
      }),
      this.countPendingPurchaseCashPayments(tenantId),
    ]);
    return {
      handover,
      deposit,
      expense,
      purchaseCash,
      total: handover + deposit + expense + purchaseCash,
    };
  }
}
