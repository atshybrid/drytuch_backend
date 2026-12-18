import { randomUUID } from 'crypto';
import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  ManufactureCashAccount,
  ManufactureCashBookDirection,
  ManufactureCashBookSource,
  ManufactureExpenseCategory,
  ManufactureExpenseApprovalStage,
  ManufacturePaymentApprovalStatus,
  ManufactureRetailCounterSessionStatus,
  ManufactureSalePaymentMode,
  ManufactureSupplyBillStatus,
  Prisma,
} from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import { resolveRetailBranchOrgContext } from './manufacturing-org-context.util';
import {
  addIstCalendarDays,
  businessDateFromDb,
  dbDateFromIstCalendar,
  istCalendarDate,
  parseIstCalendarDate,
  resolveTransactionDateToday,
} from './manufacturing-date.util';
import { ManufacturingTreasuryBankService } from './manufacturing-treasury-bank.service';
import { ManufacturingBranchCounterService } from './manufacturing-branch-counter.service';

const DEFAULT_EXPENSE_CATEGORIES = [
  'POWER',
  'WAGES',
  'RENT',
  'TRANSPORT',
  'RAW_MATERIAL',
  'MAINTENANCE',
  'PACKAGING',
  'OTHER',
] as const;

const INCOME_CATEGORIES = ['SALES_MISC', 'SCRAP', 'INTEREST', 'SUBSIDY', 'RENTAL', 'OTHER'] as const;

function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function slugify(name: string) {
  return name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50) || 'CUSTOM';
}

function cashAccountFromPaidVia(paidVia?: string | null): ManufactureCashAccount {
  const v = (paidVia ?? 'CASH').toUpperCase();
  if (v === 'BANK') return ManufactureCashAccount.BANK;
  if (v === 'UPI') return ManufactureCashAccount.UPI;
  return ManufactureCashAccount.CASH;
}

/** Tags separate mode-wise retail sales from counter shift handover on the cash ledger. */
export const CASH_LEDGER_TAGS = {
  RETAIL_SALE_CASH: 'RETAIL_SALE_CASH',
  RETAIL_SALE_UPI: 'RETAIL_SALE_UPI',
  RETAIL_SALE_BANK: 'RETAIL_SALE_BANK',
  COUNTER_SHIFT_HANDOVER: 'COUNTER_SHIFT_HANDOVER',
  COUNTER_SHIFT_OPENING: 'COUNTER_SHIFT_OPENING',
} as const;

const CASH_LEDGER_TAG_LABELS: Record<string, string> = {
  RETAIL_SALE_CASH: 'Sale · Cash',
  RETAIL_SALE_UPI: 'Sale · UPI',
  RETAIL_SALE_BANK: 'Sale · Card / bank',
  COUNTER_SHIFT_HANDOVER: 'Counter shift handover',
  COUNTER_SHIFT_OPENING: 'Counter opening float',
};

function saleLedgerTag(
  paymentMode: string | null | undefined,
  account: ManufactureCashAccount,
): string {
  const m = String(paymentMode ?? 'CASH').toUpperCase();
  if (m === 'UPI' || account === ManufactureCashAccount.UPI) {
    return CASH_LEDGER_TAGS.RETAIL_SALE_UPI;
  }
  if (m === 'BANK' || account === ManufactureCashAccount.BANK) {
    return CASH_LEDGER_TAGS.RETAIL_SALE_BANK;
  }
  return CASH_LEDGER_TAGS.RETAIL_SALE_CASH;
}

function inferCashLedgerTag(
  e: {
    ledgerTag?: string | null;
    sourceType: ManufactureCashBookSource;
    account: ManufactureCashAccount;
  },
): string {
  if (e.ledgerTag) return e.ledgerTag;
  if (e.sourceType === ManufactureCashBookSource.COUNTER_SETTLEMENT) {
    return CASH_LEDGER_TAGS.COUNTER_SHIFT_HANDOVER;
  }
  if (e.sourceType === ManufactureCashBookSource.SALE_RECEIPT) {
    return saleLedgerTag(null, e.account);
  }
  return String(e.sourceType);
}

/** Counter approve/release rows — balance only; not mixed with sale/deposit ledger lines in UI. */
function isCounterShiftCashBookEntry(e: {
  sourceType: ManufactureCashBookSource;
  ledgerTag?: string | null;
}): boolean {
  if (e.sourceType === ManufactureCashBookSource.COUNTER_SETTLEMENT) return true;
  const tag = e.ledgerTag ?? '';
  return (
    tag === CASH_LEDGER_TAGS.COUNTER_SHIFT_HANDOVER ||
    tag === CASH_LEDGER_TAGS.COUNTER_SHIFT_OPENING
  );
}

function cashBookEntryCalendarDay(entryDate: Date): string {
  return businessDateFromDb(entryDate);
}

type BusinessSalesMix = {
  cash: number;
  upi: number;
  card: number;
  credit: number;
  other: number;
  billCount: number;
  grossSales: number;
};

function salePaymentBucket(mode: string): keyof Omit<BusinessSalesMix, 'billCount' | 'grossSales'> {
  const m = mode.toUpperCase();
  if (m === 'CASH') return 'cash';
  if (m === 'UPI') return 'upi';
  if (m === 'BANK' || m === 'CARD') return 'card';
  if (m === 'CREDIT') return 'credit';
  return 'other';
}

function buildDayBookDailySummary(
  entries: Array<{
    entryDate: Date;
    direction: ManufactureCashBookDirection;
    amount: Prisma.Decimal | number;
  }>,
) {
  const dailyMap = new Map<string, { date: string; moneyIn: number; moneyOut: number; count: number }>();
  for (const e of entries) {
    const day = cashBookEntryCalendarDay(e.entryDate);
    const row = dailyMap.get(day) ?? { date: day, moneyIn: 0, moneyOut: 0, count: 0 };
    row.count += 1;
    if (e.direction === ManufactureCashBookDirection.IN) {
      row.moneyIn = round2(row.moneyIn + Number(e.amount));
    } else {
      row.moneyOut = round2(row.moneyOut + Number(e.amount));
    }
    dailyMap.set(day, row);
  }
  return [...dailyMap.values()]
    .map((d) => ({ ...d, net: round2(d.moneyIn - d.moneyOut) }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

function canApproveExpense(permissions: string[]) {
  return (
    permissions.includes('*') ||
    permissions.includes('manufacture.expense.approve') ||
    permissions.includes('manufacture.manage')
  );
}

/** Cash → bank deposits: accounts / owner only (not branch expense approvers). */
function canAutoApproveCashTransfer(permissions: string[]) {
  return (
    permissions.includes('*') ||
    permissions.includes('manufacture.manage') ||
    permissions.includes('manufacture.ledger')
  );
}

function canApproveCashTransfer(permissions: string[]) {
  return canAutoApproveCashTransfer(permissions);
}

function canApproveExpenseManager(permissions: string[]) {
  return (
    permissions.includes('*') ||
    permissions.includes('manufacture.branch.manage') ||
    permissions.includes('manufacture.manage')
  );
}

function canApproveExpenseOwner(permissions: string[]) {
  return (
    permissions.includes('*') ||
    permissions.includes('manufacture.manage') ||
    permissions.includes('manufacture.expense.approve')
  );
}

function expenseApprovalStageFor(expense: {
  approvalStage: ManufactureExpenseApprovalStage;
}): ManufactureExpenseApprovalStage {
  return expense.approvalStage === ManufactureExpenseApprovalStage.APPROVED
    ? ManufactureExpenseApprovalStage.PENDING_MANAGER
    : expense.approvalStage;
}

function canAdvanceExpenseApprovalStage(
  permissions: string[],
  stage: ManufactureExpenseApprovalStage,
): boolean {
  if (stage === ManufactureExpenseApprovalStage.PENDING_MANAGER) {
    return canApproveExpenseManager(permissions);
  }
  if (stage === ManufactureExpenseApprovalStage.PENDING_ACCOUNTS) {
    return canApproveExpense(permissions);
  }
  if (stage === ManufactureExpenseApprovalStage.PENDING_OWNER) {
    return canApproveExpenseOwner(permissions);
  }
  return false;
}

function expenseStageLabel(stage: ManufactureExpenseApprovalStage) {
  switch (stage) {
    case ManufactureExpenseApprovalStage.PENDING_MANAGER:
      return 'Pending branch manager';
    case ManufactureExpenseApprovalStage.PENDING_ACCOUNTS:
      return 'Pending accounts';
    case ManufactureExpenseApprovalStage.PENDING_OWNER:
      return 'Pending owner';
    case ManufactureExpenseApprovalStage.APPROVED:
      return 'Approved';
    case ManufactureExpenseApprovalStage.REJECTED:
      return 'Rejected';
    default:
      return stage;
  }
}

/** Accounts / owner — see all expenses, category totals, GST/TDS */
function canViewAllExpenses(permissions: string[]) {
  return (
    permissions.includes('*') ||
    permissions.includes('manufacture.expense.read') ||
    permissions.includes('manufacture.expense.approve') ||
    permissions.includes('manufacture.ledger') ||
    permissions.includes('manufacture.reports')
  );
}

/** P&L, day book, tax fields, category admin */
function canViewFinanceSensitive(permissions: string[]) {
  return (
    permissions.includes('*') ||
    permissions.includes('manufacture.expense.approve') ||
    permissions.includes('manufacture.ledger') ||
    permissions.includes('manufacture.reports')
  );
}

@Injectable()
export class ManufacturingTreasuryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bankAccounts: ManufacturingTreasuryBankService,
    @Optional()
    @Inject(forwardRef(() => ManufacturingBranchCounterService))
    private readonly counter?: ManufacturingBranchCounterService,
  ) {}

  async listCategories(tenantId: string) {
    await this.ensureDefaultCategories(tenantId);
    const categories = await this.prisma.manufactureExpenseCategoryDef.findMany({
      where: { tenantId, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return {
      categories,
      systemCategories: DEFAULT_EXPENSE_CATEGORIES,
      incomeCategories: INCOME_CATEGORIES,
    };
  }

  async createCategory(tenantId: string, name: string) {
    const trimmed = name.trim();
    if (!trimmed) throw new BadRequestException('Category name is required');
    const slug = slugify(trimmed);
    const existing = await this.prisma.manufactureExpenseCategoryDef.findFirst({
      where: { tenantId, slug },
    });
    if (existing) {
      if (!existing.isActive) {
        const revived = await this.prisma.manufactureExpenseCategoryDef.update({
          where: { id: existing.id },
          data: { isActive: true, name: trimmed },
        });
        return { category: revived };
      }
      throw new BadRequestException('Category already exists');
    }
    const count = await this.prisma.manufactureExpenseCategoryDef.count({ where: { tenantId } });
    const category = await this.prisma.manufactureExpenseCategoryDef.create({
      data: { tenantId, name: trimmed, slug, sortOrder: count + 1 },
    });
    return { category };
  }

  async listExpenses(
    tenantId: string,
    opts: {
      from?: string;
      to?: string;
      category?: string;
      status?: string;
      employeeId?: string;
      retailBranchId?: string;
      legalEntityId?: string;
      retailBranchIds?: string[];
      search?: string;
    } = {},
    viewer?: { userId: string; permissions: string[] },
  ) {
    const where: Prisma.ManufactureExpenseWhereInput = { tenantId };
    const viewAll = viewer ? canViewAllExpenses(viewer.permissions) : true;
    const sensitive = viewer ? canViewFinanceSensitive(viewer.permissions) : true;
    if (viewer && !viewAll) {
      where.createdBy = viewer.userId;
    }
    if (opts.category) {
      if (DEFAULT_EXPENSE_CATEGORIES.includes(opts.category as never)) {
        where.category = opts.category as ManufactureExpenseCategory;
      } else {
        where.categoryId = opts.category;
      }
    }
    if (opts.status) where.approvalStatus = opts.status as ManufacturePaymentApprovalStatus;
    if (opts.employeeId) where.employeeId = opts.employeeId;
    if (opts.retailBranchId) where.retailBranchId = opts.retailBranchId;
    if (opts.legalEntityId || (opts.retailBranchIds?.length ?? 0) > 0) {
      const or: Prisma.ManufactureExpenseWhereInput[] = [];
      if (opts.legalEntityId) or.push({ legalEntityId: opts.legalEntityId });
      if (opts.retailBranchIds?.length) or.push({ retailBranchId: { in: opts.retailBranchIds } });
      if (or.length) where.OR = or;
    }
    if (opts.from || opts.to) {
      where.expenseDate = {};
      if (opts.from) where.expenseDate.gte = new Date(opts.from);
      if (opts.to) where.expenseDate.lte = new Date(opts.to);
    }
    if (opts.search?.trim()) {
      const q = opts.search.trim();
      const searchOr: Prisma.ManufactureExpenseWhereInput[] = [
        { expenseNo: { contains: q, mode: 'insensitive' } },
        { vendorName: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { categoryDef: { name: { contains: q, mode: 'insensitive' } } },
        { employee: { fullName: { contains: q, mode: 'insensitive' } } },
        { employee: { employeeCode: { contains: q, mode: 'insensitive' } } },
      ];
      where.AND = [...(where.AND ? (Array.isArray(where.AND) ? where.AND : [where.AND]) : []), { OR: searchOr }];
    }

    const expenses = await this.prisma.manufactureExpense.findMany({
      where,
      include: {
        categoryDef: true,
        employee: { select: { id: true, fullName: true, employeeCode: true } },
        retailBranch: { select: { id: true, code: true, name: true } },
      },
      orderBy: { expenseDate: 'desc' },
      take: 500,
    });

    const approved = expenses.filter((e) => e.approvalStatus === ManufacturePaymentApprovalStatus.APPROVED);
    const summary = approved.reduce(
      (acc, e) => {
        const key = e.categoryDef?.slug ?? e.category;
        acc[key] = (acc[key] ?? 0) + Number(e.amount);
        acc.total = (acc.total ?? 0) + Number(e.amount);
        return acc;
      },
      {} as Record<string, number>,
    );

    const pendingCount = expenses.filter(
      (e) => e.approvalStatus === ManufacturePaymentApprovalStatus.PENDING_APPROVAL,
    ).length;

    return {
      expenses: expenses.map((e) => this.formatExpense(e, sensitive)),
      scope: viewAll ? 'all' : 'own',
      ...(sensitive
        ? { summary, pendingCount }
        : {
            pendingCount: expenses.filter(
              (e) =>
                e.approvalStatus === ManufacturePaymentApprovalStatus.PENDING_APPROVAL &&
                e.createdBy === viewer?.userId,
            ).length,
          }),
    };
  }

  async createExpense(
    tenantId: string,
    dto: {
      category?: string;
      categoryId?: string;
      expenseDate?: string;
      amount: number;
      vendorName?: string;
      description?: string;
      referenceNo?: string;
      paidVia?: string;
      employeeId?: string;
      retailBranchId?: string;
      receiptUrl?: string;
      receiptFileName?: string;
      gstAmount?: number;
      tdsAmount?: number;
    },
    userId?: string,
    permissions: string[] = [],
  ) {
    const count = await this.prisma.manufactureExpense.count({ where: { tenantId } });
    const y = new Date().getFullYear();
    const expenseNo = `EXP-${y}-${String(count + 1).padStart(4, '0')}`;
    const autoApprove = canApproveExpense(permissions);
    const gstAmount = canViewFinanceSensitive(permissions) ? (dto.gstAmount ?? 0) : 0;
    const tdsAmount = canViewFinanceSensitive(permissions) ? (dto.tdsAmount ?? 0) : 0;
    const status = autoApprove
      ? ManufacturePaymentApprovalStatus.APPROVED
      : ManufacturePaymentApprovalStatus.PENDING_APPROVAL;
    const approvalStage =
      status === ManufacturePaymentApprovalStatus.APPROVED
        ? ManufactureExpenseApprovalStage.APPROVED
        : ManufactureExpenseApprovalStage.PENDING_MANAGER;

    let category: ManufactureExpenseCategory = ManufactureExpenseCategory.OTHER;
    let categoryId: string | undefined;

    if (dto.categoryId) {
      const def = await this.prisma.manufactureExpenseCategoryDef.findFirst({
        where: { id: dto.categoryId, tenantId, isActive: true },
      });
      if (!def) throw new BadRequestException('Invalid category');
      categoryId = def.id;
    } else if (dto.category && DEFAULT_EXPENSE_CATEGORIES.includes(dto.category as never)) {
      category = dto.category as ManufactureExpenseCategory;
    } else if (dto.category) {
      const def = await this.ensureCategoryBySlug(tenantId, dto.category);
      categoryId = def.id;
      category = ManufactureExpenseCategory.OTHER;
    }

    if (dto.employeeId) {
      const emp = await this.prisma.manufactureEmployee.findFirst({
        where: { id: dto.employeeId, tenantId, isActive: true },
      });
      if (!emp) throw new BadRequestException('Invalid employee');
    }

    let orgCtx: Awaited<ReturnType<typeof resolveRetailBranchOrgContext>> = null;
    if (dto.retailBranchId) {
      const branch = await this.prisma.manufactureRetailBranch.findFirst({
        where: { id: dto.retailBranchId, tenantId },
      });
      if (!branch) throw new BadRequestException('Invalid retail branch');
      orgCtx = await resolveRetailBranchOrgContext(this.prisma, tenantId, dto.retailBranchId);
    }

    const expense = await this.prisma.$transaction(async (tx) => {
      const row = await tx.manufactureExpense.create({
        data: {
          tenantId,
          legalEntityId: orgCtx?.legalEntityId ?? null,
          businessUnitId: orgCtx?.businessUnitId ?? null,
          expenseNo,
          category,
          categoryId,
          expenseDate: resolveTransactionDateToday(dto.expenseDate),
          amount: dto.amount,
          gstAmount,
          tdsAmount,
          vendorName: dto.vendorName?.trim(),
          description: dto.description?.trim(),
          referenceNo: dto.referenceNo?.trim(),
          paidVia: dto.paidVia?.trim() ?? 'CASH',
          employeeId: dto.employeeId,
          retailBranchId: dto.retailBranchId,
          receiptUrl: dto.receiptUrl?.trim(),
          receiptFileName: dto.receiptFileName?.trim(),
          approvalStatus: status,
          approvalStage,
          createdBy: userId,
          ...(autoApprove
            ? { approvedBy: userId, approvedAt: new Date() }
            : {}),
        },
        include: {
          categoryDef: true,
          employee: { select: { id: true, fullName: true, employeeCode: true } },
          retailBranch: { select: { id: true, code: true, name: true } },
        },
      });

      if (autoApprove) {
        await this.ensureExpenseCashBookPosted(tx, tenantId, row, userId, orgCtx);
      }

      return row;
    });

    return {
      expense: this.formatExpense(expense),
      pendingApproval: !autoApprove,
      message: autoApprove
        ? 'Expense recorded'
        : 'Expense submitted — branch manager approval first',
    };
  }

  async approveExpense(
    tenantId: string,
    expenseId: string,
    userId?: string,
    permissions: string[] = [],
  ) {
    let expense = await this.prisma.manufactureExpense.findFirst({
      where: { id: expenseId, tenantId },
      include: {
        categoryDef: true,
        employee: { select: { id: true, fullName: true, employeeCode: true } },
        retailBranch: { select: { id: true, code: true, name: true } },
      },
    });
    if (!expense) throw new NotFoundException('Expense not found');

    if (expense.approvalStatus === ManufacturePaymentApprovalStatus.APPROVED) {
      const repair = await this.prisma.$transaction(async (tx) =>
        this.ensureExpenseCashBookPosted(tx, tenantId, expense!, userId),
      );
      return {
        expense: this.formatExpense(expense),
        message: repair.posted
          ? 'Expense was approved but missing from cash book — ledger updated'
          : 'Expense already approved and posted to ledger',
      };
    }

    if (expense.approvalStatus !== ManufacturePaymentApprovalStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Expense is not pending approval');
    }

    const include = {
      categoryDef: true,
      employee: { select: { id: true, fullName: true, employeeCode: true } },
      retailBranch: { select: { id: true, code: true, name: true } },
    };

    let message = '';
    let advancedAny = false;

    for (let step = 0; step < 4; step++) {
      if (expense.approvalStatus !== ManufacturePaymentApprovalStatus.PENDING_APPROVAL) break;

      const stage = expenseApprovalStageFor(expense);
      if (!canAdvanceExpenseApprovalStage(permissions, stage)) {
        if (!advancedAny) {
          throw new BadRequestException(this.approveExpenseStageError(stage));
        }
        break;
      }

      if (stage === ManufactureExpenseApprovalStage.PENDING_MANAGER) {
        expense = await this.prisma.manufactureExpense.update({
          where: { id: expenseId },
          data: {
            approvalStage: ManufactureExpenseApprovalStage.PENDING_ACCOUNTS,
            managerApprovedBy: userId,
            managerApprovedAt: new Date(),
          },
          include,
        });
        message = 'Manager approved — pending accounts team';
        advancedAny = true;
        continue;
      }

      if (stage === ManufactureExpenseApprovalStage.PENDING_ACCOUNTS) {
        expense = await this.prisma.manufactureExpense.update({
          where: { id: expenseId },
          data: {
            approvalStage: ManufactureExpenseApprovalStage.PENDING_OWNER,
            accountsApprovedBy: userId,
            accountsApprovedAt: new Date(),
          },
          include,
        });
        message = 'Accounts approved — pending owner final sign-off';
        advancedAny = true;
        continue;
      }

      if (stage === ManufactureExpenseApprovalStage.PENDING_OWNER) {
        expense = await this.prisma.$transaction(async (tx) => {
          const row = await tx.manufactureExpense.update({
            where: { id: expenseId },
            data: {
              approvalStatus: ManufacturePaymentApprovalStatus.APPROVED,
              approvalStage: ManufactureExpenseApprovalStage.APPROVED,
              approvedBy: userId,
              approvedAt: new Date(),
            },
            include,
          });
          await this.ensureExpenseCashBookPosted(tx, tenantId, row, userId);
          return row;
        });
        message = 'Expense fully approved — cash ledger updated';
        advancedAny = true;
        break;
      }

      throw new BadRequestException('Expense is not in an approvable stage');
    }

    if (!advancedAny) {
      throw new BadRequestException('Cannot approve at this stage');
    }

    return { expense: this.formatExpense(expense), message };
  }

  private approveExpenseStageError(stage: ManufactureExpenseApprovalStage): string {
    if (stage === ManufactureExpenseApprovalStage.PENDING_MANAGER) {
      return 'Branch manager approval required';
    }
    if (stage === ManufactureExpenseApprovalStage.PENDING_ACCOUNTS) {
      return 'Accounts / expense approver required';
    }
    if (stage === ManufactureExpenseApprovalStage.PENDING_OWNER) {
      return 'Owner / company admin final approval required';
    }
    return 'Expense is not in an approvable stage';
  }

  async rejectExpense(
    tenantId: string,
    expenseId: string,
    reason?: string,
    userId?: string,
    permissions: string[] = [],
  ) {
    const expense = await this.prisma.manufactureExpense.findFirst({
      where: { id: expenseId, tenantId },
    });
    if (!expense) throw new NotFoundException('Expense not found');
    if (expense.approvalStatus !== ManufacturePaymentApprovalStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Expense is not pending approval');
    }

    const stage = expense.approvalStage;
    const canReject =
      (stage === ManufactureExpenseApprovalStage.PENDING_MANAGER && canApproveExpenseManager(permissions)) ||
      (stage === ManufactureExpenseApprovalStage.PENDING_ACCOUNTS && canApproveExpense(permissions)) ||
      (stage === ManufactureExpenseApprovalStage.PENDING_OWNER && canApproveExpenseOwner(permissions));
    if (!canReject) {
      throw new BadRequestException('You cannot reject at this approval stage');
    }

    const updated = await this.prisma.manufactureExpense.update({
      where: { id: expenseId },
      data: {
        approvalStatus: ManufacturePaymentApprovalStatus.REJECTED,
        approvalStage: ManufactureExpenseApprovalStage.REJECTED,
        rejectedBy: userId,
        rejectedAt: new Date(),
        rejectionReason: reason?.trim() || 'Rejected',
      },
      include: {
        categoryDef: true,
        employee: { select: { id: true, fullName: true, employeeCode: true } },
        retailBranch: { select: { id: true, code: true, name: true } },
      },
    });
    return { expense: this.formatExpense(updated) };
  }

  async updateExpense(
    tenantId: string,
    expenseId: string,
    dto: { retailBranchId?: string; description?: string },
  ) {
    const expense = await this.prisma.manufactureExpense.findFirst({
      where: { id: expenseId, tenantId },
    });
    if (!expense) throw new NotFoundException('Expense not found');

    let branchId: string | null | undefined;
    if (dto.retailBranchId !== undefined) {
      const trimmed = dto.retailBranchId.trim();
      if (trimmed) {
        const branch = await this.prisma.manufactureRetailBranch.findFirst({
          where: { id: trimmed, tenantId },
        });
        if (!branch) throw new BadRequestException('Invalid retail branch');
        branchId = trimmed;
      } else {
        branchId = null;
      }
    }

    const updated = await this.prisma.manufactureExpense.update({
      where: { id: expenseId },
      data: {
        ...(branchId !== undefined ? { retailBranchId: branchId } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
      },
      include: {
        categoryDef: true,
        employee: { select: { id: true, fullName: true, employeeCode: true } },
        retailBranch: { select: { id: true, code: true, name: true } },
      },
    });
    return { expense: this.formatExpense(updated) };
  }

  async listIncomes(
    tenantId: string,
    opts: { from?: string; to?: string; status?: string } = {},
  ) {
    const where: Prisma.ManufactureOtherIncomeWhereInput = { tenantId };
    if (opts.status) where.approvalStatus = opts.status as ManufacturePaymentApprovalStatus;
    if (opts.from || opts.to) {
      where.incomeDate = {};
      if (opts.from) where.incomeDate.gte = new Date(opts.from);
      if (opts.to) where.incomeDate.lte = new Date(opts.to);
    }

    const incomes = await this.prisma.manufactureOtherIncome.findMany({
      where,
      include: {
        categoryDef: true,
        employee: { select: { id: true, fullName: true, employeeCode: true } },
      },
      orderBy: { incomeDate: 'desc' },
      take: 500,
    });

    const approved = incomes.filter((i) => i.approvalStatus === ManufacturePaymentApprovalStatus.APPROVED);
    const summary = approved.reduce(
      (acc, i) => {
        const key = i.categoryDef?.slug ?? i.category;
        acc[key] = (acc[key] ?? 0) + Number(i.amount);
        acc.total = (acc.total ?? 0) + Number(i.amount);
        return acc;
      },
      {} as Record<string, number>,
    );

    return {
      incomes: incomes.map((i) => this.formatIncome(i)),
      summary,
      pendingCount: incomes.filter(
        (i) => i.approvalStatus === ManufacturePaymentApprovalStatus.PENDING_APPROVAL,
      ).length,
    };
  }

  async createIncome(
    tenantId: string,
    dto: {
      category?: string;
      categoryId?: string;
      incomeDate?: string;
      amount: number;
      receivedVia?: string;
      payerName?: string;
      description?: string;
      referenceNo?: string;
      employeeId?: string;
      receiptUrl?: string;
      receiptFileName?: string;
      gstAmount?: number;
    },
    userId?: string,
    permissions: string[] = [],
  ) {
    const count = await this.prisma.manufactureOtherIncome.count({ where: { tenantId } });
    const y = new Date().getFullYear();
    const incomeNo = `INC-${y}-${String(count + 1).padStart(4, '0')}`;
    const autoApprove = canApproveExpense(permissions);

    if (dto.employeeId) {
      const emp = await this.prisma.manufactureEmployee.findFirst({
        where: { id: dto.employeeId, tenantId, isActive: true },
      });
      if (!emp) throw new BadRequestException('Invalid employee');
    }

    let categoryId: string | undefined;
    let category = dto.category ?? 'OTHER';
    if (dto.categoryId) {
      const def = await this.prisma.manufactureExpenseCategoryDef.findFirst({
        where: { id: dto.categoryId, tenantId, isActive: true },
      });
      if (!def) throw new BadRequestException('Invalid category');
      categoryId = def.id;
      category = def.slug;
    }

    const status = autoApprove
      ? ManufacturePaymentApprovalStatus.APPROVED
      : ManufacturePaymentApprovalStatus.PENDING_APPROVAL;

    const income = await this.prisma.$transaction(async (tx) => {
      const row = await tx.manufactureOtherIncome.create({
        data: {
          tenantId,
          incomeNo,
          category,
          categoryId,
          incomeDate: resolveTransactionDateToday(dto.incomeDate),
          amount: dto.amount,
          gstAmount: dto.gstAmount ?? 0,
          receivedVia: dto.receivedVia?.trim() ?? 'CASH',
          payerName: dto.payerName?.trim(),
          description: dto.description?.trim(),
          referenceNo: dto.referenceNo?.trim(),
          employeeId: dto.employeeId,
          receiptUrl: dto.receiptUrl?.trim(),
          receiptFileName: dto.receiptFileName?.trim(),
          approvalStatus: status,
          createdBy: userId,
          ...(autoApprove ? { approvedBy: userId, approvedAt: new Date() } : {}),
        },
        include: {
          categoryDef: true,
          employee: { select: { id: true, fullName: true, employeeCode: true } },
        },
      });

      if (autoApprove) {
        await this.postCashBookEntry(tx, tenantId, {
          entryDate: row.incomeDate,
          account: cashAccountFromPaidVia(row.receivedVia),
          direction: ManufactureCashBookDirection.IN,
          amount: Number(row.amount),
          sourceType: ManufactureCashBookSource.INCOME,
          sourceId: row.id,
          refNo: row.incomeNo,
          narration: row.description ?? row.payerName ?? row.category,
          createdBy: userId,
        });
      }

      return row;
    });

    return {
      income: this.formatIncome(income),
      pendingApproval: !autoApprove,
    };
  }

  async approveIncome(tenantId: string, incomeId: string, userId?: string) {
    const income = await this.prisma.manufactureOtherIncome.findFirst({
      where: { id: incomeId, tenantId },
    });
    if (!income) throw new NotFoundException('Income not found');
    if (income.approvalStatus !== ManufacturePaymentApprovalStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Income is not pending approval');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.manufactureOtherIncome.update({
        where: { id: incomeId },
        data: {
          approvalStatus: ManufacturePaymentApprovalStatus.APPROVED,
          approvedBy: userId,
          approvedAt: new Date(),
        },
        include: {
          categoryDef: true,
          employee: { select: { id: true, fullName: true, employeeCode: true } },
        },
      });

      const existing = await tx.manufactureCashBookEntry.findFirst({
        where: {
          tenantId,
          sourceType: ManufactureCashBookSource.INCOME,
          sourceId: incomeId,
        },
      });
      if (!existing) {
        await this.postCashBookEntry(tx, tenantId, {
          entryDate: row.incomeDate,
          account: cashAccountFromPaidVia(row.receivedVia),
          direction: ManufactureCashBookDirection.IN,
          amount: Number(row.amount),
          sourceType: ManufactureCashBookSource.INCOME,
          sourceId: row.id,
          refNo: row.incomeNo,
          narration: row.description ?? row.payerName ?? row.category,
          createdBy: userId,
        });
      }

      return row;
    });

    return { income: this.formatIncome(updated) };
  }

  async rejectIncome(
    tenantId: string,
    incomeId: string,
    reason?: string,
    userId?: string,
  ) {
    const income = await this.prisma.manufactureOtherIncome.findFirst({
      where: { id: incomeId, tenantId },
    });
    if (!income) throw new NotFoundException('Income not found');
    if (income.approvalStatus !== ManufacturePaymentApprovalStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Income is not pending approval');
    }

    const updated = await this.prisma.manufactureOtherIncome.update({
      where: { id: incomeId },
      data: {
        approvalStatus: ManufacturePaymentApprovalStatus.REJECTED,
        rejectedBy: userId,
        rejectedAt: new Date(),
        rejectionReason: reason?.trim() || 'Rejected',
      },
      include: {
        categoryDef: true,
        employee: { select: { id: true, fullName: true, employeeCode: true } },
      },
    });
    return { income: this.formatIncome(updated) };
  }

  /** `all` = every branch + HQ; omit / `hq` = company (no retail branch); else branch id */
  private retailBranchScopeFilter(
    retailBranchId?: string,
  ): Pick<Prisma.ManufactureCashBookEntryWhereInput, 'retailBranchId'> | Record<string, never> {
    const scope = (retailBranchId ?? 'hq').trim();
    if (scope === 'all') return {};
    if (scope === 'hq') return { retailBranchId: null };
    return { retailBranchId: scope };
  }

  async cashLedger(
    tenantId: string,
    account: string,
    from?: string,
    to?: string,
    retailBranchId?: string,
    bankAccountId?: string,
    legalEntityId?: string,
  ) {
    const acc = this.parseAccount(account);
    const branchScope = (retailBranchId ?? 'hq').trim();
    if (acc === ManufactureCashAccount.CASH && branchScope !== 'all' && branchScope !== 'hq') {
      await this.repairApprovedExpenseCashLedgerForBranch(tenantId, branchScope);
    }
    const branchIdForBank =
      branchScope === 'all' || branchScope === 'hq' ? undefined : branchScope;
    if (bankAccountId && acc === ManufactureCashAccount.BANK) {
      return this.bankAccounts.ledger(tenantId, bankAccountId, from, to, branchIdForBank);
    }
    const where: Prisma.ManufactureCashBookEntryWhereInput = {
      tenantId,
      account: acc,
      ...this.retailBranchScopeFilter(retailBranchId),
      ...(legalEntityId ? { legalEntityId } : {}),
    };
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
      include: {
        bankAccount: { select: { id: true, label: true, bankName: true } },
      },
    });

    const balance = await this.cashLedgerBalance(tenantId, acc, retailBranchId, bankAccountId);
    const ledgerLines = entries.filter((e) => !isCounterShiftCashBookEntry(e));
    const periodIn = round2(
      ledgerLines
        .filter((e) => e.direction === ManufactureCashBookDirection.IN)
        .reduce((s, e) => s + Number(e.amount), 0),
    );
    const periodOut = round2(
      ledgerLines
        .filter((e) => e.direction === ManufactureCashBookDirection.OUT)
        .reduce((s, e) => s + Number(e.amount), 0),
    );
    const counterShiftLines = entries.filter((e) => isCounterShiftCashBookEntry(e));
    const periodHandoverAdjustOut = round2(
      counterShiftLines
        .filter((e) => e.direction === ManufactureCashBookDirection.OUT)
        .reduce((s, e) => s + Number(e.amount), 0),
    );
    const periodHandoverAdjustIn = round2(
      counterShiftLines
        .filter((e) => e.direction === ManufactureCashBookDirection.IN)
        .reduce((s, e) => s + Number(e.amount), 0),
    );

    return {
      account: acc,
      balance,
      periodIn,
      periodOut,
      periodHandoverAdjustOut,
      periodHandoverAdjustIn,
      entries: await this.formatCashEntries(tenantId, ledgerLines),
    };
  }

  /** Branch desk: UPI + card/bank collections (merged for mobile bank ledger). */
  async branchDigitalLedger(
    tenantId: string,
    from?: string,
    to?: string,
    retailBranchId?: string,
    bankAccountId?: string,
    legalEntityId?: string,
  ) {
    const bankPayload = bankAccountId
      ? await this.bankAccounts.ledger(tenantId, bankAccountId, from, to, retailBranchId)
      : await this.cashLedger(tenantId, 'BANK', from, to, retailBranchId, undefined, legalEntityId);
    const upiPayload = await this.cashLedger(
      tenantId,
      'UPI',
      from,
      to,
      retailBranchId,
      undefined,
      legalEntityId,
    );

    const tag = (account: string) => {
      const a = account.toUpperCase();
      if (a === 'UPI') return 'UPI';
      return 'Card / bank';
    };

    const entries = [
      ...(bankPayload.entries ?? []).map((e) => ({
        ...e,
        paymentChannel: tag(String(e.account ?? 'BANK')),
      })),
      ...(upiPayload.entries ?? []).map((e) => ({
        ...e,
        paymentChannel: tag(String(e.account ?? 'UPI')),
      })),
    ].sort((a, b) => {
      const ta = new Date(String(a.createdAt ?? a.entryDate)).getTime();
      const tb = new Date(String(b.createdAt ?? b.entryDate)).getTime();
      return tb - ta;
    });

    const bankBalance = Number(bankPayload.balance ?? 0);
    const upiBalance = Number(upiPayload.balance ?? 0);

    return {
      bankAccountId: bankAccountId ?? null,
      bankBalance,
      upiBalance,
      totalBalance: round2(bankBalance + upiBalance),
      periodIn: round2(Number(bankPayload.periodIn ?? 0) + Number(upiPayload.periodIn ?? 0)),
      periodOut: round2(Number(bankPayload.periodOut ?? 0) + Number(upiPayload.periodOut ?? 0)),
      entries,
    };
  }

  private retailBranchBillScope(
    retailBranchId?: string,
  ): Pick<Prisma.ManufactureSupplyBillWhereInput, 'retailBranchId'> | Record<string, never> {
    const scope = (retailBranchId ?? 'hq').trim();
    if (scope === 'all') return {};
    if (scope === 'hq') return { retailBranchId: null };
    return { retailBranchId: scope };
  }

  private async aggregateBusinessSalesMix(
    tenantId: string,
    fromDay: string,
    toDay: string,
    retailBranchId?: string,
    legalEntityId?: string,
  ): Promise<BusinessSalesMix> {
    const mix: BusinessSalesMix = {
      cash: 0,
      upi: 0,
      card: 0,
      credit: 0,
      other: 0,
      billCount: 0,
      grossSales: 0,
    };
    const where: Prisma.ManufactureSupplyBillWhereInput = {
      tenantId,
      status: { not: ManufactureSupplyBillStatus.CANCELLED },
      ...this.retailBranchBillScope(retailBranchId),
      ...(legalEntityId ? { legalEntityId } : {}),
      billDate: {
        gte: dbDateFromIstCalendar(fromDay),
        lt: dbDateFromIstCalendar(addIstCalendarDays(toDay, 1)),
      },
    };
    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where,
      select: {
        grandTotal: true,
        balanceDue: true,
        paymentMode: true,
        payments: {
          where: { status: ManufacturePaymentApprovalStatus.APPROVED },
          select: { amount: true, paymentMode: true },
        },
      },
    });

    for (const b of bills) {
      mix.billCount += 1;
      const gt = Number(b.grandTotal);
      mix.grossSales = round2(mix.grossSales + gt);
      const mode = String(b.paymentMode ?? 'CASH').toUpperCase();
      if (mode === 'SPLIT' && b.payments.length > 0) {
        for (const p of b.payments) {
          const bucket = salePaymentBucket(String(p.paymentMode ?? 'OTHER'));
          mix[bucket] = round2(mix[bucket] + Number(p.amount));
        }
      } else if (mode === 'CREDIT' || Number(b.balanceDue) > 0.01) {
        const creditPart = Number(b.balanceDue);
        if (creditPart > 0) mix.credit = round2(mix.credit + creditPart);
        for (const p of b.payments) {
          const bucket = salePaymentBucket(String(p.paymentMode ?? 'CASH'));
          mix[bucket] = round2(mix[bucket] + Number(p.amount));
        }
        if (b.payments.length === 0 && creditPart <= 0) {
          mix.credit = round2(mix.credit + gt);
        }
      } else {
        const bucket = salePaymentBucket(mode);
        mix[bucket] = round2(mix[bucket] + gt);
      }
    }
    return mix;
  }

  async businessSalesReport(
    tenantId: string,
    retailBranchId?: string,
    legalEntityId?: string,
  ) {
    const today = istCalendarDate();
    const mtdFrom = `${today.slice(0, 8)}01`;
    const ytdFrom = `${today.slice(0, 4)}-01-01`;
    const [dtd, mtd, ytd] = await Promise.all([
      this.aggregateBusinessSalesMix(tenantId, today, today, retailBranchId, legalEntityId),
      this.aggregateBusinessSalesMix(tenantId, mtdFrom, today, retailBranchId, legalEntityId),
      this.aggregateBusinessSalesMix(tenantId, ytdFrom, today, retailBranchId, legalEntityId),
    ]);
    return {
      asOf: today,
      branchScope: (retailBranchId ?? 'hq').trim(),
      legalEntityId: legalEntityId ?? null,
      dtd: { from: today, to: today, ...dtd },
      mtd: { from: mtdFrom, to: today, ...mtd },
      ytd: { from: ytdFrom, to: today, ...ytd },
    };
  }

  async dayBook(
    tenantId: string,
    from?: string,
    to?: string,
    retailBranchId?: string,
    legalEntityId?: string,
  ) {
    const scope = (retailBranchId ?? 'hq').trim();
    const where: Prisma.ManufactureCashBookEntryWhereInput = {
      tenantId,
      ...this.retailBranchScopeFilter(retailBranchId),
      ...(legalEntityId ? { legalEntityId } : {}),
    };
    if (from || to) {
      where.entryDate = {};
      const fromDay = from?.slice(0, 10);
      const toDay = to?.slice(0, 10);
      if (fromDay) where.entryDate.gte = dbDateFromIstCalendar(fromDay);
      if (toDay) where.entryDate.lt = dbDateFromIstCalendar(addIstCalendarDays(toDay, 1));
    }

    const entries = await this.prisma.manufactureCashBookEntry.findMany({
      where,
      orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
      take: 500,
      include: {
        bankAccount: { select: { id: true, label: true, bankName: true } },
      },
    });

    const ledgerLines = entries.filter((e) => !isCounterShiftCashBookEntry(e));

    const balances = await this.dayBookBalances(tenantId, scope, legalEntityId);

    const periodIn = round2(
      ledgerLines
        .filter((e) => e.direction === ManufactureCashBookDirection.IN)
        .reduce((s, e) => s + Number(e.amount), 0),
    );
    const periodOut = round2(
      ledgerLines
        .filter((e) => e.direction === ManufactureCashBookDirection.OUT)
        .reduce((s, e) => s + Number(e.amount), 0),
    );

    const dailySummary = buildDayBookDailySummary(ledgerLines);

    return {
      branchScope: scope,
      legalEntityId: legalEntityId ?? null,
      balances,
      periodIn,
      periodOut,
      netFlow: round2(periodIn - periodOut),
      dailySummary,
      entries: await this.formatCashEntries(tenantId, ledgerLines),
    };
  }

  private async cashLedgerBalance(
    tenantId: string,
    account: ManufactureCashAccount,
    retailBranchId?: string,
    bankAccountId?: string,
  ) {
    const scope = (retailBranchId ?? 'hq').trim();
    if (account === ManufactureCashAccount.BANK && bankAccountId) {
      const branchId = scope === 'all' || scope === 'hq' ? null : scope;
      return this.bankAccounts.accountBalance(tenantId, bankAccountId, branchId);
    }
    if (account === ManufactureCashAccount.BANK && scope === 'all') {
      const perBank = await this.bankAccounts.balancesForTenant(tenantId);
      return round2([...perBank.values()].reduce((s, n) => s + n, 0));
    }
    const branchKey = scope === 'all' ? null : scope === 'hq' ? null : scope;
    return this.accountBalance(tenantId, account, branchKey);
  }

  private async dayBookBalances(tenantId: string, scope: string, _legalEntityId?: string) {
    if (scope === 'all') {
      const bankMap = await this.bankAccounts.balancesForTenant(tenantId);
      const bankRows = await this.prisma.manufactureTreasuryBankAccount.findMany({
        where: { tenantId, isActive: true },
        select: { id: true, label: true },
      });
      const bankBalances = bankRows.map((b) => ({
        account: 'BANK',
        label: b.label,
        bankAccountId: b.id,
        balance: bankMap.get(b.id) ?? 0,
      }));
      const branches = await this.prisma.manufactureRetailBranch.findMany({
        where: { tenantId, status: 'ACTIVE' },
        select: { id: true, code: true, name: true },
        orderBy: { code: 'asc' },
      });
      const branchCash: Array<{ account: string; label: string; retailBranchId: string; balance: number }> =
        [];
      for (const br of branches) {
        const bal = await this.accountBalance(tenantId, ManufactureCashAccount.CASH, br.id);
        if (bal !== 0) {
          branchCash.push({
            account: 'CASH',
            label: `${br.name} (${br.code})`,
            retailBranchId: br.id,
            balance: bal,
          });
        }
      }
      const hqCash = await this.accountBalance(tenantId, ManufactureCashAccount.CASH, null);
      const hqUpi = await this.accountBalance(tenantId, ManufactureCashAccount.UPI, null);
      const rows: Array<{
        account: string;
        label?: string;
        balance: number;
        bankAccountId?: string;
        retailBranchId?: string;
      }> = [];
      if (hqCash !== 0) rows.push({ account: 'CASH', label: 'Company (HQ) cash', balance: hqCash });
      rows.push(...branchCash);
      rows.push(...bankBalances);
      if (hqUpi !== 0) rows.push({ account: 'UPI', label: 'Company UPI', balance: hqUpi });
      if (!rows.length) {
        return [
          { account: 'CASH', balance: 0 },
          { account: 'BANK', balance: 0 },
          { account: 'UPI', balance: 0 },
        ];
      }
      return rows;
    }

    const branchKey = scope === 'hq' ? null : scope;
    const balances = await Promise.all(
      [ManufactureCashAccount.CASH, ManufactureCashAccount.BANK, ManufactureCashAccount.UPI].map(
        async (acc) => ({
          account: acc,
          balance: await this.accountBalance(tenantId, acc, branchKey),
        }),
      ),
    );
    if (scope !== 'hq' && _legalEntityId) {
      return balances.map((b) => ({ ...b, label: undefined }));
    }
    if (scope === 'hq') {
      const bankMap = await this.bankAccounts.balancesForTenant(tenantId);
      const totalBank = round2([...bankMap.values()].reduce((s, n) => s + n, 0));
      return balances.map((b) =>
        b.account === 'BANK' ? { ...b, balance: totalBank, label: 'All company bank accounts' } : b,
      );
    }
    return balances;
  }

  async listCashTransfers(
    tenantId: string,
    retailBranchId?: string,
    status?: string,
    legalEntityId?: string,
  ) {
    const where: Prisma.ManufactureCashTransferWhereInput = { tenantId };
    const branchId = retailBranchId?.trim();
    if (branchId) {
      where.retailBranchId = branchId;
    }
    if (status) where.approvalStatus = status as ManufacturePaymentApprovalStatus;
    /** Branch desk passes retailBranchId — do not widen to all outlets under the GST unit. */
    if (!branchId && legalEntityId) {
      const identityBranchIds = (
        await this.prisma.branch.findMany({
          where: { tenantId, legalEntityId, deletedAt: null },
          select: { id: true },
        })
      ).map((b) => b.id);
      const retailIds = identityBranchIds.length
        ? (
            await this.prisma.manufactureRetailBranch.findMany({
              where: { tenantId, branchId: { in: identityBranchIds } },
              select: { id: true },
            })
          ).map((r) => r.id)
        : [];
      if (!retailIds.length) return { transfers: [] };
      where.retailBranchId = retailIds.length === 1 ? retailIds[0] : { in: retailIds };
    }

    const rows = await this.prisma.manufactureCashTransfer.findMany({
      where,
      orderBy: [{ transferDate: 'desc' }, { createdAt: 'desc' }],
      take: 200,
      include: {
        retailBranch: { select: { id: true, code: true, name: true } },
        toBankAccount: {
          select: { id: true, label: true, bankName: true, accountNo: true },
        },
      },
    });
    return { transfers: rows.map((r) => this.formatCashTransfer(r)) };
  }

  /**
   * Physical cash at counters can also appear in branch cash_book (ledger) when:
   * - opening float left the manager safe without a ledger OUT, or
   * - cash sales posted to ledger while counter is still open / pending handover.
   */
  private async counterCashDoubleCountAdjustment(
    tenantId: string,
    retailBranchId: string,
    openSessions: Array<{ operatorUserId: string; businessDate: Date; openingCash?: unknown }>,
    pendingSessions: Array<{ operatorUserId: string; businessDate: Date }>,
  ) {
    const openingFloatFromSafe = round2(
      openSessions.reduce((sum, s) => sum + Number(s.openingCash ?? 0), 0),
    );

    let cashSalesInLedgerAndDrawer = 0;
    const sessions = [
      ...openSessions.map((s) => ({
        operatorUserId: s.operatorUserId,
        businessDate: s.businessDate,
      })),
      ...pendingSessions.map((s) => ({
        operatorUserId: s.operatorUserId,
        businessDate: s.businessDate,
      })),
    ];

    for (const s of sessions) {
      const businessDateStr = businessDateFromDb(s.businessDate);
      const start = parseIstCalendarDate(businessDateStr);
      const end = parseIstCalendarDate(addIstCalendarDays(businessDateStr, 1));
      const payments = await this.prisma.manufactureSupplyBillPayment.findMany({
        where: {
          tenantId,
          status: ManufacturePaymentApprovalStatus.APPROVED,
          paymentMode: { equals: 'CASH', mode: 'insensitive' },
          supplyBill: {
            retailBranchId,
            createdBy: s.operatorUserId,
            billDate: { gte: start, lt: end },
            status: { not: ManufactureSupplyBillStatus.CANCELLED },
          },
        },
        select: { id: true, amount: true },
      });
      for (const p of payments) {
        const posted = await this.prisma.manufactureCashBookEntry.findFirst({
          where: {
            tenantId,
            sourceType: ManufactureCashBookSource.SALE_RECEIPT,
            sourceId: p.id,
          },
          select: { id: true },
        });
        if (posted) {
          cashSalesInLedgerAndDrawer = round2(
            cashSalesInLedgerAndDrawer + Number(p.amount),
          );
        }
      }
    }

    return { openingFloatFromSafe, cashSalesInLedgerAndDrawer };
  }

  async cashPosition(tenantId: string, retailBranchId: string) {
    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: retailBranchId, tenantId },
    });
    if (!branch) throw new BadRequestException('Invalid retail branch');

    if (this.counter) {
      await this.counter.applyCounterHygieneForBranch(tenantId, retailBranchId);
    }

    await this.repairApprovedExpenseCashLedgerForBranch(tenantId, retailBranchId);

    const ledgerCash = await this.accountBalance(tenantId, ManufactureCashAccount.CASH, retailBranchId);
    const pendingAgg = await this.prisma.manufactureCashTransfer.aggregate({
      where: {
        tenantId,
        retailBranchId,
        approvalStatus: ManufacturePaymentApprovalStatus.PENDING_APPROVAL,
      },
      _sum: { amount: true },
      _count: true,
    });
    const pendingTransferAmount = round2(Number(pendingAgg._sum.amount ?? 0));

    const openSessions = await this.prisma.manufactureRetailBranchCounterSession.findMany({
      where: {
        tenantId,
        retailBranchId,
        status: ManufactureRetailCounterSessionStatus.OPEN,
      },
      select: {
        operatorUserId: true,
        businessDate: true,
        openingCash: true,
      },
    });
    const pendingSessions = await this.prisma.manufactureRetailBranchCounterSession.findMany({
      where: {
        tenantId,
        retailBranchId,
        status: ManufactureRetailCounterSessionStatus.CLOSED_PENDING,
      },
      select: {
        operatorUserId: true,
        expectedCash: true,
        actualCash: true,
        businessDate: true,
      },
    });

    let unreleasedCounterCash = 0;
    if (this.counter) {
      for (const s of openSessions) {
        const date = businessDateFromDb(s.businessDate);
        const totals = await this.counter.computeShiftTotals(
          tenantId,
          retailBranchId,
          s.operatorUserId,
          date,
          Number(s.openingCash),
        );
        unreleasedCounterCash = round2(unreleasedCounterCash + totals.expectedCashInDrawer);
      }
    }

    const pendingHandoverCash = round2(
      pendingSessions.reduce(
        (sum, s) => sum + Number(s.actualCash ?? s.expectedCash ?? 0),
        0,
      ),
    );

    const today = istCalendarDate();
    const start = parseIstCalendarDate(today);
    const end = parseIstCalendarDate(addIstCalendarDays(today, 1));

    let deferredCashSales = 0;
    if (openSessions.length) {
      for (const s of openSessions) {
        const payments = await this.prisma.manufactureSupplyBillPayment.findMany({
          where: {
            tenantId,
            status: ManufacturePaymentApprovalStatus.APPROVED,
            paymentMode: { equals: 'CASH', mode: 'insensitive' },
            supplyBill: {
              retailBranchId,
              createdBy: s.operatorUserId,
              billDate: { gte: start, lt: end },
              status: { not: ManufactureSupplyBillStatus.CANCELLED },
            },
          },
          select: { id: true, amount: true },
        });
        for (const p of payments) {
          const posted = await this.prisma.manufactureCashBookEntry.findFirst({
            where: {
              tenantId,
              sourceType: ManufactureCashBookSource.SALE_RECEIPT,
              sourceId: p.id,
            },
            select: { id: true },
          });
          if (!posted) deferredCashSales = round2(deferredCashSales + Number(p.amount));
        }
      }
    }

    /** Cash collected on bills but not yet in branch cash_book (counter not settled, or legacy bills). */
    let unpostedCashSales = 0;
    const branchCashPayments = await this.prisma.manufactureSupplyBillPayment.findMany({
      where: {
        tenantId,
        status: ManufacturePaymentApprovalStatus.APPROVED,
        paymentMode: { equals: 'CASH', mode: 'insensitive' },
        supplyBill: {
          retailBranchId,
          status: { not: ManufactureSupplyBillStatus.CANCELLED },
        },
      },
      select: { id: true, amount: true },
    });
    for (const p of branchCashPayments) {
      const posted = await this.prisma.manufactureCashBookEntry.findFirst({
        where: {
          tenantId,
          sourceType: ManufactureCashBookSource.SALE_RECEIPT,
          sourceId: p.id,
        },
        select: { id: true },
      });
      if (!posted) unpostedCashSales = round2(unpostedCashSales + Number(p.amount));
    }
    const legacyCashBills = await this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId,
        retailBranchId,
        status: { not: ManufactureSupplyBillStatus.CANCELLED },
        paymentMode: ManufactureSalePaymentMode.CASH,
        amountPaid: { gt: 0 },
        payments: { none: {} },
      },
      select: { amountPaid: true },
    });
    for (const b of legacyCashBills) {
      unpostedCashSales = round2(unpostedCashSales + Number(b.amountPaid));
    }

    const todayBills = await this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId,
        retailBranchId,
        billDate: { gte: start, lt: end },
        status: { not: ManufactureSupplyBillStatus.CANCELLED },
      },
      select: { paymentMode: true, grandTotal: true },
    });
    let todayCashSales = 0;
    let todayUpiSales = 0;
    let todayCardSales = 0;
    for (const b of todayBills) {
      const total = Number(b.grandTotal);
      if (total < 0) continue;
      const mode = String(b.paymentMode ?? 'CASH').toUpperCase();
      if (mode === 'CASH') todayCashSales += total;
      else if (mode === 'UPI') todayUpiSales += total;
      else if (mode === 'BANK') todayCardSales += total;
    }

    const { accounts: bankPickerAccounts } = await this.bankAccounts.listForBranch(
      tenantId,
      retailBranchId,
    );

    const deskSnapshot = this.counter
      ? await this.counter.cashDeskSnapshot(tenantId, retailBranchId)
      : null;

    const { openingFloatFromSafe, cashSalesInLedgerAndDrawer } =
      await this.counterCashDoubleCountAdjustment(
        tenantId,
        retailBranchId,
        openSessions,
        pendingSessions,
      );
    const ledgerDoubleCount = round2(openingFloatFromSafe + cashSalesInLedgerAndDrawer);
    /** Cash physically in manager safe (excludes float + sales still in biller drawers but already on ledger). */
    const managerSafeCash = round2(Math.max(0, ledgerCash - ledgerDoubleCount));

    const releasedCash = managerSafeCash;
    const withBillers = round2(
      deskSnapshot?.totalCashWithBillers ?? unreleasedCounterCash + pendingHandoverCash,
    );
    const notInLedgerYet = unpostedCashSales;
    /** Bills marked cash but no ledger line yet — often in drawer; don't double-count vs biller snapshot. */
    const unpostedBeyondBillers = round2(
      Math.max(0, unpostedCashSales - Math.min(unpostedCashSales, withBillers)),
    );
    const physicalCashTotal = round2(managerSafeCash + withBillers + unpostedBeyondBillers);
    const availableCashForDeposit = round2(
      Math.max(0, physicalCashTotal - withBillers - pendingTransferAmount),
    );

    const monthTo = istCalendarDate();
    const monthFrom = `${monthTo.slice(0, 8)}01`;
    const monthLedger = await this.cashLedger(
      tenantId,
      ManufactureCashAccount.CASH,
      monthFrom,
      monthTo,
      retailBranchId,
    );
    const monthCashPeriodIn = Number(monthLedger.periodIn ?? 0);
    const monthCashPeriodOut = Number(monthLedger.periodOut ?? 0);
    const monthCashNet = round2(monthCashPeriodIn - monthCashPeriodOut);

    return {
      retailBranchId,
      ledgerCashBalance: managerSafeCash,
      ledgerCashBookBalance: ledgerCash,
      ledgerDoubleCountAdjustment: ledgerDoubleCount,
      pendingTransferAmount,
      pendingTransferCount: pendingAgg._count,
      availableCashForDeposit,
      physicalCashTotal,
      unreleasedCounterCash,
      deferredCashSales,
      unpostedCashSales,
      pendingHandoverCash,
      openCounterCount: openSessions.length,
      todayCashSales: round2(todayCashSales),
      todayUpiSales: round2(todayUpiSales),
      todayCardSales: round2(todayCardSales),
      bankAccounts: bankPickerAccounts,
      cashSummary: {
        releasedInLedger: releasedCash,
        withBillers,
        notInLedgerYet,
        readyToDeposit: availableCashForDeposit,
        physicalCashTotal,
        todayCashSales: round2(todayCashSales),
        monthCashFlow: {
          from: monthFrom,
          to: monthTo,
          periodIn: monthCashPeriodIn,
          periodOut: monthCashPeriodOut,
          net: monthCashNet,
        },
      },
      monthCashFlow: {
        from: monthFrom,
        to: monthTo,
        periodIn: monthCashPeriodIn,
        periodOut: monthCashPeriodOut,
        net: monthCashNet,
      },
      cashDesk: deskSnapshot,
      ledgerRules: {
        cashLedger:
          'Branch cash account: IN from approved cash sales (after counter settlement when applicable) and cash refunds reversed; OUT only from approved branch expenses (cash) and approved cash→bank/UPI deposits.',
        bankLedger:
          'Branch bank/UPI ledger: IN from UPI/card/bank sales and from approved cash deposits; not a duplicate of cash sales still in the drawer.',
        physicalTotal:
          'Total physical cash = manager safe + biller counters.',
        spendable:
          'Bank deposit and expenses use manager safe only. Cash bills move to manager safe when you approve biller handover (not when the bill is saved).',
        depositMax:
          'Can deposit to bank (max) = manager safe + cash bills not yet in ledger (when not with billers), minus pending deposit requests. Submitting a deposit posts missing sale receipts to the ledger first.',
        expenseOut:
          'Expense reduces manager safe when final approver posts it (cash OUT line). Pending expenses do not change safe or deposit max until approved.',
        bankTransferOut:
          'When a cash→bank transfer is approved: cash OUT + bank IN. Until then it only holds deposit max, not ledger balance.',
      },
    };
  }

  async createCashTransfer(
    tenantId: string,
    userId: string,
    dto: {
      retailBranchId: string;
      amount: number;
      transferDate?: string;
      notes?: string;
      toAccount?: 'BANK' | 'UPI';
      bankAccountId?: string;
    },
    permissions: string[],
  ) {
    const amount = round2(dto.amount);
    if (amount <= 0) throw new BadRequestException('Invalid transfer amount');

    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: dto.retailBranchId, tenantId },
    });
    if (!branch) throw new BadRequestException('Invalid retail branch');

    const position = await this.cashPosition(tenantId, dto.retailBranchId);
    const depositCap = round2(Number(position.availableCashForDeposit ?? 0));
    if (amount > depositCap + 0.01) {
      throw new BadRequestException(
        `Available for bank deposit is ${depositCap} (physical cash in manager control minus pending requests ₹${position.pendingTransferAmount}). Biller counter cash cannot be deposited until handover is approved.`,
      );
    }

    await this.ensureBranchCashLedgerForDeposit(
      tenantId,
      dto.retailBranchId,
      userId,
      amount,
    );

    const toAccount =
      dto.toAccount === 'UPI' ? ManufactureCashAccount.UPI : ManufactureCashAccount.BANK;

    let toBankAccountId: string | null = null;
    if (toAccount === ManufactureCashAccount.BANK) {
      const bank = await this.bankAccounts.requireForBranch(
        tenantId,
        dto.retailBranchId,
        dto.bankAccountId,
      );
      toBankAccountId = bank.id;
    }

    const y = new Date().getFullYear();
    const count = await this.prisma.manufactureCashTransfer.count({
      where: { tenantId, transferNo: { startsWith: `CT-${y}-` } },
    });
    const transferNo = `CT-${y}-${String(count + 1).padStart(4, '0')}`;
    const transferDate = resolveTransactionDateToday(dto.transferDate);
    const autoApprove = canAutoApproveCashTransfer(permissions);

    const orgCtx = await resolveRetailBranchOrgContext(this.prisma, tenantId, dto.retailBranchId);

    const transfer = await this.prisma.$transaction(async (tx) => {
      const row = await tx.manufactureCashTransfer.create({
        data: {
          tenantId,
          retailBranchId: dto.retailBranchId,
          transferNo,
          transferDate,
          amount,
          fromAccount: ManufactureCashAccount.CASH,
          toAccount,
          toBankAccountId,
          notes: dto.notes?.trim(),
          approvalStatus: autoApprove
            ? ManufacturePaymentApprovalStatus.APPROVED
            : ManufacturePaymentApprovalStatus.PENDING_APPROVAL,
          createdBy: userId,
          ...(autoApprove ? { approvedBy: userId, approvedAt: new Date() } : {}),
        },
        include: {
          retailBranch: { select: { id: true, code: true, name: true } },
          toBankAccount: {
            select: { id: true, label: true, bankName: true, accountNo: true },
          },
        },
      });

      if (autoApprove) {
        await this.postCashTransferEntries(tx, tenantId, row, orgCtx, userId);
      }

      return row;
    });

    return {
      transfer: this.formatCashTransfer(transfer),
      pendingApproval: !autoApprove,
      message: autoApprove
        ? 'Cash transferred to bank'
        : 'Transfer submitted for accounts / owner approval',
    };
  }

  async approveCashTransfer(
    tenantId: string,
    transferId: string,
    userId?: string,
    permissions: string[] = [],
    dto?: { utrNumber?: string; bankSlipUrl?: string },
  ) {
    if (permissions.length && !canApproveCashTransfer(permissions)) {
      throw new BadRequestException('Not allowed to approve cash transfers');
    }
    const transfer = await this.prisma.manufactureCashTransfer.findFirst({
      where: { id: transferId, tenantId },
    });
    if (!transfer) throw new NotFoundException('Transfer not found');
    if (transfer.approvalStatus !== ManufacturePaymentApprovalStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Transfer is not pending approval');
    }

    await this.ensureBranchCashLedgerForDeposit(
      tenantId,
      transfer.retailBranchId,
      userId,
      Number(transfer.amount),
    );

    const cashBal = await this.accountBalance(
      tenantId,
      ManufactureCashAccount.CASH,
      transfer.retailBranchId,
    );
    if (Number(transfer.amount) > cashBal) {
      throw new BadRequestException(`Insufficient cash balance (${cashBal})`);
    }

    const orgCtx = await resolveRetailBranchOrgContext(
      this.prisma,
      tenantId,
      transfer.retailBranchId,
    );

    const utr = dto?.utrNumber?.trim();
    const slip = dto?.bankSlipUrl?.trim();
    const noteParts = [transfer.notes?.trim(), utr ? `UTR: ${utr}` : '', slip ? `Slip: ${slip}` : ''].filter(
      Boolean,
    );

    let toBankAccountId = transfer.toBankAccountId;
    if (transfer.toAccount === ManufactureCashAccount.BANK && !toBankAccountId) {
      const bank = await this.bankAccounts.requireForBranch(tenantId, transfer.retailBranchId);
      toBankAccountId = bank.id;
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.manufactureCashTransfer.update({
        where: { id: transferId },
        data: {
          approvalStatus: ManufacturePaymentApprovalStatus.APPROVED,
          approvedBy: userId,
          approvedAt: new Date(),
          ...(toBankAccountId && toBankAccountId !== transfer.toBankAccountId
            ? { toBankAccountId }
            : {}),
          ...(noteParts.length ? { notes: noteParts.join(' · ') } : {}),
        },
        include: {
          retailBranch: { select: { id: true, code: true, name: true } },
          toBankAccount: {
            select: { id: true, label: true, bankName: true, accountNo: true },
          },
        },
      });

      const existing = await tx.manufactureCashBookEntry.findFirst({
        where: {
          tenantId,
          sourceType: ManufactureCashBookSource.TRANSFER,
          sourceId: transferId,
        },
      });
      if (!existing) {
        await this.postCashTransferEntries(tx, tenantId, row, orgCtx, userId);
      } else if (
        row.toAccount === ManufactureCashAccount.BANK &&
        row.toBankAccountId &&
        existing.account === ManufactureCashAccount.BANK &&
        !existing.bankAccountId
      ) {
        await tx.manufactureCashBookEntry.updateMany({
          where: {
            tenantId,
            sourceType: ManufactureCashBookSource.TRANSFER,
            sourceId: transferId,
            account: ManufactureCashAccount.BANK,
            bankAccountId: null,
          },
          data: { bankAccountId: row.toBankAccountId },
        });
      }

      return row;
    });

    return { transfer: this.formatCashTransfer(updated) };
  }

  async rejectCashTransfer(tenantId: string, transferId: string, reason?: string, userId?: string) {
    const transfer = await this.prisma.manufactureCashTransfer.findFirst({
      where: { id: transferId, tenantId },
    });
    if (!transfer) throw new NotFoundException('Transfer not found');
    if (transfer.approvalStatus !== ManufacturePaymentApprovalStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Transfer is not pending approval');
    }

    const updated = await this.prisma.manufactureCashTransfer.update({
      where: { id: transferId },
      data: {
        approvalStatus: ManufacturePaymentApprovalStatus.REJECTED,
        rejectedBy: userId,
        rejectedAt: new Date(),
        rejectionReason: reason?.trim(),
      },
      include: {
        retailBranch: { select: { id: true, code: true, name: true } },
        toBankAccount: {
          select: { id: true, label: true, bankName: true, accountNo: true },
        },
      },
    });

    return { transfer: this.formatCashTransfer(updated) };
  }

  /** Manual receipt (IN) or payment (OUT) on cash / bank / UPI book. */
  async createManualVoucher(
    tenantId: string,
    userId: string,
    dto: {
      direction: 'IN' | 'OUT';
      account: string;
      amount: number;
      entryDate?: string;
      narration: string;
      refNo?: string;
      retailBranchId?: string;
      legalEntityId?: string;
      bankAccountId?: string;
    },
    permissions: string[],
  ) {
    if (!canViewFinanceSensitive(permissions) && !permissions.includes('manufacture.branch.manage')) {
      throw new BadRequestException('Not allowed to post manual vouchers');
    }
    const financeWide = canViewFinanceSensitive(permissions);
    const narration = dto.narration?.trim();
    if (!narration || narration.length < 3) {
      throw new BadRequestException('Narration is required (min 3 characters)');
    }
    const amount = round2(dto.amount);
    if (amount <= 0) throw new BadRequestException('Amount must be positive');

    const acc = this.parseAccount(dto.account);
    const direction =
      dto.direction === 'OUT'
        ? ManufactureCashBookDirection.OUT
        : ManufactureCashBookDirection.IN;

    const retailBranchId = dto.retailBranchId?.trim() || null;
    if (!financeWide && !retailBranchId) {
      throw new BadRequestException('Select a branch for this voucher');
    }

    let bankAccountId: string | null = null;
    if (acc === ManufactureCashAccount.BANK) {
      if (!dto.bankAccountId) throw new BadRequestException('Bank account is required for BANK vouchers');
      await this.bankAccounts.getById(tenantId, dto.bankAccountId);
      bankAccountId = dto.bankAccountId;
      if (retailBranchId) {
        await this.bankAccounts.requireForBranch(tenantId, retailBranchId, bankAccountId);
      }
    }

    const orgCtx = retailBranchId
      ? await resolveRetailBranchOrgContext(this.prisma, tenantId, retailBranchId)
      : null;
    const legalEntityId = dto.legalEntityId ?? orgCtx?.legalEntityId ?? null;
    const businessUnitId = orgCtx?.businessUnitId ?? null;

    if (direction === ManufactureCashBookDirection.OUT) {
      const balance =
        acc === ManufactureCashAccount.BANK && bankAccountId
          ? await this.bankAccounts.accountBalance(tenantId, bankAccountId, retailBranchId)
          : await this.accountBalance(tenantId, acc, retailBranchId);
      if (amount > balance) {
        throw new BadRequestException(`Insufficient balance (${balance})`);
      }
    }

    const entryDay = dto.entryDate?.slice(0, 10) ?? istCalendarDate();
    const entryDate = dbDateFromIstCalendar(entryDay);
    const y = new Date().getFullYear();
    const count = await this.prisma.manufactureCashBookEntry.count({
      where: { tenantId, refNo: { startsWith: `MV-${y}-` } },
    });
    const refNo = dto.refNo?.trim() || `MV-${y}-${String(count + 1).padStart(5, '0')}`;
    const voucherId = randomUUID();

    const row = await this.prisma.$transaction(async (tx) =>
      this.postCashBookEntry(tx, tenantId, {
        entryDate,
        account: acc,
        direction,
        amount,
        sourceType: ManufactureCashBookSource.ADJUSTMENT,
        sourceId: voucherId,
        refNo,
        narration,
        legalEntityId,
        businessUnitId,
        retailBranchId,
        bankAccountId: acc === ManufactureCashAccount.BANK ? bankAccountId : null,
        createdBy: userId,
      }),
    );

    const withBank = await this.prisma.manufactureCashBookEntry.findUnique({
      where: { id: row.id },
      include: { bankAccount: { select: { id: true, label: true, bankName: true } } },
    });
    const formatted = withBank
      ? (await this.formatCashEntries(tenantId, [withBank]))[0]
      : {
          id: row.id,
          refNo,
          amount,
          direction: dto.direction,
          account: acc,
        };

    return { entry: formatted };
  }

  private async postCashTransferEntries(
    tx: Prisma.TransactionClient,
    tenantId: string,
    transfer: {
      id: string;
      transferNo: string;
      transferDate: Date;
      amount: Prisma.Decimal;
      fromAccount: ManufactureCashAccount;
      toAccount: ManufactureCashAccount;
      toBankAccountId?: string | null;
      retailBranchId: string;
      notes: string | null;
    },
    orgCtx: Awaited<ReturnType<typeof resolveRetailBranchOrgContext>>,
    userId?: string,
  ) {
    const amount = Number(transfer.amount);
    const narration = transfer.notes?.trim() || `Cash deposit ${transfer.transferNo}`;

    await this.postCashBookEntry(tx, tenantId, {
      entryDate: transfer.transferDate,
      account: transfer.fromAccount,
      direction: ManufactureCashBookDirection.OUT,
      amount,
      legalEntityId: orgCtx?.legalEntityId ?? null,
      businessUnitId: orgCtx?.businessUnitId ?? null,
      retailBranchId: transfer.retailBranchId,
      sourceType: ManufactureCashBookSource.TRANSFER,
      sourceId: transfer.id,
      refNo: transfer.transferNo,
      narration,
      createdBy: userId,
    });

    await this.postCashBookEntry(tx, tenantId, {
      entryDate: transfer.transferDate,
      account: transfer.toAccount,
      direction: ManufactureCashBookDirection.IN,
      amount,
      legalEntityId: orgCtx?.legalEntityId ?? null,
      businessUnitId: orgCtx?.businessUnitId ?? null,
      retailBranchId: transfer.retailBranchId,
      bankAccountId:
        transfer.toAccount === ManufactureCashAccount.BANK ? transfer.toBankAccountId ?? null : null,
      sourceType: ManufactureCashBookSource.TRANSFER,
      sourceId: transfer.id,
      refNo: transfer.transferNo,
      narration,
      createdBy: userId,
    });
  }

  private parseCashTransferNotes(notes?: string | null) {
    const raw = notes?.trim() ?? '';
    const slipMatch = raw.match(/\bSlip:\s*(\S+)/i);
    const utrMatch = raw.match(/\bUTR:\s*([^·]+)/i);
    const depositSlipUrl = slipMatch?.[1] ?? null;
    const utrNumber = utrMatch?.[1]?.trim() ?? null;
    const cleaned = raw
      .replace(/\bSlip:\s*\S+/gi, '')
      .replace(/\bUTR:\s*[^·]+/gi, '')
      .replace(/\s*·\s*/g, ' · ')
      .replace(/^ · | · $/g, '')
      .trim();
    return { depositSlipUrl, utrNumber, notesDisplay: cleaned || null };
  }

  private formatCashTransfer(
    r: Prisma.ManufactureCashTransferGetPayload<{
      include: {
        retailBranch: { select: { id: true; code: true; name: true } };
        toBankAccount: { select: { id: true; label: true; bankName: true; accountNo: true } };
      };
    }>,
  ) {
    const parsed = this.parseCashTransferNotes(r.notes);
    return {
      id: r.id,
      transferNo: r.transferNo,
      transferDate: r.transferDate.toISOString().slice(0, 10),
      amount: Number(r.amount),
      fromAccount: r.fromAccount,
      toAccount: r.toAccount,
      bankAccountId: r.toBankAccountId,
      bankAccount: r.toBankAccount
        ? {
            id: r.toBankAccount.id,
            label: r.toBankAccount.label,
            bankName: r.toBankAccount.bankName,
            accountNo: r.toBankAccount.accountNo,
          }
        : null,
      notes: r.notes,
      notesDisplay: parsed.notesDisplay,
      depositSlipUrl: parsed.depositSlipUrl,
      utrNumber: parsed.utrNumber,
      approvalStatus: r.approvalStatus,
      retailBranchId: r.retailBranchId,
      branch: r.retailBranch ?? null,
      approvedAt: r.approvedAt?.toISOString() ?? null,
      rejectionReason: r.rejectionReason,
      createdAt: r.createdAt.toISOString(),
    };
  }

  async profitAndLoss(tenantId: string, from?: string, to?: string, legalEntityId?: string) {
    const billWhere: Prisma.ManufactureSupplyBillWhereInput = {
      tenantId,
      status: { not: ManufactureSupplyBillStatus.CANCELLED },
      ...(legalEntityId ? { legalEntityId } : {}),
    };
    const expWhere: Prisma.ManufactureExpenseWhereInput = {
      tenantId,
      approvalStatus: ManufacturePaymentApprovalStatus.APPROVED,
      ...(legalEntityId ? { legalEntityId } : {}),
    };
    const incWhere: Prisma.ManufactureOtherIncomeWhereInput = {
      tenantId,
      approvalStatus: ManufacturePaymentApprovalStatus.APPROVED,
    };

    if (from || to) {
      billWhere.billDate = {};
      expWhere.expenseDate = {};
      incWhere.incomeDate = {};
      if (from) {
        billWhere.billDate.gte = new Date(from);
        expWhere.expenseDate.gte = new Date(from);
        incWhere.incomeDate.gte = new Date(from);
      }
      if (to) {
        billWhere.billDate.lte = new Date(to);
        expWhere.expenseDate.lte = new Date(to);
        incWhere.incomeDate.lte = new Date(to);
      }
    }

    const [bills, expenses, incomes, purchases] = await Promise.all([
      this.prisma.manufactureSupplyBill.findMany({ where: billWhere }),
      this.prisma.manufactureExpense.findMany({
        where: expWhere,
        include: { categoryDef: true },
      }),
      this.prisma.manufactureOtherIncome.findMany({
        where: incWhere,
        include: { categoryDef: true },
      }),
      this.prisma.purchaseInvoice.findMany({
        where: {
          tenantId,
          status: { not: 'CANCELLED' },
          ...(from || to
            ? {
                invoiceDate: {
                  ...(from ? { gte: new Date(from) } : {}),
                  ...(to ? { lte: new Date(to) } : {}),
                },
              }
            : {}),
        },
      }),
    ]);

    const salesRevenue = round2(bills.reduce((s, b) => s + Number(b.grandTotal), 0));
    const salesTax = round2(bills.reduce((s, b) => s + Number(b.taxAmount), 0));
    const salesCollected = round2(bills.reduce((s, b) => s + Number(b.amountPaid), 0));
    const otherIncome = round2(incomes.reduce((s, i) => s + Number(i.amount), 0));
    const totalRevenue = round2(salesRevenue + otherIncome);

    const expenseByCategory: Record<string, number> = {};
    let totalExpenses = 0;
    let inputGst = 0;
    let tdsDeducted = 0;
    for (const e of expenses) {
      const key = e.categoryDef?.name ?? e.category;
      const amt = Number(e.amount);
      expenseByCategory[key] = round2((expenseByCategory[key] ?? 0) + amt);
      totalExpenses += amt;
      inputGst += Number(e.gstAmount);
      tdsDeducted += Number(e.tdsAmount);
    }
    totalExpenses = round2(totalExpenses);
    inputGst = round2(inputGst);
    tdsDeducted = round2(tdsDeducted);

    const cogs = round2(purchases.reduce((s, p) => s + Number(p.grandTotal), 0));
    const purchaseTax = round2(purchases.reduce((s, p) => s + Number(p.taxAmount), 0));
    const incomeGst = round2(incomes.reduce((s, i) => s + Number(i.gstAmount), 0));

    const grossProfit = round2(totalRevenue - cogs);
    const operatingProfit = round2(grossProfit - totalExpenses);
    const netProfit = operatingProfit;

    const outputGst = salesTax;
    const netGstPayable = round2(outputGst + incomeGst - inputGst - purchaseTax);

    const cashBalances = await Promise.all(
      [ManufactureCashAccount.CASH, ManufactureCashAccount.BANK, ManufactureCashAccount.UPI].map(
        async (acc) => ({ account: acc, balance: await this.accountBalance(tenantId, acc) }),
      ),
    );

    return {
      period: { from, to },
      revenue: {
        sales: salesRevenue,
        otherIncome,
        total: totalRevenue,
        collected: salesCollected,
      },
      expenses: {
        operating: totalExpenses,
        byCategory: expenseByCategory,
        cogs,
        total: round2(totalExpenses + cogs),
      },
      profit: {
        grossProfit,
        operatingProfit,
        netProfit,
      },
      tax: {
        outputGst,
        inputGst,
        purchaseItc: purchaseTax,
        incomeGst,
        tdsDeducted,
        netGstPayable,
        note: 'Approximate — verify with CA before filing. Output GST from sales bills; ITC from purchases + expense GST.',
      },
      cash: { balances: cashBalances },
    };
  }

  private async sumPostedCashSaleReceipts(tenantId: string, paymentIds: string[]) {
    if (!paymentIds.length) return 0;
    const rows = await this.prisma.manufactureCashBookEntry.findMany({
      where: {
        tenantId,
        sourceType: ManufactureCashBookSource.SALE_RECEIPT,
        sourceId: { in: paymentIds },
      },
      select: { amount: true },
    });
    return round2(rows.reduce((s, r) => s + Number(r.amount), 0));
  }

  /**
   * Before bank deposit: post missing CASH sale receipts so ledger balance matches physical safe.
   * Skips deferred counter flow when force-posting for manager deposit.
   */
  private async ensureBranchCashLedgerForDeposit(
    tenantId: string,
    retailBranchId: string,
    userId: string | undefined,
    requiredAmount: number,
  ) {
    const need = round2(requiredAmount);
    let cashBal = await this.accountBalance(tenantId, ManufactureCashAccount.CASH, retailBranchId);
    if (cashBal >= need - 0.01) return;

    const payments = await this.prisma.manufactureSupplyBillPayment.findMany({
      where: {
        tenantId,
        status: ManufacturePaymentApprovalStatus.APPROVED,
        paymentMode: { equals: 'CASH', mode: 'insensitive' },
        supplyBill: {
          retailBranchId,
          status: { not: ManufactureSupplyBillStatus.CANCELLED },
        },
      },
      orderBy: { paidAt: 'asc' },
    });

    for (const p of payments) {
      if (cashBal >= need - 0.01) break;
      const posted = await this.prisma.manufactureCashBookEntry.findFirst({
        where: {
          tenantId,
          sourceType: ManufactureCashBookSource.SALE_RECEIPT,
          sourceId: p.id,
        },
        select: { id: true },
      });
      if (posted) continue;
      const bill = await this.prisma.manufactureSupplyBill.findFirst({
        where: { id: p.supplyBillId, tenantId },
        select: {
          billNo: true,
          customerName: true,
          legalEntityId: true,
          businessUnitId: true,
          retailBranchId: true,
          billDate: true,
          createdBy: true,
        },
      });
      if (!bill) continue;
      await this.postSaleReceipt(
        tenantId,
        {
          id: p.id,
          amount: p.amount,
          paymentMode: p.paymentMode,
          receiptNo: p.receiptNo,
          paidAt: p.paidAt ?? bill.billDate,
          transactionRef: p.transactionRef,
        },
        bill,
        userId,
        { forcePost: true, ledgerTag: 'branch_deposit_sync' },
      );
      cashBal = round2(cashBal + Number(p.amount));
    }

  }

  /** Cash sales at retail branch stay off manager ledger until counter handover is approved. */
  async shouldDeferCashSaleLedger(
    tenantId: string,
    retailBranchId: string,
    operatorUserId: string,
    billDate: Date,
  ) {
    const day = parseIstCalendarDate(businessDateFromDb(billDate));
    const openAtBranch = await this.prisma.manufactureRetailBranchCounterSession.findFirst({
      where: {
        tenantId,
        retailBranchId,
        status: ManufactureRetailCounterSessionStatus.OPEN,
      },
      select: { id: true },
    });
    if (openAtBranch) return true;
    const counterDeskDay = await this.prisma.manufactureRetailBranchCounterSession.findFirst({
      where: {
        tenantId,
        retailBranchId,
        businessDate: day,
      },
      select: { id: true },
    });
    if (counterDeskDay) return true;

    const session = await this.prisma.manufactureRetailBranchCounterSession.findFirst({
      where: {
        tenantId,
        retailBranchId,
        operatorUserId,
        businessDate: day,
        status: {
          in: [
            ManufactureRetailCounterSessionStatus.OPEN,
            ManufactureRetailCounterSessionStatus.CLOSED_PENDING,
          ],
        },
      },
      select: { id: true },
    });
    if (session) return true;
    const awaitingLedger = await this.prisma.manufactureRetailBranchCounterSession.findFirst({
      where: {
        tenantId,
        retailBranchId,
        operatorUserId,
        businessDate: day,
        status: ManufactureRetailCounterSessionStatus.APPROVED,
        cashLedgerPostedAt: null,
      },
      select: { id: true },
    });
    return !!awaitingLedger;
  }

  /**
   * After counter handover approval — tag shift cash receipts and backfill any missing ledger rows.
   * Count variance stays on the counter session only (not a ledger OUT/IN).
   */
  async releaseCounterSettlement(
    tenantId: string,
    sessionId: string,
    approverUserId?: string,
  ) {
    const session = await this.prisma.manufactureRetailBranchCounterSession.findFirst({
      where: { id: sessionId, tenantId },
    });
    if (!session) return { released: false, reason: 'not_found' };
    if (session.cashLedgerPostedAt) return { released: false, reason: 'already_posted' };
    if (session.status !== ManufactureRetailCounterSessionStatus.APPROVED) {
      return { released: false, reason: 'not_approved' };
    }

    const businessDateStr = businessDateFromDb(session.businessDate);
    const start = parseIstCalendarDate(businessDateStr);
    const end = parseIstCalendarDate(addIstCalendarDays(businessDateStr, 1));

    const billDuringShift: Prisma.ManufactureSupplyBillWhereInput[] = [
      {
        createdBy: session.operatorUserId,
        billDate: { gte: start, lt: end },
      },
    ];
    if (session.openedAt) {
      billDuringShift.push({
        createdAt: {
          gte: session.openedAt,
          ...(session.closedAt ? { lte: session.closedAt } : {}),
        },
      });
    }

    const payments = await this.prisma.manufactureSupplyBillPayment.findMany({
      where: {
        tenantId,
        status: ManufacturePaymentApprovalStatus.APPROVED,
        paymentMode: { equals: 'CASH', mode: 'insensitive' },
        supplyBill: {
          retailBranchId: session.retailBranchId,
          status: { not: ManufactureSupplyBillStatus.CANCELLED },
          OR: billDuringShift,
        },
      },
      include: {
        supplyBill: {
          select: {
            billNo: true,
            customerName: true,
            legalEntityId: true,
            businessUnitId: true,
            retailBranchId: true,
            billDate: true,
            createdBy: true,
          },
        },
      },
    });

    let postedSales = 0;
    let cashSalesInLedger = 0;
    for (const payment of payments) {
      const bill = payment.supplyBill;
      if (!bill) continue;
      const amt = Number(payment.amount);
      const existing = await this.prisma.manufactureCashBookEntry.findFirst({
        where: {
          tenantId,
          sourceType: ManufactureCashBookSource.SALE_RECEIPT,
          sourceId: payment.id,
        },
      });
      if (existing) {
        cashSalesInLedger = round2(cashSalesInLedger + amt);
        if (!existing.counterSessionId) {
          await this.prisma.manufactureCashBookEntry.update({
            where: { id: existing.id },
            data: { counterSessionId: session.id },
          });
        }
        continue;
      }
      await this.postSaleReceipt(
        tenantId,
        {
          id: payment.id,
          amount: payment.amount,
          paymentMode: payment.paymentMode,
          receiptNo: payment.receiptNo,
          paidAt: payment.paidAt ?? session.businessDate,
        },
        {
          billNo: bill.billNo,
          customerName: bill.customerName,
          legalEntityId: bill.legalEntityId,
          businessUnitId: bill.businessUnitId,
          retailBranchId: bill.retailBranchId,
          billDate: bill.billDate,
          createdBy: bill.createdBy,
        },
        approverUserId ?? session.operatorUserId,
        {
          forcePost: true,
          counterSessionId: session.id,
          ledgerTag: CASH_LEDGER_TAGS.RETAIL_SALE_CASH,
        },
      );
      postedSales += 1;
      cashSalesInLedger = round2(cashSalesInLedger + amt);
    }

    const paymentIds = payments.map((p) => p.id);
    const itemizedOnLedger = await this.sumPostedCashSaleReceipts(tenantId, paymentIds);
    const salesOnLedger = round2(Math.max(cashSalesInLedger, itemizedOnLedger));

    const releaseMode: 'ITEMIZED' | 'SETTLEMENT' | 'MIXED' | null =
      salesOnLedger > 0 ? 'ITEMIZED' : null;

    await this.prisma.manufactureRetailBranchCounterSession.update({
      where: { id: session.id },
      data: {
        cashLedgerPostedAt: new Date(),
        cashLedgerReleaseMode: releaseMode,
      },
    });

    return {
      released: true,
      postedSales,
      variancePosted: false,
      releaseMode,
      salesOnLedger,
      handoverBalance: session.cashVariance != null ? Number(session.cashVariance) : 0,
    };
  }

  /** Post sale receipt to cash book — called from sales service on payment approval */
  async postSaleReceipt(
    tenantId: string,
    payment: {
      id: string;
      amount: Prisma.Decimal | number;
      paymentMode: string | null;
      receiptNo?: string | null;
      paidAt?: Date;
      transactionRef?: string | null;
    },
    bill: {
      billNo: string;
      customerName?: string | null;
      legalEntityId?: string | null;
      businessUnitId?: string | null;
      retailBranchId?: string | null;
      billDate?: Date;
      createdBy?: string | null;
    },
    userId?: string,
    opts?: {
      forcePost?: boolean;
      counterSessionId?: string;
      ledgerTag?: string;
    },
  ) {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.manufactureCashBookEntry.findFirst({
        where: {
          tenantId,
          sourceType: ManufactureCashBookSource.SALE_RECEIPT,
          sourceId: payment.id,
        },
      });
      if (existing) return;

      const modeAccount = cashAccountFromPaidVia(payment.paymentMode);
      let account = modeAccount;
      let bankAccountId: string | null = null;
      let bankLabel = '';
      if (bill.retailBranchId) {
        const bank = await this.bankAccounts.resolveForBranch(tenantId, bill.retailBranchId);
        if (bank) {
          bankAccountId = bank.id;
          bankLabel = ` → ${bank.label}`;
          // UPI PG (Razorpay/Cashfree) stays on UPI ledger; card/bank tender uses BANK account.
          if (modeAccount === ManufactureCashAccount.BANK) {
            account = ManufactureCashAccount.BANK;
          }
        }
      }

      const modeLabel = String(payment.paymentMode ?? 'CASH').toUpperCase();
      const pgHint =
        modeLabel === 'UPI' &&
        account === ManufactureCashAccount.UPI &&
        String(payment.transactionRef ?? '').startsWith('pay_')
          ? ' · Razorpay PG'
          : '';
      const tag = opts?.ledgerTag ?? saleLedgerTag(payment.paymentMode, account);
      const saleDay = istCalendarDate(payment.paidAt ?? bill.billDate ?? new Date());
      await this.postCashBookEntry(tx, tenantId, {
        entryDate: dbDateFromIstCalendar(saleDay),
        account,
        direction: ManufactureCashBookDirection.IN,
        amount: Number(payment.amount),
        sourceType: ManufactureCashBookSource.SALE_RECEIPT,
        sourceId: payment.id,
        ledgerTag: tag,
        counterSessionId: opts?.counterSessionId ?? null,
        refNo: payment.receiptNo ?? bill.billNo,
        narration: `Collection (${modeLabel}${pgHint}) — ${bill.customerName ?? bill.billNo}${bankLabel}`,
        legalEntityId: bill.legalEntityId ?? null,
        businessUnitId: bill.businessUnitId ?? null,
        retailBranchId: bill.retailBranchId ?? null,
        bankAccountId,
        createdBy: userId,
      });
    });
  }

  /** Refund on approved retail sale return — cash book OUT (mirror of sale receipt). */
  async postSaleRefund(
    tenantId: string,
    input: {
      returnId: string;
      returnNo: string;
      amount: number;
      refundMode: string;
      refundRef?: string;
      retailBranchId: string;
      legalEntityId?: string | null;
      businessUnitId?: string | null;
      billNo: string;
      customerName?: string | null;
    },
    userId?: string,
  ) {
    if (input.amount <= 0) return;
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.manufactureCashBookEntry.findFirst({
        where: {
          tenantId,
          sourceType: ManufactureCashBookSource.ADJUSTMENT,
          sourceId: input.returnId,
        },
      });
      if (existing) return;

      const modeAccount = cashAccountFromPaidVia(input.refundMode);
      let account = modeAccount;
      let bankAccountId: string | null = null;
      let bankLabel = '';
      if (input.retailBranchId) {
        const bank = await this.bankAccounts.resolveForBranch(tenantId, input.retailBranchId);
        if (bank) {
          bankAccountId = bank.id;
          bankLabel = ` → ${bank.label}`;
          if (modeAccount === ManufactureCashAccount.BANK) {
            account = ManufactureCashAccount.BANK;
          }
        }
      }

      const saleDay = istCalendarDate(new Date());
      await this.postCashBookEntry(tx, tenantId, {
        entryDate: dbDateFromIstCalendar(saleDay),
        account,
        direction: ManufactureCashBookDirection.OUT,
        amount: input.amount,
        sourceType: ManufactureCashBookSource.ADJUSTMENT,
        sourceId: input.returnId,
        ledgerTag: 'RETAIL_SALE_RETURN',
        refNo: input.returnNo,
        narration: `Sale return refund (${String(input.refundMode).toUpperCase()}) — ${input.customerName ?? input.billNo}${bankLabel}${input.refundRef ? ` · ${input.refundRef}` : ''}`,
        legalEntityId: input.legalEntityId ?? null,
        businessUnitId: input.businessUnitId ?? null,
        retailBranchId: input.retailBranchId,
        bankAccountId,
        createdBy: userId,
      });
    });
  }

  /** Physical field cash deposited after owner approves handover — entity-scoped cash book (no retail branch). */
  async postFieldCashHandoverDeposit(
    tenantId: string,
    handover: {
      id: string;
      amountInr: Prisma.Decimal | number;
      businessDate: Date;
      legalEntityId?: string | null;
      employeeId: string;
    },
    userId?: string,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.manufactureCashBookEntry.findFirst({
        where: {
          tenantId,
          sourceType: ManufactureCashBookSource.ADJUSTMENT,
          sourceId: handover.id,
        },
      });
      if (existing) return;

      let businessUnitId: string | null = null;
      if (handover.legalEntityId) {
        const branch = await tx.branch.findFirst({
          where: { tenantId, legalEntityId: handover.legalEntityId, deletedAt: null },
          select: { businessUnitId: true },
          orderBy: { code: 'asc' },
        });
        businessUnitId = branch?.businessUnitId ?? null;
      }

      await this.postCashBookEntry(tx, tenantId, {
        entryDate: handover.businessDate,
        account: ManufactureCashAccount.CASH,
        direction: ManufactureCashBookDirection.IN,
        amount: Number(handover.amountInr),
        sourceType: ManufactureCashBookSource.ADJUSTMENT,
        sourceId: handover.id,
        refNo: `FH-${handover.id.slice(0, 8)}`,
        narration: `Field cash handover (owner approved) — employee ${handover.employeeId.slice(0, 8)}`,
        legalEntityId: handover.legalEntityId ?? null,
        businessUnitId,
        retailBranchId: null,
        createdBy: userId,
      });
    });
  }

  /** Approved expenses must post OUT to cash/bank/UPI ledger — repairs historical gaps. */
  private async ensureExpenseCashBookPosted(
    tx: Prisma.TransactionClient,
    tenantId: string,
    expense: {
      id: string;
      expenseDate: Date;
      amount: unknown;
      paidVia: string | null;
      retailBranchId: string | null;
      legalEntityId: string | null;
      businessUnitId: string | null;
      expenseNo: string;
      description: string | null;
      vendorName: string | null;
      category: ManufactureExpenseCategory;
      approvedBy?: string | null;
      createdBy?: string | null;
    },
    userId?: string,
    orgCtx?: Awaited<ReturnType<typeof resolveRetailBranchOrgContext>> | null,
  ): Promise<{ posted: boolean }> {
    const existing = await tx.manufactureCashBookEntry.findFirst({
      where: {
        tenantId,
        sourceType: ManufactureCashBookSource.EXPENSE,
        sourceId: expense.id,
      },
    });
    if (existing) return { posted: false };

    let legalEntityId = expense.legalEntityId;
    let businessUnitId = expense.businessUnitId;
    if (expense.retailBranchId && (!legalEntityId || !businessUnitId)) {
      const ctx =
        orgCtx ??
        (await resolveRetailBranchOrgContext(this.prisma, tenantId, expense.retailBranchId));
      legalEntityId = legalEntityId ?? ctx?.legalEntityId ?? null;
      businessUnitId = businessUnitId ?? ctx?.businessUnitId ?? null;
    }

    await this.postCashBookEntry(tx, tenantId, {
      entryDate: expense.expenseDate,
      account: cashAccountFromPaidVia(expense.paidVia),
      direction: ManufactureCashBookDirection.OUT,
      amount: Number(expense.amount),
      legalEntityId,
      businessUnitId,
      retailBranchId: expense.retailBranchId ?? null,
      sourceType: ManufactureCashBookSource.EXPENSE,
      sourceId: expense.id,
      refNo: expense.expenseNo,
      narration: expense.description ?? expense.vendorName ?? expense.category,
      createdBy: userId ?? expense.approvedBy ?? expense.createdBy ?? undefined,
    });
    return { posted: true };
  }

  private async repairApprovedExpenseCashLedgerForBranch(
    tenantId: string,
    retailBranchId: string,
    limit = 40,
  ) {
    const approved = await this.prisma.manufactureExpense.findMany({
      where: {
        tenantId,
        retailBranchId,
        approvalStatus: ManufacturePaymentApprovalStatus.APPROVED,
      },
      orderBy: { approvedAt: 'desc' },
      take: limit,
      select: {
        id: true,
        expenseDate: true,
        amount: true,
        paidVia: true,
        retailBranchId: true,
        legalEntityId: true,
        businessUnitId: true,
        expenseNo: true,
        description: true,
        vendorName: true,
        category: true,
        approvedBy: true,
        createdBy: true,
      },
    });
    for (const row of approved) {
      const hasEntry = await this.prisma.manufactureCashBookEntry.findFirst({
        where: {
          tenantId,
          sourceType: ManufactureCashBookSource.EXPENSE,
          sourceId: row.id,
        },
        select: { id: true },
      });
      if (hasEntry) continue;
      await this.prisma.$transaction(async (tx) => {
        await this.ensureExpenseCashBookPosted(
          tx,
          tenantId,
          row,
          row.approvedBy ?? row.createdBy ?? undefined,
        );
      });
    }
  }

  private async postCashBookEntry(
    tx: Prisma.TransactionClient,
    tenantId: string,
    dto: {
      entryDate: Date;
      account: ManufactureCashAccount;
      direction: ManufactureCashBookDirection;
      amount: number;
      sourceType: ManufactureCashBookSource;
      sourceId?: string;
      refNo?: string | null;
      narration?: string | null;
      createdBy?: string;
      legalEntityId?: string | null;
      businessUnitId?: string | null;
      retailBranchId?: string | null;
      bankAccountId?: string | null;
      ledgerTag?: string | null;
      counterSessionId?: string | null;
    },
  ) {
    const branchScope = dto.retailBranchId ?? null;
    const bankScope = dto.bankAccountId ?? null;
    const createdAt = new Date();
    const prevBal = await this.sumCashBookBalanceBefore(
      tx,
      tenantId,
      dto.account,
      branchScope,
      bankScope,
      dto.entryDate,
      createdAt,
    );
    const delta = dto.direction === ManufactureCashBookDirection.IN ? dto.amount : -dto.amount;
    const balanceAfter = round2(prevBal + delta);

    return tx.manufactureCashBookEntry.create({
      data: {
        tenantId,
        legalEntityId: dto.legalEntityId ?? null,
        businessUnitId: dto.businessUnitId ?? null,
        retailBranchId: dto.retailBranchId ?? null,
        bankAccountId:
          dto.account === ManufactureCashAccount.BANK ? dto.bankAccountId ?? null : null,
        entryDate: dto.entryDate,
        account: dto.account,
        direction: dto.direction,
        amount: dto.amount,
        balanceAfter,
        sourceType: dto.sourceType,
        sourceId: dto.sourceId,
        ledgerTag: dto.ledgerTag ?? null,
        counterSessionId: dto.counterSessionId ?? null,
        refNo: dto.refNo,
        narration: dto.narration,
        createdBy: dto.createdBy,
        createdAt,
      },
    });
  }

  /** Sum IN − OUT for branch cash book (authoritative balance; do not trust stale balance_after alone). */
  private async sumCashBookBalance(
    client: PrismaService | Prisma.TransactionClient,
    tenantId: string,
    account: ManufactureCashAccount,
    retailBranchId: string | null,
    bankAccountId: string | null,
  ): Promise<number> {
    const rows = await client.manufactureCashBookEntry.findMany({
      where: {
        tenantId,
        account,
        retailBranchId,
        bankAccountId: account === ManufactureCashAccount.BANK ? bankAccountId : null,
      },
      select: { direction: true, amount: true },
    });
    let total = 0;
    for (const e of rows) {
      total +=
        e.direction === ManufactureCashBookDirection.IN ? Number(e.amount) : -Number(e.amount);
    }
    return round2(total);
  }

  /** Balance immediately before a new row at (entryDate, createdAt). */
  private async sumCashBookBalanceBefore(
    client: PrismaService | Prisma.TransactionClient,
    tenantId: string,
    account: ManufactureCashAccount,
    retailBranchId: string | null,
    bankAccountId: string | null,
    entryDate: Date,
    createdAt: Date,
  ): Promise<number> {
    const rows = await client.manufactureCashBookEntry.findMany({
      where: {
        tenantId,
        account,
        retailBranchId,
        bankAccountId: account === ManufactureCashAccount.BANK ? bankAccountId : null,
        OR: [{ entryDate: { lt: entryDate } }, { entryDate: entryDate, createdAt: { lt: createdAt } }],
      },
      select: { direction: true, amount: true },
    });
    let total = 0;
    for (const e of rows) {
      total +=
        e.direction === ManufactureCashBookDirection.IN ? Number(e.amount) : -Number(e.amount);
    }
    return round2(total);
  }

  private async accountBalance(
    tenantId: string,
    account: ManufactureCashAccount,
    retailBranchId: string | null = null,
  ) {
    return this.sumCashBookBalance(this.prisma, tenantId, account, retailBranchId, null);
  }

  private parseAccount(account: string): ManufactureCashAccount {
    const v = account.toUpperCase();
    if (v === 'BANK') return ManufactureCashAccount.BANK;
    if (v === 'UPI') return ManufactureCashAccount.UPI;
    return ManufactureCashAccount.CASH;
  }

  private async ensureDefaultCategories(tenantId: string) {
    const count = await this.prisma.manufactureExpenseCategoryDef.count({ where: { tenantId } });
    if (count > 0) return;
    await this.prisma.manufactureExpenseCategoryDef.createMany({
      data: DEFAULT_EXPENSE_CATEGORIES.map((slug, i) => ({
        tenantId,
        name: slug.replace(/_/g, ' '),
        slug,
        sortOrder: i + 1,
      })),
      skipDuplicates: true,
    });
  }

  private async ensureCategoryBySlug(tenantId: string, slug: string) {
    const normalized = slugify(slug);
    let def = await this.prisma.manufactureExpenseCategoryDef.findFirst({
      where: { tenantId, slug: normalized },
    });
    if (!def) {
      def = await this.prisma.manufactureExpenseCategoryDef.create({
        data: { tenantId, name: slug.trim(), slug: normalized, sortOrder: 99 },
      });
    }
    return def;
  }

  private formatExpense(
    e: Prisma.ManufactureExpenseGetPayload<{
      include: {
        categoryDef: true;
        employee: { select: { id: true; fullName: true; employeeCode: true } };
        retailBranch: { select: { id: true; code: true; name: true } };
      };
    }>,
    includeSensitive = true,
  ) {
    return {
      id: e.id,
      expenseNo: e.expenseNo,
      category: e.categoryDef?.slug ?? e.category,
      categoryLabel: e.categoryDef?.name ?? e.category.replace(/_/g, ' '),
      categoryId: e.categoryId,
      expenseDate: e.expenseDate.toISOString().slice(0, 10),
      amount: Number(e.amount),
      ...(includeSensitive
        ? { gstAmount: Number(e.gstAmount), tdsAmount: Number(e.tdsAmount) }
        : {}),
      vendorName: e.vendorName,
      description: e.description,
      referenceNo: e.referenceNo,
      paidVia: e.paidVia,
      employeeId: e.employeeId,
      employee: e.employee,
      retailBranchId: e.retailBranchId,
      retailBranch: e.retailBranch,
      legalEntityId: e.legalEntityId,
      receiptUrl: e.receiptUrl,
      receiptFileName: e.receiptFileName,
      approvalStatus: e.approvalStatus,
      approvalStage: e.approvalStage,
      approvalStageLabel: expenseStageLabel(e.approvalStage),
      managerApprovedAt: e.managerApprovedAt?.toISOString() ?? null,
      accountsApprovedAt: e.accountsApprovedAt?.toISOString() ?? null,
      approvedAt: e.approvedAt?.toISOString() ?? null,
      rejectionReason: e.rejectionReason,
      createdAt: e.createdAt.toISOString(),
    };
  }

  private formatIncome(
    i: Prisma.ManufactureOtherIncomeGetPayload<{
      include: {
        categoryDef: true;
        employee: { select: { id: true; fullName: true; employeeCode: true } };
      };
    }>,
  ) {
    return {
      id: i.id,
      incomeNo: i.incomeNo,
      category: i.categoryDef?.slug ?? i.category,
      categoryLabel: i.categoryDef?.name ?? i.category.replace(/_/g, ' '),
      categoryId: i.categoryId,
      incomeDate: i.incomeDate.toISOString().slice(0, 10),
      amount: Number(i.amount),
      gstAmount: Number(i.gstAmount),
      receivedVia: i.receivedVia,
      payerName: i.payerName,
      description: i.description,
      referenceNo: i.referenceNo,
      employeeId: i.employeeId,
      employee: i.employee,
      receiptUrl: i.receiptUrl,
      receiptFileName: i.receiptFileName,
      approvalStatus: i.approvalStatus,
      approvedAt: i.approvedAt?.toISOString() ?? null,
      rejectionReason: i.rejectionReason,
      createdAt: i.createdAt.toISOString(),
    };
  }

  /**
   * Legacy retail CASH bills often have amountPaid on the bill but no supply_bill_payments row,
   * or approved payments without cash_book SALE_RECEIPT. Preview before apply; apply is idempotent.
   */
  async previewLegacyCashLedgerSync(
    tenantId: string,
    opts: { retailBranchId?: string; from?: string; to?: string },
  ) {
    const plan = await this.buildLegacyCashLedgerPlan(tenantId, opts);
    return {
      ...plan.summary,
      items: plan.items,
      note:
        'Creates missing APPROVED CASH payment rows where needed, then posts SALE_RECEIPT to branch cash ledger (forcePost). Safe to re-run.',
    };
  }

  async applyLegacyCashLedgerSync(
    tenantId: string,
    userId: string,
    opts: { retailBranchId?: string; from?: string; to?: string; confirm?: boolean },
  ) {
    if (!opts.confirm) {
      throw new BadRequestException('Set confirm: true after reviewing preview');
    }
    const plan = await this.buildLegacyCashLedgerPlan(tenantId, opts);
    let paymentsCreated = 0;
    let ledgerPosted = 0;
    const errors: Array<{ billNo: string; message: string }> = [];

    for (const item of plan.items) {
      try {
        let paymentId = item.paymentId;
        if (item.action === 'CREATE_PAYMENT_AND_POST') {
          const bill = await this.prisma.manufactureSupplyBill.findFirst({
            where: { id: item.billId, tenantId },
          });
          if (!bill) continue;
          const existingPay = await this.prisma.manufactureSupplyBillPayment.findFirst({
            where: {
              tenantId,
              supplyBillId: bill.id,
              status: ManufacturePaymentApprovalStatus.APPROVED,
              paymentMode: { equals: 'CASH', mode: 'insensitive' },
            },
          });
          const payment =
            existingPay ??
            await this.prisma.manufactureSupplyBillPayment.create({
              data: {
                tenantId,
                supplyBillId: bill.id,
                receiptNo: `RCP-${bill.billNo}`,
                amount: item.amount,
                paymentMode: 'CASH',
                status: ManufacturePaymentApprovalStatus.APPROVED,
                notes: 'Legacy cash ledger sync — backfilled payment row',
                paidAt: bill.billDate,
                createdBy: userId,
                approvedBy: userId,
                approvedAt: new Date(),
              },
            });
          if (!existingPay) paymentsCreated += 1;
          paymentId = payment.id;
        }

        if (!paymentId) continue;

        const payment = await this.prisma.manufactureSupplyBillPayment.findFirst({
          where: { id: paymentId, tenantId },
          include: {
            supplyBill: {
              select: {
                billNo: true,
                customerName: true,
                legalEntityId: true,
                businessUnitId: true,
                retailBranchId: true,
                billDate: true,
                createdBy: true,
              },
            },
          },
        });
        if (!payment?.supplyBill) continue;

        const postedBefore = await this.prisma.manufactureCashBookEntry.findFirst({
          where: {
            tenantId,
            sourceType: ManufactureCashBookSource.SALE_RECEIPT,
            sourceId: payment.id,
          },
        });
        if (postedBefore) continue;

        await this.postSaleReceipt(
          tenantId,
          {
            id: payment.id,
            amount: payment.amount,
            paymentMode: payment.paymentMode,
            receiptNo: payment.receiptNo,
            paidAt: payment.paidAt ?? payment.supplyBill.billDate,
          },
          {
            billNo: payment.supplyBill.billNo,
            customerName: payment.supplyBill.customerName,
            legalEntityId: payment.supplyBill.legalEntityId,
            businessUnitId: payment.supplyBill.businessUnitId,
            retailBranchId: payment.supplyBill.retailBranchId,
            billDate: payment.supplyBill.billDate,
            createdBy: payment.supplyBill.createdBy,
          },
          userId,
          { forcePost: true },
        );
        ledgerPosted += 1;
      } catch (e) {
        errors.push({
          billNo: item.billNo,
          message: e instanceof Error ? e.message : 'Sync failed',
        });
      }
    }

    return {
      paymentsCreated,
      ledgerPosted,
      skipped: plan.summary.alreadySynced,
      errors,
    };
  }

  private async buildLegacyCashLedgerPlan(
    tenantId: string,
    opts: { retailBranchId?: string; from?: string; to?: string },
  ) {
    const dateFilter =
      opts.from || opts.to
        ? {
            billDate: {
              ...(opts.from ? { gte: parseIstCalendarDate(opts.from) } : {}),
              ...(opts.to ? { lte: parseIstCalendarDate(opts.to) } : {}),
            },
          }
        : {};

    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId,
        retailBranchId: opts.retailBranchId ? opts.retailBranchId : { not: null },
        status: { not: ManufactureSupplyBillStatus.CANCELLED },
        ...dateFilter,
      },
      include: {
        payments: {
          where: {
            status: ManufacturePaymentApprovalStatus.APPROVED,
            paymentMode: { equals: 'CASH', mode: 'insensitive' },
          },
        },
      },
      orderBy: { billDate: 'asc' },
      take: 500,
    });

    const items: Array<{
      billId: string;
      billNo: string;
      billDate: string;
      retailBranchId: string | null;
      amount: number;
      action: 'CREATE_PAYMENT_AND_POST' | 'POST_LEDGER_ONLY';
      paymentId?: string;
    }> = [];
    let alreadySynced = 0;

    for (const bill of bills) {
      if (!bill.retailBranchId) continue;
      const isCashBill =
        String(bill.paymentMode ?? 'CASH').toUpperCase() === 'CASH' ||
        bill.payments.some((p) => String(p.paymentMode ?? '').toUpperCase() === 'CASH');

      if (!isCashBill) continue;

      if (bill.payments.length) {
        for (const p of bill.payments) {
          const posted = await this.prisma.manufactureCashBookEntry.findFirst({
            where: {
              tenantId,
              sourceType: ManufactureCashBookSource.SALE_RECEIPT,
              sourceId: p.id,
            },
          });
          if (posted) {
            alreadySynced += 1;
            continue;
          }
          items.push({
            billId: bill.id,
            billNo: bill.billNo,
            billDate: bill.billDate.toISOString().slice(0, 10),
            retailBranchId: bill.retailBranchId,
            amount: Number(p.amount),
            action: 'POST_LEDGER_ONLY',
            paymentId: p.id,
          });
        }
        continue;
      }

      const amount = Number(bill.amountPaid ?? 0);
      if (amount <= 0) continue;
      if (String(bill.paymentMode ?? 'CASH').toUpperCase() !== 'CASH') continue;

      items.push({
        billId: bill.id,
        billNo: bill.billNo,
        billDate: bill.billDate.toISOString().slice(0, 10),
        retailBranchId: bill.retailBranchId,
        amount,
        action: 'CREATE_PAYMENT_AND_POST',
      });
    }

    const totalAmount = round2(items.reduce((s, i) => s + i.amount, 0));
    return {
      summary: {
        billCount: items.length,
        paymentsToCreate: items.filter((i) => i.action === 'CREATE_PAYMENT_AND_POST').length,
        ledgerEntriesToPost: items.length,
        totalAmount,
        alreadySynced,
      },
      items,
    };
  }

  private async formatCashEntries(
    tenantId: string,
    entries: Array<
      Prisma.ManufactureCashBookEntryGetPayload<{
        include: { bankAccount: { select: { id: true; label: true; bankName: true } } };
      }>
    >,
  ) {
    const branchIds = [
      ...new Set(entries.map((e) => e.retailBranchId).filter((id): id is string => Boolean(id))),
    ];
    const branches =
      branchIds.length > 0
        ? await this.prisma.manufactureRetailBranch.findMany({
            where: { id: { in: branchIds } },
            select: { id: true, code: true, name: true },
          })
        : [];
    const branchMap = new Map(branches.map((b) => [b.id, b]));
    const ctx = await this.buildCashEntryDisplayContext(tenantId, entries);
    return entries.map((e) =>
      this.formatCashEntry(e, branchMap.get(e.retailBranchId ?? '') ?? null, ctx.get(e.id)),
    );
  }

  private async buildCashEntryDisplayContext(
    tenantId: string,
    entries: Array<{
      id: string;
      sourceType: ManufactureCashBookSource;
      sourceId: string | null;
      counterSessionId: string | null;
      createdBy: string | null;
      direction: ManufactureCashBookDirection;
    }>,
  ) {
    type Row = {
      receiptKindLabel: string;
      billNo?: string | null;
      customerName?: string | null;
      collectedByName?: string | null;
      managerPostedByName?: string | null;
      billerShiftDate?: string | null;
    };
    const map = new Map<string, Row>();

    const paymentIds = entries
      .filter((e) => e.sourceType === ManufactureCashBookSource.SALE_RECEIPT && e.sourceId)
      .map((e) => e.sourceId as string);
    const sessionIds = [
      ...new Set(entries.map((e) => e.counterSessionId).filter((id): id is string => Boolean(id))),
    ];
    const userIds = new Set<string>();
    for (const e of entries) {
      if (e.createdBy) userIds.add(e.createdBy);
    }

    const [payments, sessions] = await Promise.all([
      paymentIds.length
        ? this.prisma.manufactureSupplyBillPayment.findMany({
            where: { tenantId, id: { in: paymentIds } },
            include: {
              supplyBill: {
                select: { billNo: true, customerName: true, createdBy: true },
              },
            },
          })
        : Promise.resolve([]),
      sessionIds.length
        ? this.prisma.manufactureRetailBranchCounterSession.findMany({
            where: { tenantId, id: { in: sessionIds } },
            select: { id: true, operatorUserId: true, businessDate: true },
          })
        : Promise.resolve([]),
    ]);

    for (const p of payments) {
      if (p.supplyBill?.createdBy) userIds.add(p.supplyBill.createdBy);
    }
    for (const s of sessions) userIds.add(s.operatorUserId);

    const users = userIds.size
      ? await this.prisma.user.findMany({
          where: { tenantId, id: { in: [...userIds] } },
          select: { id: true, firstName: true, lastName: true },
        })
      : [];
    const userName = (id: string | null | undefined) => {
      if (!id) return null;
      const u = users.find((x) => x.id === id);
      if (!u) return null;
      return `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || null;
    };

    const paymentMap = new Map(payments.map((p) => [p.id, p]));
    const sessionMap = new Map(
      sessions.map((s) => [
        s.id,
        { operatorName: userName(s.operatorUserId) ?? 'Biller', businessDate: businessDateFromDb(s.businessDate) },
      ]),
    );

    for (const e of entries) {
      let row: Row = { receiptKindLabel: 'Cash movement' };
      if (e.sourceType === ManufactureCashBookSource.SALE_RECEIPT && e.sourceId) {
        const p = paymentMap.get(e.sourceId);
        const bill = p?.supplyBill;
        const biller = userName(bill?.createdBy ?? null);
        const session = e.counterSessionId ? sessionMap.get(e.counterSessionId) : null;
        row = {
          receiptKindLabel: 'Cash sale receipt',
          billNo: bill?.billNo ?? null,
          customerName: bill?.customerName ?? null,
          collectedByName: biller ?? session?.operatorName ?? null,
          managerPostedByName: userName(e.createdBy),
          billerShiftDate: session?.businessDate ?? null,
        };
      } else if (e.sourceType === ManufactureCashBookSource.TRANSFER) {
        row = {
          receiptKindLabel:
            e.direction === ManufactureCashBookDirection.OUT ? 'Cash deposit to bank' : 'Cash from bank',
          managerPostedByName: userName(e.createdBy),
        };
      } else if (e.sourceType === ManufactureCashBookSource.EXPENSE) {
        row = {
          receiptKindLabel: 'Branch cash expense',
          managerPostedByName: userName(e.createdBy),
        };
      } else if (e.sourceType === ManufactureCashBookSource.INCOME) {
        row = {
          receiptKindLabel: 'Cash income',
          managerPostedByName: userName(e.createdBy),
        };
      } else if (e.sourceType === ManufactureCashBookSource.ADJUSTMENT) {
        row = {
          receiptKindLabel: 'Cash adjustment',
          managerPostedByName: userName(e.createdBy),
        };
      } else if (e.sourceType === ManufactureCashBookSource.OPENING_BALANCE) {
        row = { receiptKindLabel: 'Opening balance', managerPostedByName: userName(e.createdBy) };
      }

      map.set(e.id, row);
    }
    return map;
  }

  private formatCashEntry(
    e: Prisma.ManufactureCashBookEntryGetPayload<{
      include: { bankAccount: { select: { id: true; label: true; bankName: true } } };
    }>,
    branch: { id: string; code: string; name: string } | null,
    display?: {
      receiptKindLabel: string;
      billNo?: string | null;
      customerName?: string | null;
      collectedByName?: string | null;
      managerPostedByName?: string | null;
      billerShiftDate?: string | null;
    },
  ) {
    const bank = e.bankAccount;
    const bankLabel = bank ? `${bank.label} (${bank.bankName})` : null;
    const ledgerTag = inferCashLedgerTag(e);
    const ledgerTagLabel = CASH_LEDGER_TAG_LABELS[ledgerTag] ?? ledgerTag.replace(/_/g, ' ');
    return {
      id: e.id,
      entryDate: cashBookEntryCalendarDay(e.entryDate),
      createdAt: e.createdAt.toISOString(),
      ledgerTag,
      ledgerTagLabel,
      counterSessionId: e.counterSessionId ?? null,
      account: e.account,
      accountLabel:
        e.account === 'BANK' && bankLabel
          ? bankLabel
          : e.account === 'CASH' && branch
            ? `Cash · ${branch.name}`
            : e.account,
      direction: e.direction,
      amount: Number(e.amount),
      balanceAfter: Number(e.balanceAfter),
      sourceType: e.sourceType,
      sourceId: e.sourceId,
      refNo: e.refNo,
      narration: e.narration,
      bankAccountId: e.bankAccountId ?? null,
      bankLabel,
      retailBranchId: e.retailBranchId ?? null,
      retailBranchCode: branch?.code ?? null,
      retailBranchName: branch?.name ?? null,
      legalEntityId: e.legalEntityId ?? null,
      receiptKindLabel: display?.receiptKindLabel ?? ledgerTagLabel,
      billNo: display?.billNo ?? null,
      customerName: display?.customerName ?? null,
      collectedByName: display?.collectedByName ?? null,
      managerPostedByName: display?.managerPostedByName ?? null,
      billerShiftDate: display?.billerShiftDate ?? null,
    };
  }
}
