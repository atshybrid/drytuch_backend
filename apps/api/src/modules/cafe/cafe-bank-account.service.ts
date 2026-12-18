import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CafeTreasuryAccount } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CreateCafeBankAccountDto, UpdateCafeBankAccountDto } from './dto/cafe-bank.dto';

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function maskAccount(no?: string | null) {
  if (!no) return null;
  const s = no.replace(/\s/g, '');
  if (s.length <= 4) return s;
  return `•••• ${s.slice(-4)}`;
}

@Injectable()
export class CafeBankAccountService {
  constructor(private readonly prisma: PrismaService) {}

  private mapRow(row: {
    id: string;
    label: string;
    bankName: string;
    accountNo: string | null;
    ifsc: string | null;
    branch: string | null;
    accountHolder: string | null;
    upiId: string | null;
    isDefault: boolean;
    isActive: boolean;
  }) {
    return {
      id: row.id,
      label: row.label,
      bankName: row.bankName,
      accountNo: row.accountNo,
      accountNoMasked: maskAccount(row.accountNo),
      ifsc: row.ifsc,
      branch: row.branch,
      accountHolder: row.accountHolder,
      upiId: row.upiId,
      isDefault: row.isDefault,
      isActive: row.isActive,
    };
  }

  async list(tenantId: string) {
    const rows = await this.prisma.cafeBankAccount.findMany({
      where: { tenantId, isActive: true },
      orderBy: [{ isDefault: 'desc' }, { label: 'asc' }],
    });
    const balances = await this.balancesForTenant(tenantId);
    return {
      accounts: rows.map((r) => ({
        ...this.mapRow(r),
        ledgerBalance: balances.get(r.id) ?? 0,
      })),
    };
  }

  async balancesForTenant(tenantId: string) {
    const grouped = await this.prisma.cafeTreasuryLedgerEntry.groupBy({
      by: ['bankAccountId'],
      where: { tenantId, account: CafeTreasuryAccount.BANK, bankAccountId: { not: null } },
      _sum: { amount: true },
    });
    const map = new Map<string, number>();
    for (const g of grouped) {
      if (g.bankAccountId) map.set(g.bankAccountId, round2(Number(g._sum.amount ?? 0)));
    }
    return map;
  }

  async getDefault(tenantId: string) {
    const row = await this.prisma.cafeBankAccount.findFirst({
      where: { tenantId, isActive: true, isDefault: true },
    });
    if (row) return row;
    return this.prisma.cafeBankAccount.findFirst({
      where: { tenantId, isActive: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  async requireDefault(tenantId: string) {
    const row = await this.getDefault(tenantId);
    if (!row) {
      throw new BadRequestException(
        'Add a bank account in Finance → Bank accounts before UPI/card sales or bank transfers.',
      );
    }
    return row;
  }

  async getById(tenantId: string, id: string) {
    const row = await this.prisma.cafeBankAccount.findFirst({
      where: { id, tenantId, isActive: true },
    });
    if (!row) throw new NotFoundException('Bank account not found');
    return row;
  }

  async ledger(tenantId: string, bankAccountId: string, limit = 80) {
    await this.getById(tenantId, bankAccountId);
    const entries = await this.prisma.cafeTreasuryLedgerEntry.findMany({
      where: { tenantId, account: CafeTreasuryAccount.BANK, bankAccountId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    let balance = 0;
    const rows = entries.map((e) => {
      const amt = round2(Number(e.amount));
      balance = round2(balance + amt);
      return {
        id: e.id,
        amount: amt,
        entryType: e.entryType,
        refType: e.refType,
        refId: e.refId,
        businessDate: e.businessDate.toISOString().slice(0, 10),
        notes: e.notes,
        createdAt: e.createdAt.toISOString(),
      };
    });
    const total = (await this.balancesForTenant(tenantId)).get(bankAccountId) ?? 0;
    return { entries: rows, balance: total };
  }

  async create(tenantId: string, dto: CreateCafeBankAccountDto) {
    const makeDefault = dto.isDefault ?? false;
    if (makeDefault) {
      await this.prisma.cafeBankAccount.updateMany({
        where: { tenantId },
        data: { isDefault: false },
      });
    }
    const count = await this.prisma.cafeBankAccount.count({ where: { tenantId, isActive: true } });
    const account = await this.prisma.cafeBankAccount.create({
      data: {
        tenantId,
        label: dto.label.trim(),
        bankName: dto.bankName.trim(),
        accountNo: dto.accountNo?.trim() || null,
        ifsc: dto.ifsc?.trim() || null,
        branch: dto.branch?.trim() || null,
        accountHolder: dto.accountHolder?.trim() || null,
        upiId: dto.upiId?.trim() || null,
        isDefault: makeDefault || count === 0,
      },
    });
    return { account: this.mapRow(account) };
  }

  async update(tenantId: string, id: string, dto: UpdateCafeBankAccountDto) {
    await this.getById(tenantId, id);
    if (dto.isDefault) {
      await this.prisma.cafeBankAccount.updateMany({
        where: { tenantId },
        data: { isDefault: false },
      });
    }
    const account = await this.prisma.cafeBankAccount.update({
      where: { id },
      data: {
        ...(dto.label != null ? { label: dto.label.trim() } : {}),
        ...(dto.bankName != null ? { bankName: dto.bankName.trim() } : {}),
        ...(dto.accountNo !== undefined ? { accountNo: dto.accountNo?.trim() || null } : {}),
        ...(dto.ifsc !== undefined ? { ifsc: dto.ifsc?.trim() || null } : {}),
        ...(dto.branch !== undefined ? { branch: dto.branch?.trim() || null } : {}),
        ...(dto.accountHolder !== undefined ? { accountHolder: dto.accountHolder?.trim() || null } : {}),
        ...(dto.upiId !== undefined ? { upiId: dto.upiId?.trim() || null } : {}),
        ...(dto.isDefault != null ? { isDefault: dto.isDefault } : {}),
        ...(dto.isActive != null ? { isActive: dto.isActive } : {}),
      },
    });
    return { account: this.mapRow(account) };
  }
}
