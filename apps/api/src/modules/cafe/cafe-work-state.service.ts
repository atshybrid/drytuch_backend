import { Injectable } from '@nestjs/common';
import { CafeCashSessionStatus } from '@prisma/client';
import type { AuthenticatedUser } from '@gumasta/types';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CafeCashService } from './cafe-cash.service';
import { isCafeOwnerUser } from './cafe-user.util';

export type CafeWorkStateCode =
  | 'ATTENDANCE_REQUIRED'
  | 'ATTENDANCE_CHECKED_OUT'
  | 'OPEN_SESSION_MUST_CLOSE'
  | 'SETTLEMENT_PENDING_APPROVAL'
  | 'COUNTER_OPEN'
  | 'COUNTER_NOT_OPEN'
  | 'BILLING_ALLOWED'
  | 'CHECKOUT_COUNTER_OPEN'
  | 'NO_STAFF_ROSTER'
  | 'OWNER_NO_COUNTER';

function todayIstDate() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

@Injectable()
export class CafeWorkStateService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cash: CafeCashService,
  ) {}

  private async resolveStaffForUser(tenantId: string, userId: string) {
    const login = await this.prisma.user.findFirst({
      where: { id: userId, tenantId },
      select: { mobile: true },
    });
    const mobile = login?.mobile?.replace(/\D/g, '').slice(-10);
    if (!mobile) return null;
    return this.prisma.cafeStaff.findFirst({
      where: { tenantId, mobile, isActive: true },
      select: { id: true, name: true },
    });
  }

  /** Authoritative operational state for the logged-in employee (counter operators). */
  async getMyWorkState(tenantId: string, user: AuthenticatedUser) {
    const perms = user.permissions ?? [];
    const canBill = perms.includes('cafe.billing');
    const canCounter =
      perms.includes('cafe.cash.shift') ||
      perms.includes('cafe.cash.manage') ||
      perms.includes('cafe.billing');

    if (isCafeOwnerUser(user)) {
      return {
        role: 'owner' as const,
        attendance: { status: 'NOT_APPLICABLE' as const },
        counter: { status: 'NOT_APPLICABLE' as const },
        billing: { allowed: false, reason: 'OWNER_NO_COUNTER' as CafeWorkStateCode },
        checkout: { allowed: true },
        blockers: [] as Array<{ code: CafeWorkStateCode; message: string }>,
        labels: { counterUi: 'Owner — treasury & approvals' },
      };
    }

    const staff = await this.resolveStaffForUser(tenantId, user.id);
    const workDate = new Date(todayIstDate());
    const attendanceRow = staff
      ? await this.prisma.cafeStaffAttendance.findUnique({
          where: { staffId_workDate: { staffId: staff.id, workDate } },
        })
      : null;

    let attendanceStatus: 'NOT_CHECKED_IN' | 'CHECKED_IN' | 'CHECKED_OUT' | 'NOT_LINKED' =
      'NOT_LINKED';
    if (staff) {
      if (attendanceRow?.checkOut) attendanceStatus = 'CHECKED_OUT';
      else if (attendanceRow?.checkIn) attendanceStatus = 'CHECKED_IN';
      else attendanceStatus = 'NOT_CHECKED_IN';
    }

    const snap = await this.cash.getOperatorWorkSnapshot(tenantId, user.id);
    const blockers: Array<{ code: CafeWorkStateCode; message: string }> = [];

    if (snap.openSessionBlocking && snap.openSession) {
      blockers.push({
        code: 'OPEN_SESSION_MUST_CLOSE',
        message: `Counter still open for this shift (accounting date ${snap.openSession.businessDate}). Close and settle before starting another session.`,
      });
    }
    if (snap.awaitingManagerApproval) {
      blockers.push({
        code: 'SETTLEMENT_PENDING_APPROVAL',
        message: 'Settlement submitted — waiting for manager verification.',
      });
    }
    if (staff && attendanceStatus === 'NOT_CHECKED_IN' && canCounter) {
      blockers.push({
        code: 'ATTENDANCE_REQUIRED',
        message: 'Check in before opening the counter.',
      });
    }

    const billingAllowed =
      canBill &&
      attendanceStatus === 'CHECKED_IN' &&
      snap.billingOpen &&
      !snap.openSessionBlocking &&
      !snap.awaitingManagerApproval;

    if (canBill && !billingAllowed) {
      if (attendanceStatus !== 'CHECKED_IN' && staff) {
        blockers.push({
          code: 'ATTENDANCE_REQUIRED',
          message: 'Check in before creating a sale.',
        });
      } else if (!snap.billingOpen) {
        blockers.push({
          code: 'COUNTER_NOT_OPEN',
          message: 'Open your counter before creating a sale.',
        });
      }
    }

    const checkoutAllowed =
      !staff ||
      (attendanceStatus === 'CHECKED_IN' &&
        snap.operatorCounterStatus !== CafeCashSessionStatus.OPEN);

    if (staff && attendanceStatus === 'CHECKED_IN' && snap.operatorCounterStatus === 'OPEN') {
      blockers.push({
        code: 'CHECKOUT_COUNTER_OPEN',
        message: 'Close the counter before checking out.',
      });
    }

    let counterUi = 'Counter closed';
    if (snap.awaitingManagerApproval) counterUi = 'Settlement pending verification';
    else if (snap.billingOpen) counterUi = 'Counter open';
    else if (snap.openSession) counterUi = 'Open session — close required';
    else if (attendanceStatus === 'NOT_CHECKED_IN' && staff) counterUi = 'Check in first';

    return {
      staff: staff ? { id: staff.id, name: staff.name } : null,
      attendance: {
        status: attendanceStatus,
        checkedInAt: attendanceRow?.checkIn?.toISOString() ?? null,
        checkedOutAt: attendanceRow?.checkOut?.toISOString() ?? null,
      },
      counter: {
        status: snap.operatorCounterStatus,
        sessionId: snap.sessionId,
        businessDate: snap.accountingBusinessDate,
        openedAt: snap.openedAt,
        billingOpen: snap.billingOpen,
        openSession: snap.openSession,
        awaitingManagerApproval: snap.awaitingManagerApproval,
        pendingSettlementDate: snap.pendingSettlementDate,
      },
      billing: {
        allowed: billingAllowed,
        reason: billingAllowed ? null : (blockers[0]?.code ?? 'COUNTER_NOT_OPEN'),
      },
      checkout: {
        allowed: checkoutAllowed,
        reason: checkoutAllowed ? null : 'CHECKOUT_COUNTER_OPEN',
      },
      blockers,
      labels: { counterUi },
      accountingDate: todayIstDate(),
    };
  }
}
