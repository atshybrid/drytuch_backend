import { Injectable } from '@nestjs/common';
import { CafeStockMovementType } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';

function periodRange(from?: string, to?: string) {
  const now = new Date();
  const f = from ?? new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  const t = to ?? now.toISOString().slice(0, 10);
  const start = new Date(`${f}T00:00:00+05:30`);
  const end = new Date(`${t}T23:59:59+05:30`);
  return { from: f, to: t, start, end };
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

@Injectable()
export class CafeAccountingService {
  constructor(private readonly prisma: PrismaService) {}

  async gstSummary(tenantId: string, from?: string, to?: string) {
    const { from: f, to: t, start, end } = periodRange(from, to);
    const settings = await this.prisma.cafeSettings.findUnique({ where: { tenantId } });

    const bills = await this.prisma.cafeBill.findMany({
      where: { tenantId, createdAt: { gte: start, lte: end } },
      include: {
        order: {
          include: {
            lines: true,
            customer: { select: { name: true } },
          },
        },
        payments: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const summary = bills.reduce(
      (acc, b) => {
        acc.billCount += 1;
        acc.subtotal += Number(b.subtotal);
        acc.tax += Number(b.taxAmount);
        acc.total += Number(b.total);
        return acc;
      },
      { billCount: 0, subtotal: 0, tax: 0, total: 0 },
    );

    const cgst = summary.tax / 2;
    const sgst = summary.tax / 2;

    const payBreakdown: Record<string, number> = {};
    for (const b of bills) {
      const method = String(b.payMethod);
      payBreakdown[method] = (payBreakdown[method] ?? 0) + Number(b.total);
    }

    const itemMap = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const b of bills) {
      for (const line of b.order.lines) {
        const hit = itemMap.get(line.itemName) ?? {
          name: line.itemName,
          qty: 0,
          revenue: 0,
        };
        hit.qty += Number(line.quantity);
        hit.revenue += Number(line.lineTotal);
        itemMap.set(line.itemName, hit);
      }
    }
    const topItems = [...itemMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 10);

    return {
      period: { from: f, to: t },
      cafe: { name: settings?.cafeName, gstin: settings?.gstin },
      summary: { ...summary, cgst, sgst, igst: 0 },
      paymentBreakdown: payBreakdown,
      topItems,
      bills: bills.map((b) => ({
        billNo: b.billNo,
        date: b.createdAt,
        tokenNo: b.order.tokenNo,
        customer: b.order.customerName ?? b.order.customer?.name,
        subtotal: Number(b.subtotal),
        tax: Number(b.taxAmount),
        total: Number(b.total),
        payMethod: b.payMethod,
      })),
    };
  }

  async insights(tenantId: string, days = 30) {
    const since = new Date();
    since.setDate(since.getDate() - days);

    const bills = await this.prisma.cafeBill.findMany({
      where: { tenantId, createdAt: { gte: since } },
      include: { order: { include: { lines: true } } },
    });

    const dailyMap = new Map<string, number>();
    for (const b of bills) {
      const d = b.createdAt.toISOString().slice(0, 10);
      dailyMap.set(d, (dailyMap.get(d) ?? 0) + Number(b.total));
    }

    const passRedemptions = await this.prisma.cafePassRedemption.count({
      where: { tenantId, redeemDate: { gte: since } },
    });

    return {
      days,
      totalRevenue: bills.reduce((s, b) => s + Number(b.total), 0),
      billCount: bills.length,
      passRedemptions,
      dailySales: [...dailyMap.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, total]) => ({ date, total })),
    };
  }

  async listBills(tenantId: string, from?: string, to?: string) {
    const { start, end } = periodRange(from, to);
    const bills = await this.prisma.cafeBill.findMany({
      where: { tenantId, createdAt: { gte: start, lte: end } },
      include: {
        order: {
          select: {
            tokenNo: true,
            orderType: true,
            customerName: true,
            lines: { select: { itemName: true, quantity: true, lineTotal: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return { bills };
  }

  async analytics(tenantId: string, from?: string, to?: string) {
    const { from: f, to: t, start, end } = periodRange(from, to);

    const bills = await this.prisma.cafeBill.findMany({
      where: { tenantId, createdAt: { gte: start, lte: end } },
      include: {
        order: {
          select: {
            orderType: true,
            lines: {
              select: {
                itemName: true,
                quantity: true,
                lineTotal: true,
                menuItem: { select: { category: { select: { name: true } } } },
              },
            },
          },
        },
      },
    });

    const totalRevenue = bills.reduce((s, b) => s + Number(b.total), 0);
    const billCount = bills.length;
    const avgTicket = billCount ? round2(totalRevenue / billCount) : 0;

    const orderTypeBreakdown: Record<string, { count: number; revenue: number }> = {};
    const payBreakdown: Record<string, number> = {};
    const hourlyMap = new Map<number, { bills: number; revenue: number }>();
    const categoryMap = new Map<string, number>();

    for (const b of bills) {
      const ot = String(b.order.orderType);
      const hit = orderTypeBreakdown[ot] ?? { count: 0, revenue: 0 };
      hit.count += 1;
      hit.revenue = round2(hit.revenue + Number(b.total));
      orderTypeBreakdown[ot] = hit;

      const pm = String(b.payMethod);
      payBreakdown[pm] = round2((payBreakdown[pm] ?? 0) + Number(b.total));

      const hour = new Date(b.createdAt).getHours();
      const h = hourlyMap.get(hour) ?? { bills: 0, revenue: 0 };
      h.bills += 1;
      h.revenue = round2(h.revenue + Number(b.total));
      hourlyMap.set(hour, h);

      for (const line of b.order.lines) {
        const cat = line.menuItem?.category?.name ?? 'Other';
        categoryMap.set(cat, round2((categoryMap.get(cat) ?? 0) + Number(line.lineTotal)));
      }
    }

    const hourlySales = [...hourlyMap.entries()]
      .sort(([a], [b]) => a - b)
      .map(([hour, v]) => ({ hour, ...v }));

    const peakHour = hourlySales.reduce(
      (best, h) => (h.revenue > best.revenue ? h : best),
      hourlySales[0] ?? { hour: 0, bills: 0, revenue: 0 },
    );

    const passRedemptions = await this.prisma.cafePassRedemption.count({
      where: { tenantId, redeemDate: { gte: start, lte: end } },
    });

    const openOrders = await this.prisma.cafeOrder.count({
      where: {
        tenantId,
        status: { notIn: ['BILLED', 'CANCELLED'] },
        createdAt: { gte: start, lte: end },
      },
    });

    return {
      period: { from: f, to: t },
      summary: {
        totalRevenue: round2(totalRevenue),
        billCount,
        avgTicket,
        passRedemptions,
        openOrders,
        peakHour: peakHour.hour,
        peakHourRevenue: peakHour.revenue,
      },
      orderTypeBreakdown,
      paymentBreakdown: payBreakdown,
      categorySales: [...categoryMap.entries()]
        .map(([category, revenue]) => ({ category, revenue }))
        .sort((a, b) => b.revenue - a.revenue),
      hourlySales,
    };
  }

  /** Plates sold vs raw stock used — morning kitchen / owner desk (single day). */
  async kitchenDay(tenantId: string, date?: string) {
    const f = date ?? new Date().toISOString().slice(0, 10);
    const { start, end } = periodRange(f, f);

    const bills = await this.prisma.cafeBill.findMany({
      where: { tenantId, createdAt: { gte: start, lte: end } },
      include: { order: { include: { lines: true } } },
    });

    const itemMap = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const b of bills) {
      for (const line of b.order.lines) {
        const hit = itemMap.get(line.itemName) ?? {
          name: line.itemName,
          qty: 0,
          revenue: 0,
        };
        hit.qty += Number(line.quantity);
        hit.revenue = round2(hit.revenue + Number(line.lineTotal));
        itemMap.set(line.itemName, hit);
      }
    }
    const platesSold = [...itemMap.values()].sort((a, b) => b.qty - a.qty);

    const materials = await this.prisma.cafeRawMaterial.findMany({
      where: { tenantId, isActive: true },
      orderBy: { name: 'asc' },
    });

    const movements = await this.prisma.cafeStockMovement.findMany({
      where: { tenantId, movementDate: { gte: start, lte: end } },
      include: { material: { select: { name: true, unit: true } } },
    });

    const consumptionByMaterial = new Map<
      string,
      { name: string; unit: string; qty: number; cost: number }
    >();
    let purchaseCost = 0;
    let consumptionCost = 0;

    for (const m of movements) {
      const qty = Number(m.quantity);
      const unitCost = m.unitCost != null ? Number(m.unitCost) : 0;
      if (m.movementType === CafeStockMovementType.PURCHASE) {
        purchaseCost = round2(purchaseCost + unitCost * qty);
      }
      if (m.movementType === CafeStockMovementType.CONSUMPTION) {
        consumptionCost = round2(consumptionCost + unitCost * qty);
        const key = m.materialId;
        const hit = consumptionByMaterial.get(key) ?? {
          name: m.material.name,
          unit: m.material.unit,
          qty: 0,
          cost: 0,
        };
        hit.qty = round2(hit.qty + qty);
        hit.cost = round2(hit.cost + unitCost * qty);
        consumptionByMaterial.set(key, hit);
      }
    }

    const revenue = round2(bills.reduce((s, b) => s + Number(b.total), 0));
    const cogs = round2(purchaseCost + consumptionCost);
    const grossProfit = round2(revenue - cogs);

    return {
      date: f,
      sales: {
        billCount: bills.length,
        revenue,
        platesSold,
      },
      stock: {
        materials: materials.map((m) => ({
          id: m.id,
          name: m.name,
          unit: m.unit,
          currentStock: Number(m.currentStock),
          reorderLevel: Number(m.reorderLevel),
          low: Number(m.currentStock) <= Number(m.reorderLevel),
        })),
        rawUsedToday: [...consumptionByMaterial.values()].sort((a, b) => b.qty - a.qty),
        purchaseCostToday: purchaseCost,
        consumptionCostToday: consumptionCost,
      },
      profit: {
        grossProfit,
        cogs,
        hint:
          'Record PURCHASE when stock comes in and CONSUMPTION when kitchen uses raw material (with unit cost for accurate profit).',
      },
    };
  }

  async profitLoss(tenantId: string, from?: string, to?: string, laborCost?: number) {
    const { from: f, to: t, start, end } = periodRange(from, to);

    const bills = await this.prisma.cafeBill.findMany({
      where: { tenantId, createdAt: { gte: start, lte: end } },
    });

    const revenue = round2(bills.reduce((s, b) => s + Number(b.total), 0));
    const taxableRevenue = round2(bills.reduce((s, b) => s + Number(b.subtotal), 0));
    const taxCollected = round2(bills.reduce((s, b) => s + Number(b.taxAmount), 0));

    const purchases = await this.prisma.cafeStockMovement.findMany({
      where: {
        tenantId,
        movementType: CafeStockMovementType.PURCHASE,
        movementDate: { gte: start, lte: end },
      },
    });

    const purchaseCost = round2(
      purchases.reduce((s, m) => {
        const cost = m.unitCost != null ? Number(m.unitCost) * Number(m.quantity) : 0;
        return s + cost;
      }, 0),
    );

    const consumptionMovements = await this.prisma.cafeStockMovement.findMany({
      where: {
        tenantId,
        movementType: CafeStockMovementType.CONSUMPTION,
        movementDate: { gte: start, lte: end },
      },
      include: { material: true },
    });

    const consumptionCost = round2(
      consumptionMovements.reduce((s, m) => {
        const unit = m.unitCost != null ? Number(m.unitCost) : 0;
        return s + unit * Number(m.quantity);
      }, 0),
    );

    const cogs = round2(purchaseCost + consumptionCost);
    const grossProfit = round2(revenue - cogs);
    const labor = laborCost ?? 0;
    const operatingExpenses = round2(labor);
    const netProfit = round2(grossProfit - operatingExpenses);
    const marginPct = revenue > 0 ? round2((netProfit / revenue) * 100) : 0;

    return {
      period: { from: f, to: t },
      income: {
        grossSales: revenue,
        taxableSales: taxableRevenue,
        taxCollected,
        billCount: bills.length,
      },
      expenses: {
        purchaseCost,
        consumptionCost,
        cogs,
        laborCost: labor,
        totalExpenses: round2(cogs + labor),
      },
      profit: {
        grossProfit,
        netProfit,
        marginPct,
      },
      notes: [
        'COGS = purchase stock-in + consumption (with unit cost when recorded).',
        'Labor = paid payroll runs in period, or payroll preview if none paid yet.',
      ],
    };
  }
}
