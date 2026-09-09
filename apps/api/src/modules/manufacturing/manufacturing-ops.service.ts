import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { ManufactureExpenseCategory, ManufactureSupplyBillStatus, Prisma } from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import { rowsToCsv } from './manufacturing-sales-print.util';
import { ManufacturingFinanceService, DueReceivablesReportOpts } from './manufacturing-finance.service';
import { DueReceivablesQueryDto } from './dto/manufacturing.dto';

@Injectable()
export class ManufacturingHrmService {
  constructor(private readonly prisma: PrismaService) {}

  async listEmployees(tenantId: string, activeOnly = true) {
    const employees = await this.prisma.manufactureEmployee.findMany({
      where: { tenantId, ...(activeOnly ? { isActive: true } : {}) },
      orderBy: { fullName: 'asc' },
    });
    return { employees };
  }

  async createEmployee(
    tenantId: string,
    dto: {
      fullName: string;
      mobile?: string;
      designation?: string;
      department?: string;
      roleCode?: string;
      dailyWage?: number;
      joinedAt?: string;
    },
  ) {
    const count = await this.prisma.manufactureEmployee.count({ where: { tenantId } });
    const employeeCode = `EMP-${String(count + 1).padStart(4, '0')}`;
    const employee = await this.prisma.manufactureEmployee.create({
      data: {
        tenantId,
        employeeCode,
        fullName: dto.fullName.trim(),
        mobile: dto.mobile?.trim(),
        designation: dto.designation?.trim(),
        department: dto.department?.trim(),
        roleCode: dto.roleCode?.trim(),
        dailyWage: dto.dailyWage,
        joinedAt: dto.joinedAt ? new Date(dto.joinedAt) : undefined,
      },
    });
    return { employee };
  }

  async updateEmployee(
    tenantId: string,
    id: string,
    dto: Partial<{
      fullName: string;
      mobile: string;
      designation: string;
      department: string;
      roleCode: string;
      dailyWage: number;
      isActive: boolean;
    }>,
  ) {
    const existing = await this.prisma.manufactureEmployee.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Employee not found');
    const employee = await this.prisma.manufactureEmployee.update({
      where: { id },
      data: {
        fullName: dto.fullName?.trim(),
        mobile: dto.mobile?.trim(),
        designation: dto.designation?.trim(),
        department: dto.department?.trim(),
        roleCode: dto.roleCode?.trim(),
        dailyWage: dto.dailyWage,
        isActive: dto.isActive,
      },
    });
    return { employee };
  }
}

@Injectable()
export class ManufacturingExpenseService {
  constructor(private readonly prisma: PrismaService) {}

  async listExpenses(tenantId: string, from?: string, to?: string, category?: string) {
    const where: Prisma.ManufactureExpenseWhereInput = { tenantId };
    if (category) where.category = category as ManufactureExpenseCategory;
    if (from || to) {
      where.expenseDate = {};
      if (from) where.expenseDate.gte = new Date(from);
      if (to) where.expenseDate.lte = new Date(to);
    }
    const expenses = await this.prisma.manufactureExpense.findMany({
      where,
      orderBy: { expenseDate: 'desc' },
      take: 300,
    });
    const summary = expenses.reduce(
      (acc, e) => {
        const cat = e.category;
        acc[cat] = (acc[cat] ?? 0) + Number(e.amount);
        acc.total = (acc.total ?? 0) + Number(e.amount);
        return acc;
      },
      {} as Record<string, number>,
    );
    return { expenses, summary };
  }

  async createExpense(
    tenantId: string,
    dto: {
      category: ManufactureExpenseCategory;
      expenseDate?: string;
      amount: number;
      vendorName?: string;
      description?: string;
      referenceNo?: string;
      paidVia?: string;
    },
    userId?: string,
  ) {
    const count = await this.prisma.manufactureExpense.count({ where: { tenantId } });
    const y = new Date().getFullYear();
    const expenseNo = `EXP-${y}-${String(count + 1).padStart(4, '0')}`;
    const expense = await this.prisma.manufactureExpense.create({
      data: {
        tenantId,
        expenseNo,
        category: dto.category,
        expenseDate: dto.expenseDate ? new Date(dto.expenseDate) : new Date(),
        amount: dto.amount,
        vendorName: dto.vendorName?.trim(),
        description: dto.description?.trim(),
        referenceNo: dto.referenceNo?.trim(),
        paidVia: dto.paidVia?.trim(),
        createdBy: userId,
      },
    });
    return { expense };
  }
}

@Injectable()
export class ManufacturingReportsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly finance?: ManufacturingFinanceService,
  ) {}

  async exportSalesCsv(tenantId: string, from?: string, to?: string) {
    const where: Prisma.ManufactureSupplyBillWhereInput = { tenantId };
    if (from || to) {
      where.billDate = {};
      if (from) where.billDate.gte = new Date(from);
      if (to) where.billDate.lte = new Date(to);
    }
    const bills = await this.prisma.manufactureSupplyBill.findMany({ where, orderBy: { billDate: 'asc' } });
    const headers = ['Bill No', 'Date', 'Customer', 'Channel', 'Mode', 'Status', 'Total', 'Paid', 'Balance', 'Due Date', 'GST Invoice'];
    const rows = bills.map((b) => [
      b.billNo,
      b.billDate.toISOString().slice(0, 10),
      b.customerName ?? '',
      b.saleChannel,
      b.paymentMode,
      b.status,
      String(b.grandTotal),
      String(b.amountPaid),
      String(b.balanceDue),
      b.dueDate?.toISOString().slice(0, 10) ?? '',
      b.gstInvoiceNo ?? '',
    ]);
    return { csv: rowsToCsv(headers, rows), filename: `sales-${from ?? 'all'}.csv` };
  }

  async exportExpensesCsv(tenantId: string, from?: string, to?: string) {
    const where: Prisma.ManufactureExpenseWhereInput = { tenantId };
    if (from || to) {
      where.expenseDate = {};
      if (from) where.expenseDate.gte = new Date(from);
      if (to) where.expenseDate.lte = new Date(to);
    }
    const expenses = await this.prisma.manufactureExpense.findMany({ where, orderBy: { expenseDate: 'asc' } });
    const headers = ['Expense No', 'Date', 'Category', 'Amount', 'Vendor', 'Description', 'Reference', 'Paid Via'];
    const rows = expenses.map((e) => [
      e.expenseNo,
      e.expenseDate.toISOString().slice(0, 10),
      e.category,
      String(e.amount),
      e.vendorName ?? '',
      e.description ?? '',
      e.referenceNo ?? '',
      e.paidVia ?? '',
    ]);
    return { csv: rowsToCsv(headers, rows), filename: `expenses-${from ?? 'all'}.csv` };
  }

  async businessSummary(tenantId: string, from?: string, to?: string) {
    const billWhere: Prisma.ManufactureSupplyBillWhereInput = { tenantId };
    const expWhere: Prisma.ManufactureExpenseWhereInput = { tenantId };
    if (from || to) {
      billWhere.billDate = {};
      expWhere.expenseDate = {};
      if (from) {
        billWhere.billDate.gte = new Date(from);
        expWhere.expenseDate.gte = new Date(from);
      }
      if (to) {
        billWhere.billDate.lte = new Date(to);
        expWhere.expenseDate.lte = new Date(to);
      }
    }
    const [bills, expenses, employees, gatePasses] = await Promise.all([
      this.prisma.manufactureSupplyBill.findMany({ where: billWhere }),
      this.prisma.manufactureExpense.findMany({ where: expWhere }),
      this.prisma.manufactureEmployee.count({ where: { tenantId, isActive: true } }),
      this.prisma.manufactureGatePass.count({ where: { tenantId } }),
    ]);
    const salesTotal = bills.reduce((s, b) => s + Number(b.grandTotal), 0);
    const collected = bills.reduce((s, b) => s + Number(b.amountPaid), 0);
    const outstanding = bills.reduce((s, b) => s + Number(b.balanceDue), 0);
    const expenseTotal = expenses.reduce((s, e) => s + Number(e.amount), 0);
    return {
      period: { from, to },
      sales: { bills: bills.length, total: salesTotal, collected, outstanding },
      expenses: { count: expenses.length, total: expenseTotal },
      employees,
      gatePasses,
      netBeforeCogs: salesTotal - expenseTotal,
    };
  }

  async dueReceivablesReport(tenantId: string, opts: DueReceivablesQueryDto) {
    if (this.finance) {
      return this.finance.dueReceivablesReport(tenantId, opts as DueReceivablesReportOpts);
    }
    return this.dueReceivablesReportInline(tenantId, opts);
  }

  async exportDueReceivablesCsv(tenantId: string, opts: DueReceivablesQueryDto) {
    if (this.finance) {
      return this.finance.exportDueReceivablesCsv(tenantId, opts as DueReceivablesReportOpts);
    }
    const { rows } = await this.dueReceivablesReportInline(tenantId, opts);
    const headers = ['Bill No', 'Due Date', 'Customer', 'Balance Due', 'Days Left', 'Status'];
    const data = rows.map((r) => [
      r.billNo,
      r.dueDate ?? '',
      r.customerName,
      String(r.balanceDue),
      r.daysLeft != null ? String(r.daysLeft) : '',
      r.paymentStatus,
    ]);
    return { csv: rowsToCsv(headers, data), filename: `receivables-${opts.dueFrom ?? 'all'}.csv` };
  }

  private async dueReceivablesReportInline(tenantId: string, opts: DueReceivablesQueryDto) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const where: Prisma.ManufactureSupplyBillWhereInput = {
      tenantId,
      balanceDue: { gt: 0 },
      status: {
        in: [ManufactureSupplyBillStatus.OPEN, ManufactureSupplyBillStatus.PARTIALLY_PAID],
      },
    };
    if (opts.partnerId) where.partnerId = opts.partnerId;
    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where,
      include: { payments: true },
      orderBy: { dueDate: 'asc' },
      take: 300,
    });
    const rows = bills.map((b) => {
      const dueDate = b.dueDate ? new Date(b.dueDate) : null;
      if (dueDate) dueDate.setHours(0, 0, 0, 0);
      const daysLeft = dueDate ? Math.round((dueDate.getTime() - today.getTime()) / 86400000) : null;
      return {
        billId: b.id,
        billNo: b.billNo,
        billDate: b.billDate.toISOString().slice(0, 10),
        dueDate: dueDate?.toISOString().slice(0, 10) ?? null,
        customerName: b.customerName ?? '',
        balanceDue: Number(b.balanceDue),
        daysLeft,
        paymentStatus: Number(b.amountPaid) > 0 ? 'PARTIAL' : 'UNPAID',
      };
    });
    return { rows, summary: { count: rows.length, totalDue: rows.reduce((s, r) => s + r.balanceDue, 0) } };
  }
}
