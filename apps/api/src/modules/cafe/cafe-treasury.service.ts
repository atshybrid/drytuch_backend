import { BadRequestException, Injectable } from '@nestjs/common';
import {
  CafeTreasuryAccount,
  CafeTreasuryEntryType,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

@Injectable()
export class CafeTreasuryService {
  constructor(private readonly prisma: PrismaService) {}

  async getBalances(tenantId: string) {
    const rows = await this.prisma.cafeTreasuryLedgerEntry.groupBy({
      by: ['account'],
      where: { tenantId },
      _sum: { amount: true },
    });
    const map: Record<CafeTreasuryAccount, number> = {
      COUNTER: 0,
      UNCLEARED: 0,
      CASH: 0,
      BANK: 0,
    };
    for (const r of rows) {
      map[r.account] = round2(Number(r._sum.amount ?? 0));
    }
    return {
      counter: map.COUNTER,
      uncleared: map.UNCLEARED,
      cash: map.CASH,
      bank: map.BANK,
      accounts: map,
    };
  }

  private async hasIdempotency(tenantId: string, key: string) {
    const existing = await this.prisma.cafeTreasuryLedgerEntry.findFirst({
      where: { tenantId, idempotencyKey: key },
    });
    return !!existing;
  }

  async postDelta(
    tenantId: string,
    line: {
      account: CafeTreasuryAccount;
      bankAccountId?: string;
      amount: number;
      entryType: CafeTreasuryEntryType;
      refType?: string;
      refId?: string;
      businessDate: Date;
      notes?: string;
      createdBy?: string;
      idempotencyKey: string;
    },
  ) {
    if (await this.hasIdempotency(tenantId, line.idempotencyKey)) {
      return { skipped: true as const };
    }
    await this.prisma.cafeTreasuryLedgerEntry.create({
      data: {
        tenantId,
        account: line.account,
        bankAccountId: line.bankAccountId ?? null,
        amount: round2(line.amount),
        entryType: line.entryType,
        refType: line.refType ?? null,
        refId: line.refId ?? null,
        businessDate: line.businessDate,
        notes: line.notes?.trim() || null,
        createdBy: line.createdBy ?? null,
        idempotencyKey: line.idempotencyKey,
      },
    });
    return { skipped: false as const };
  }

  async postTransfer(
    tenantId: string,
    from: CafeTreasuryAccount,
    to: CafeTreasuryAccount,
    amount: number,
    entryType: CafeTreasuryEntryType,
    refType: string,
    refId: string,
    businessDate: Date,
    userId: string,
    idempotencyPrefix: string,
    bankAccountId?: string,
  ) {
    const amt = round2(amount);
    if (amt <= 0) return { skipped: true as const };
    if (await this.hasIdempotency(tenantId, `${idempotencyPrefix}-from`)) {
      return { skipped: true as const };
    }
    await this.prisma.$transaction([
      this.prisma.cafeTreasuryLedgerEntry.create({
        data: {
          tenantId,
          account: from,
          amount: -amt,
          entryType,
          refType,
          refId,
          businessDate,
          createdBy: userId,
          idempotencyKey: `${idempotencyPrefix}-from`,
        },
      }),
      this.prisma.cafeTreasuryLedgerEntry.create({
        data: {
          tenantId,
          account: to,
          bankAccountId: to === CafeTreasuryAccount.BANK ? bankAccountId ?? null : null,
          amount: amt,
          entryType,
          refType,
          refId,
          businessDate,
          createdBy: userId,
          idempotencyKey: `${idempotencyPrefix}-to`,
        },
      }),
    ]);
    return { skipped: false as const };
  }

  /** Physical opening float in drawer (does not require office cash account balance). */
  async postOpenFloat(
    tenantId: string,
    sessionId: string,
    opening: number,
    businessDate: Date,
    userId: string,
    idempotencyKey?: string,
  ) {
    const amt = round2(opening);
    if (amt <= 0) return { skipped: true as const };
    return this.postDelta(tenantId, {
      account: CafeTreasuryAccount.COUNTER,
      amount: amt,
      entryType: CafeTreasuryEntryType.FLOAT_TO_COUNTER,
      refType: 'session',
      refId: sessionId,
      businessDate,
      createdBy: userId,
      idempotencyKey: idempotencyKey ?? `open-float-${sessionId}-${amt}`,
    });
  }

  async postCashSaleToCounter(
    tenantId: string,
    billId: string,
    amount: number,
    businessDate: Date,
    userId?: string,
  ) {
    return this.postDelta(tenantId, {
      account: CafeTreasuryAccount.COUNTER,
      amount: round2(amount),
      entryType: CafeTreasuryEntryType.CASH_SALE_COUNTER,
      refType: 'bill',
      refId: billId,
      businessDate,
      createdBy: userId,
      idempotencyKey: `cash-sale-${billId}`,
    });
  }

  async postHandoverToCash(
    tenantId: string,
    handoverId: string,
    actualCash: number,
    businessDate: Date,
    userId: string,
  ) {
    const result = await this.postTransfer(
      tenantId,
      CafeTreasuryAccount.COUNTER,
      CafeTreasuryAccount.CASH,
      actualCash,
      CafeTreasuryEntryType.COUNTER_HANDOVER_TO_CASH,
      'handover',
      handoverId,
      businessDate,
      userId,
      `handover-${handoverId}`,
    );
    return result;
  }

  /** Biller close: physical cash leaves drawer → pending manager receipt (not cleared office cash). */
  async postHandoverToUncleared(
    tenantId: string,
    handoverId: string,
    actualCash: number,
    businessDate: Date,
    userId: string,
  ) {
    return this.postTransfer(
      tenantId,
      CafeTreasuryAccount.COUNTER,
      CafeTreasuryAccount.UNCLEARED,
      actualCash,
      CafeTreasuryEntryType.COUNTER_HANDOVER_TO_UNCLEARED,
      'handover',
      handoverId,
      businessDate,
      userId,
      `handover-uncleared-${handoverId}`,
    );
  }

  /** Manager verified receipt → cleared company cash. */
  async postUnclearedToCash(
    tenantId: string,
    handoverId: string,
    amount: number,
    businessDate: Date,
    userId: string,
  ) {
    return this.postTransfer(
      tenantId,
      CafeTreasuryAccount.UNCLEARED,
      CafeTreasuryAccount.CASH,
      amount,
      CafeTreasuryEntryType.UNCLEARED_TO_CASH,
      'handover',
      handoverId,
      businessDate,
      userId,
      `handover-cleared-${handoverId}`,
    );
  }

  /** Reject settlement after uncleared post — return to counter ledger. */
  async postUnclearedBackToCounter(
    tenantId: string,
    handoverId: string,
    amount: number,
    businessDate: Date,
    userId: string,
  ) {
    return this.postTransfer(
      tenantId,
      CafeTreasuryAccount.UNCLEARED,
      CafeTreasuryAccount.COUNTER,
      amount,
      CafeTreasuryEntryType.ADJUSTMENT,
      'handover-reject',
      handoverId,
      businessDate,
      userId,
      `handover-uncleared-rev-${handoverId}`,
    );
  }

  async postBankDepositVerified(
    tenantId: string,
    depositId: string,
    amount: number,
    depositDate: Date,
    userId: string,
    bankAccountId: string,
  ) {
    return this.postTransfer(
      tenantId,
      CafeTreasuryAccount.CASH,
      CafeTreasuryAccount.BANK,
      amount,
      CafeTreasuryEntryType.CASH_TO_BANK,
      'deposit',
      depositId,
      depositDate,
      userId,
      `bank-dep-${depositId}`,
      bankAccountId,
    );
  }

  async postUpiOrCardSaleToBank(
    tenantId: string,
    billId: string,
    amount: number,
    method: 'UPI' | 'CARD',
    businessDate: Date,
    bankAccountId: string,
    userId?: string,
  ) {
    const entryType =
      method === 'UPI' ? CafeTreasuryEntryType.UPI_SALE : CafeTreasuryEntryType.CARD_SALE;
    return this.postDelta(tenantId, {
      account: CafeTreasuryAccount.BANK,
      bankAccountId,
      amount: round2(amount),
      entryType,
      refType: 'bill',
      refId: billId,
      businessDate,
      createdBy: userId,
      idempotencyKey: `${method.toLowerCase()}-sale-${billId}`,
    });
  }

  async postExpenseFromBank(
    tenantId: string,
    expenseId: string,
    amount: number,
    expenseDate: Date,
    bankAccountId: string,
    userId: string,
  ) {
    const balances = await this.getBalances(tenantId);
    const perAccount = await this.prisma.cafeTreasuryLedgerEntry.groupBy({
      by: ['bankAccountId'],
      where: {
        tenantId,
        account: CafeTreasuryAccount.BANK,
        bankAccountId,
      },
      _sum: { amount: true },
    });
    const bal = round2(Number(perAccount[0]?._sum.amount ?? 0));
    const amt = round2(amount);
    if (bal < amt - 0.01 && balances.bank < amt - 0.01) {
      throw new BadRequestException('Insufficient bank ledger balance for this expense');
    }
    return this.postDelta(tenantId, {
      account: CafeTreasuryAccount.BANK,
      bankAccountId,
      amount: -amt,
      entryType: CafeTreasuryEntryType.EXPENSE_BANK,
      refType: 'expense',
      refId: expenseId,
      businessDate: expenseDate,
      createdBy: userId,
      idempotencyKey: `expense-bank-${expenseId}`,
    });
  }

  async postPurchaseCashApproved(
    tenantId: string,
    paymentId: string,
    amount: number,
    paidAt: Date,
    userId: string,
  ) {
    const balances = await this.getBalances(tenantId);
    const amt = round2(amount);
    if (balances.cash < amt - 0.01) {
      throw new BadRequestException(
        `Insufficient cash account balance (${balances.cash}). Approve handover or add cash first.`,
      );
    }
    return this.postDelta(tenantId, {
      account: CafeTreasuryAccount.CASH,
      amount: -amt,
      entryType: CafeTreasuryEntryType.PURCHASE_CASH,
      refType: 'purchase_payment',
      refId: paymentId,
      businessDate: paidAt,
      createdBy: userId,
      idempotencyKey: `purchase-cash-${paymentId}`,
    });
  }

  async postExpenseCashFromCounter(
    tenantId: string,
    expenseId: string,
    amount: number,
    expenseDate: Date,
    userId: string,
  ) {
    const balances = await this.getBalances(tenantId);
    const amt = round2(amount);
    if (balances.counter < amt - 0.01) {
      throw new BadRequestException('Insufficient cash in counter drawer for this expense');
    }
    return this.postDelta(tenantId, {
      account: CafeTreasuryAccount.COUNTER,
      amount: -amt,
      entryType: CafeTreasuryEntryType.EXPENSE_CASH,
      refType: 'expense',
      refId: expenseId,
      businessDate: expenseDate,
      createdBy: userId,
      idempotencyKey: `expense-cash-${expenseId}`,
    });
  }
}
