import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  EntityStatus,
  ManufactureCashAccount,
  ManufactureCashBookDirection,
  Prisma,
} from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import { parseBranchProfile } from './manufacturing-branch-profile.util';
import {
  CreateMfgTreasuryBankAccountDto,
  UpdateMfgTreasuryBankAccountDto,
} from './dto/manufacturing-treasury-bank.dto';
import { addIstCalendarDays, dbDateFromIstCalendar } from './manufacturing-date.util';

function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function maskAccount(no?: string | null) {
  if (!no) return null;
  const s = no.replace(/\s/g, '');
  if (s.length <= 4) return s;
  return `•••• ${s.slice(-4)}`;
}

function parseLinkedBranchIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((x) => String(x).trim()).filter(Boolean);
}

function defaultBankLabel(legalName: string) {
  const base = legalName.trim() || 'Company';
  const label = `${base} — Company bank`;
  return label.length > 120 ? label.slice(0, 117) + '…' : label;
}

@Injectable()
export class ManufacturingTreasuryBankService {
  constructor(private readonly prisma: PrismaService) {}

  private mapRow(row: {
    id: string;
    legalEntityId?: string | null;
    label: string;
    bankName: string;
    accountNo: string | null;
    ifsc: string | null;
    branch: string | null;
    accountHolder: string | null;
    upiId: string | null;
    isDefault: boolean;
    isActive: boolean;
    linkedRetailBranchIds: unknown;
  }) {
    return {
      id: row.id,
      legalEntityId: row.legalEntityId ?? null,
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
      linkedRetailBranchIds: parseLinkedBranchIds(row.linkedRetailBranchIds),
    };
  }

  /** Match provisioned labels to identity.legal_entities (idempotent). */
  async backfillLegalEntityLinks(tenantId: string) {
    const entities = await this.prisma.legalEntity.findMany({
      where: { tenantId, status: EntityStatus.ACTIVE },
      select: { id: true, legalName: true, isPrimary: true },
    });
    if (!entities.length) return;
    for (const e of entities) {
      const label = defaultBankLabel(e.legalName);
      await this.prisma.manufactureTreasuryBankAccount.updateMany({
        where: { tenantId, legalEntityId: null, label },
        data: { legalEntityId: e.id },
      });
    }
    const primary = entities.find((e) => e.isPrimary) ?? entities[0];
    const orphanCount = await this.prisma.manufactureTreasuryBankAccount.count({
      where: { tenantId, isActive: true, legalEntityId: null },
    });
    if (orphanCount === 1 && primary) {
      await this.prisma.manufactureTreasuryBankAccount.updateMany({
        where: { tenantId, isActive: true, legalEntityId: null },
        data: { legalEntityId: primary.id },
      });
    }
  }

  private async clearDefaultForEntity(tenantId: string, legalEntityId: string | null) {
    await this.prisma.manufactureTreasuryBankAccount.updateMany({
      where: {
        tenantId,
        ...(legalEntityId ? { legalEntityId } : { legalEntityId: null }),
      },
      data: { isDefault: false },
    });
  }

  /** One placeholder bank per legal entity when none exist; relink orphan BANK ledger rows to the default. */
  async provisionDefaultBankAccountsIfMissing(tenantId: string) {
    const bankCount = await this.prisma.manufactureTreasuryBankAccount.count({
      where: { tenantId, isActive: true },
    });
    if (bankCount > 0) return { created: 0 };

    const entities = await this.prisma.legalEntity.findMany({
      where: { tenantId, status: EntityStatus.ACTIVE },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
    });

    const createdIds: string[] = [];
    if (entities.length) {
      let defaultAssigned = false;
      for (const e of entities) {
        const isDefault = e.isPrimary && !defaultAssigned;
        const row = await this.createPlaceholderAccount(tenantId, e.legalName, isDefault, e.id);
        createdIds.push(row.id);
        if (isDefault) defaultAssigned = true;
      }
      if (!defaultAssigned && createdIds[0]) {
        await this.prisma.manufactureTreasuryBankAccount.update({
          where: { id: createdIds[0] },
          data: { isDefault: true },
        });
      }
    } else {
      const row = await this.createPlaceholderAccount(tenantId, 'Company', true, null);
      createdIds.push(row.id);
    }

    const defaultId = createdIds[0];
    if (defaultId) {
      await this.relinkOrphanBankLedger(tenantId, defaultId);
    }
    return { created: createdIds.length };
  }

  async ensureDefaultForLegalEntity(
    tenantId: string,
    opts: { legalEntityId: string; legalName: string; isPrimary: boolean },
  ) {
    await this.backfillLegalEntityLinks(tenantId);
    const label = defaultBankLabel(opts.legalName);
    const existing = await this.prisma.manufactureTreasuryBankAccount.findFirst({
      where: {
        tenantId,
        isActive: true,
        OR: [{ legalEntityId: opts.legalEntityId }, { label, legalEntityId: null }],
      },
    });
    if (existing) {
      if (!existing.legalEntityId) {
        return this.prisma.manufactureTreasuryBankAccount.update({
          where: { id: existing.id },
          data: { legalEntityId: opts.legalEntityId },
        });
      }
      return existing;
    }

    const entityCount = await this.prisma.manufactureTreasuryBankAccount.count({
      where: { tenantId, isActive: true, legalEntityId: opts.legalEntityId },
    });
    const row = await this.createPlaceholderAccount(
      tenantId,
      opts.legalName,
      opts.isPrimary || entityCount === 0,
      opts.legalEntityId,
    );
    if (entityCount === 0) {
      await this.relinkOrphanBankLedger(tenantId, row.id);
    }
    return row;
  }

  private async createPlaceholderAccount(
    tenantId: string,
    legalName: string,
    isDefault: boolean,
    legalEntityId: string | null,
  ) {
    if (isDefault) {
      await this.clearDefaultForEntity(tenantId, legalEntityId);
    }
    return this.prisma.manufactureTreasuryBankAccount.create({
      data: {
        tenantId,
        legalEntityId,
        label: defaultBankLabel(legalName),
        bankName: 'Update in Accounts',
        isDefault,
        linkedRetailBranchIds: [],
      },
    });
  }

  private async relinkOrphanBankLedger(tenantId: string, defaultBankAccountId: string) {
    await this.prisma.$transaction(async (tx) => {
      await tx.manufactureCashTransfer.updateMany({
        where: {
          tenantId,
          toAccount: ManufactureCashAccount.BANK,
          toBankAccountId: null,
        },
        data: { toBankAccountId: defaultBankAccountId },
      });

      const orphanIds = (
        await tx.manufactureCashBookEntry.findMany({
          where: {
            tenantId,
            account: ManufactureCashAccount.BANK,
            bankAccountId: null,
          },
          select: { id: true },
        })
      ).map((r) => r.id);
      if (!orphanIds.length) return;

      await tx.manufactureCashBookEntry.updateMany({
        where: { id: { in: orphanIds } },
        data: { bankAccountId: defaultBankAccountId },
      });

      const branchIds = await tx.manufactureCashBookEntry.findMany({
        where: {
          tenantId,
          account: ManufactureCashAccount.BANK,
          bankAccountId: defaultBankAccountId,
        },
        select: { retailBranchId: true },
        distinct: ['retailBranchId'],
      });

      for (const { retailBranchId } of branchIds) {
        const entries = await tx.manufactureCashBookEntry.findMany({
          where: {
            tenantId,
            account: ManufactureCashAccount.BANK,
            bankAccountId: defaultBankAccountId,
            retailBranchId,
          },
          orderBy: [{ entryDate: 'asc' }, { createdAt: 'asc' }],
        });
        let bal = 0;
        for (const e of entries) {
          const delta =
            e.direction === ManufactureCashBookDirection.IN ? Number(e.amount) : -Number(e.amount);
          bal = round2(bal + delta);
          if (Number(e.balanceAfter) !== bal) {
            await tx.manufactureCashBookEntry.update({
              where: { id: e.id },
              data: { balanceAfter: bal },
            });
          }
        }
      }
    });
  }

  async list(tenantId: string, opts?: { includeInactive?: boolean; legalEntityId?: string }) {
    await this.provisionDefaultBankAccountsIfMissing(tenantId);
    await this.backfillLegalEntityLinks(tenantId);
    const includeInactive = opts?.includeInactive ?? false;
    const rows = await this.prisma.manufactureTreasuryBankAccount.findMany({
      where: {
        tenantId,
        ...(includeInactive ? {} : { isActive: true }),
        ...(opts?.legalEntityId ? { legalEntityId: opts.legalEntityId } : {}),
      },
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

  async listForBranch(tenantId: string, retailBranchId: string) {
    const retail = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: retailBranchId, tenantId },
      select: { branchId: true },
    });
    let legalEntityId: string | undefined;
    if (retail?.branchId) {
      const branch = await this.prisma.branch.findFirst({
        where: { id: retail.branchId, tenantId },
        select: { legalEntityId: true },
      });
      legalEntityId = branch?.legalEntityId ?? undefined;
    }
    const { accounts } = await this.list(tenantId, { legalEntityId });
    const linked = accounts.filter((a) => a.linkedRetailBranchIds.includes(retailBranchId));
    if (linked.length) return { accounts: linked };
    if (accounts.length) return { accounts };
    return { accounts: [] };
  }

  async balancesForTenant(tenantId: string) {
    const entries = await this.prisma.manufactureCashBookEntry.findMany({
      where: {
        tenantId,
        account: ManufactureCashAccount.BANK,
        bankAccountId: { not: null },
      },
      orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
      select: { bankAccountId: true, balanceAfter: true, entryDate: true, createdAt: true },
    });
    const latest = new Map<string, number>();
    for (const e of entries) {
      if (!e.bankAccountId || latest.has(e.bankAccountId)) continue;
      latest.set(e.bankAccountId, round2(Number(e.balanceAfter)));
    }
    return latest;
  }

  async getById(tenantId: string, id: string) {
    const row = await this.prisma.manufactureTreasuryBankAccount.findFirst({
      where: { id, tenantId, isActive: true },
    });
    if (!row) throw new NotFoundException('Bank account not found');
    return row;
  }

  async getDefault(tenantId: string, legalEntityId?: string | null) {
    await this.provisionDefaultBankAccountsIfMissing(tenantId);
    const entityFilter =
      legalEntityId === undefined
        ? {}
        : legalEntityId
          ? { legalEntityId }
          : { legalEntityId: null };
    const row = await this.prisma.manufactureTreasuryBankAccount.findFirst({
      where: { tenantId, isActive: true, isDefault: true, ...entityFilter },
    });
    if (row) return row;
    return this.prisma.manufactureTreasuryBankAccount.findFirst({
      where: { tenantId, isActive: true, ...entityFilter },
      orderBy: { createdAt: 'asc' },
    });
  }

  async resolveForBranch(tenantId: string, retailBranchId?: string | null) {
    if (retailBranchId) {
      const branch = await this.prisma.manufactureRetailBranch.findFirst({
        where: { id: retailBranchId, tenantId },
        select: { branchProfile: true },
      });
      if (branch) {
        const profile = parseBranchProfile(branch.branchProfile);
        const preferredId = profile.defaultTreasuryBankAccountId;
        if (preferredId) {
          const preferred = await this.prisma.manufactureTreasuryBankAccount.findFirst({
            where: { id: preferredId, tenantId, isActive: true },
          });
          if (preferred) return preferred;
        }
      }
      const { accounts } = await this.listForBranch(tenantId, retailBranchId);
      const pick = accounts.find((a) => a.isDefault) ?? accounts[0];
      if (pick) {
        return this.prisma.manufactureTreasuryBankAccount.findFirst({
          where: { id: pick.id, tenantId },
        });
      }
    }
    return this.getDefault(tenantId);
  }

  async requireForBranch(tenantId: string, retailBranchId: string, bankAccountId?: string) {
    if (bankAccountId) {
      const row = await this.getById(tenantId, bankAccountId);
      const linked = parseLinkedBranchIds(row.linkedRetailBranchIds);
      if (linked.length && !linked.includes(retailBranchId)) {
        throw new BadRequestException('This bank account is not linked to the branch');
      }
      return row;
    }
    const row = await this.resolveForBranch(tenantId, retailBranchId);
    if (!row) {
      throw new BadRequestException(
        'Add a company bank account in Accounts → Bank accounts before bank deposits or UPI/card collections.',
      );
    }
    return row;
  }

  async ledger(
    tenantId: string,
    bankAccountId: string,
    from?: string,
    to?: string,
    retailBranchId?: string,
  ) {
    await this.getById(tenantId, bankAccountId);
    const where: Prisma.ManufactureCashBookEntryWhereInput = {
      tenantId,
      account: ManufactureCashAccount.BANK,
      bankAccountId,
    };
    if (retailBranchId) where.retailBranchId = retailBranchId;
    if (from || to) {
      where.entryDate = {};
      const fromDay = from?.slice(0, 10);
      const toDay = to?.slice(0, 10);
      if (fromDay) where.entryDate.gte = dbDateFromIstCalendar(fromDay);
      if (toDay) where.entryDate.lt = dbDateFromIstCalendar(addIstCalendarDays(toDay, 1));
    }
    const entries = await this.prisma.manufactureCashBookEntry.findMany({
      where,
      orderBy: [{ entryDate: 'asc' }, { createdAt: 'asc' }],
      take: 1000,
    });
    const balance = await this.accountBalance(tenantId, bankAccountId, retailBranchId ?? null);
    const periodIn = round2(
      entries
        .filter((e) => e.direction === ManufactureCashBookDirection.IN)
        .reduce((s, e) => s + Number(e.amount), 0),
    );
    const periodOut = round2(
      entries
        .filter((e) => e.direction === ManufactureCashBookDirection.OUT)
        .reduce((s, e) => s + Number(e.amount), 0),
    );
    return {
      bankAccountId,
      balance,
      periodIn,
      periodOut,
      entries: entries.map((e) => ({
        id: e.id,
        entryDate: e.entryDate.toISOString().slice(0, 10),
        account: e.account,
        direction: e.direction,
        amount: Number(e.amount),
        balanceAfter: Number(e.balanceAfter),
        sourceType: e.sourceType,
        refNo: e.refNo,
        narration: e.narration,
        retailBranchId: e.retailBranchId,
        createdAt: e.createdAt.toISOString(),
      })),
    };
  }

  async accountBalance(tenantId: string, bankAccountId: string, retailBranchId: string | null) {
    const last = await this.prisma.manufactureCashBookEntry.findFirst({
      where: {
        tenantId,
        account: ManufactureCashAccount.BANK,
        bankAccountId,
        retailBranchId,
      },
      orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
    });
    return last ? Number(last.balanceAfter) : 0;
  }

  async create(tenantId: string, dto: CreateMfgTreasuryBankAccountDto) {
    const legalEntityId = dto.legalEntityId?.trim() || null;
    const makeDefault = dto.isDefault ?? false;
    if (makeDefault) {
      await this.clearDefaultForEntity(tenantId, legalEntityId);
    }
    const count = await this.prisma.manufactureTreasuryBankAccount.count({
      where: { tenantId, isActive: true, ...(legalEntityId ? { legalEntityId } : {}) },
    });
    const account = await this.prisma.manufactureTreasuryBankAccount.create({
      data: {
        tenantId,
        legalEntityId,
        label: dto.label.trim(),
        bankName: dto.bankName.trim(),
        accountNo: dto.accountNo?.trim() || null,
        ifsc: dto.ifsc?.trim() || null,
        branch: dto.branch?.trim() || null,
        accountHolder: dto.accountHolder?.trim() || null,
        upiId: dto.upiId?.trim() || null,
        isDefault: makeDefault || count === 0,
        linkedRetailBranchIds: dto.linkedRetailBranchIds ?? [],
      },
    });
    return { account: this.mapRow(account) };
  }

  async update(tenantId: string, id: string, dto: UpdateMfgTreasuryBankAccountDto) {
    const existing = await this.prisma.manufactureTreasuryBankAccount.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException('Bank account not found');
    if (dto.isDefault) {
      await this.clearDefaultForEntity(tenantId, existing.legalEntityId);
    }
    const account = await this.prisma.manufactureTreasuryBankAccount.update({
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
        ...(dto.linkedRetailBranchIds !== undefined
          ? { linkedRetailBranchIds: dto.linkedRetailBranchIds }
          : {}),
      },
    });
    return { account: this.mapRow(account) };
  }
}
