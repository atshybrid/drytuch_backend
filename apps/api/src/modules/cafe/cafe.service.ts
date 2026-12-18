import { Injectable, NotFoundException } from '@nestjs/common';
import {
  CafeCashSessionStatus,
  CafeDeliveryStatus,
  CafeOrderStatus,
  CafeOrderType,
  CafeVenueScale,
  CafeVenueType,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  AssignCafePassDto,
  CafeCustomerDto,
  CafeDeliveryLocationDto,
  CafeMenuCategoryDto,
  CafeMenuItemDto,
  CafeTableDto,
  CreateCafePassPlanDto,
  UpdateCafeMenuCategoryDto,
  UpdateCafeMenuItemDto,
  UpdateCafePassDto,
  UpdateCafeSettingsDto,
} from './dto/cafe.dto';
import { CafeTvGateway } from './cafe-tv.gateway';
import { CafeImageService } from './cafe-image.service';
import { CafeUploadService } from './cafe-upload.service';
import { CafePrintService } from './cafe-print.service';
import { CafeCashService } from './cafe-cash.service';
import { isCafeManagerUser, isCafeOwnerUser } from './cafe-user.util';
import { cafeTodayLiveOrderWhere, istDayBounds, todayIstDate } from './cafe-ist.util';
import { ensureDefaultCafeMenuCategories } from './cafe-default-menu';
import { buildVenueProfilePatch } from './cafe-venue-profile';
import type { AuthenticatedUser } from '@gumasta/types';
import { summarizeEntitlements, normalizePassRules, DEFAULT_PASS_GROUP_LABELS, passGroupLabel } from './cafe-pass-rules.util';
import {
  CAFE_INDUSTRY_DEFAULT_DOMAIN,
  cafeCanonicalPublicOrigin,
  normalizeRequestHost,
  shouldRedirectHostToCanonical,
  slugFromGumastaSubdomain,
} from './cafe-host.util';

function slugify(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

function parseIstDate(dateStr: string) {
  return new Date(`${dateStr}T00:00:00+05:30`);
}

function formatPassDate(d: Date) {
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function mapPassRow(pass: {
  id: string;
  validFrom: Date;
  validTo: Date;
  isActive: boolean;
  dailyOtp?: string | null;
  otpExpiresAt?: Date | null;
  customer: { name: string; mobile: string; companyName?: string | null };
  plan: { name: string; rulesJson?: unknown; priceMonthly?: { toString(): string } };
}) {
  const today = formatPassDate(new Date());
  const from = formatPassDate(pass.validFrom);
  const to = formatPassDate(pass.validTo);
  const todayMs = new Date(`${today}T00:00:00+05:30`).getTime();
  const toMs = new Date(`${to}T00:00:00+05:30`).getTime();
  const fromMs = new Date(`${from}T00:00:00+05:30`).getTime();
  const daysLeft = Math.ceil((toMs - todayMs) / 86400000);
  let status: 'ACTIVE' | 'EXPIRED' | 'UPCOMING' | 'INACTIVE' = 'ACTIVE';
  if (!pass.isActive) status = 'INACTIVE';
  else if (toMs < todayMs) status = 'EXPIRED';
  else if (fromMs > todayMs) status = 'UPCOMING';

  return {
    id: pass.id,
    validFrom: from,
    validTo: to,
    isActive: pass.isActive,
    status,
    daysLeft,
    customer: pass.customer,
    plan: pass.plan,
    rulesSummary: summarizeEntitlements(pass.plan.rulesJson ?? {}),
    priceMonthly: pass.plan.priceMonthly != null ? Number(pass.plan.priceMonthly) : null,
  };
}

@Injectable()
export class CafeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tvGateway: CafeTvGateway,
    private readonly images: CafeImageService,
    private readonly uploads: CafeUploadService,
    private readonly printService: CafePrintService,
    private readonly cash: CafeCashService,
  ) {}

  async dashboard(tenantId: string, user: AuthenticatedUser) {
    const operatorUserId = user.id;
    const { start, end } = istDayBounds(todayIstDate());
    const storeWideSales = isCafeOwnerUser(user) || isCafeManagerUser(user);
    const billScope = storeWideSales
      ? { tenantId, createdAt: { gte: start, lte: end } }
      : {
          tenantId,
          createdAt: { gte: start, lte: end },
          billedByUserId: operatorUserId,
        };
    const [settings, openOrders, tableOrders, todayBills, todayItemsAgg, activeKots, lowStockRows, counterSnap] =
      await Promise.all([
      this.prisma.cafeSettings.findUnique({ where: { tenantId } }),
      this.prisma.cafeOrder.count({
        where: cafeTodayLiveOrderWhere(tenantId),
      }),
      this.prisma.cafeOrder.count({
        where: {
          ...cafeTodayLiveOrderWhere(tenantId),
          orderType: CafeOrderType.TABLE,
        },
      }),
      this.prisma.cafeBill.aggregate({
        where: billScope,
        _sum: { total: true },
        _count: true,
      }),
      this.prisma.cafeOrderLine
        .aggregate({
          where: {
            order: {
              tenantId,
              bill: storeWideSales
                ? { createdAt: { gte: start, lte: end } }
                : {
                    createdAt: { gte: start, lte: end },
                    billedByUserId: operatorUserId,
                  },
            },
          },
          _sum: { quantity: true },
        })
        .catch(() => ({ _sum: { quantity: null } })),
      this.prisma.cafeKot.count({
        where: {
          tenantId,
          status: { in: ['PENDING', 'PRINTED', 'PREPARING'] },
          createdAt: { gte: start, lte: end },
          order: {
            servedAt: null,
            status: { not: 'CANCELLED' },
            createdAt: { gte: start, lte: end },
          },
        },
      }),
      this.prisma.cafeRawMaterial.findMany({
        where: { tenantId, isActive: true },
        select: { currentStock: true, reorderLevel: true },
      }),
      this.cash.getBillingSnapshot(tenantId, operatorUserId),
    ]);
    const lowStock = lowStockRows.filter(
      (m) => Number(m.currentStock) <= Number(m.reorderLevel),
    ).length;

    const base = {
      settings,
      stats: {
        openOrders,
        tableOrders,
        todaySales: Number(todayBills._sum.total ?? 0),
        todayBills: todayBills._count,
        todayItems: Number(todayItemsAgg._sum.quantity ?? 0),
        activeKots,
        lowStock,
        counterOpen: isCafeOwnerUser(user)
          ? false
          : counterSnap.billingOpen,
        counterStatus: isCafeOwnerUser(user)
          ? CafeCashSessionStatus.NOT_OPENED
          : counterSnap.billingStatus,
      },
      counter: isCafeOwnerUser(user)
        ? null
        : {
            billingOpen: counterSnap.billingOpen,
            billingStatus: counterSnap.billingStatus,
            session: counterSnap.session,
          },
    };

    const perms = user.permissions ?? [];
    const canOpsApprovals =
      !isCafeOwnerUser(user) &&
      (isCafeManagerUser(user) || perms.includes('cafe.cash.approve'));
    if (canOpsApprovals) {
      const pending = await this.cash.pendingCountsForViewer(tenantId, user);
      return {
        ...base,
        opsDesk: {
          pendingApprovals: pending,
        },
      };
    }

    if (!isCafeOwnerUser(user)) {
      return base;
    }

    const [treasury, pending, billsToday, openSessions, rawMaterials] = await Promise.all([
      this.cash.getTreasuryBalances(tenantId),
      this.cash.pendingCounts(tenantId),
      this.prisma.cafeBill.findMany({
        where: { tenantId, createdAt: { gte: start, lte: end } },
        select: { payMethod: true, total: true },
      }),
      this.prisma.cafeCashSession.findMany({
        where: { tenantId, status: CafeCashSessionStatus.OPEN },
        select: { id: true, operatorUserId: true, openedAt: true, businessDate: true },
      }),
      this.prisma.cafeRawMaterial.findMany({
        where: { tenantId, isActive: true },
        select: {
          id: true,
          name: true,
          unit: true,
          currentStock: true,
          reorderLevel: true,
        },
        orderBy: { name: 'asc' },
        take: 80,
      }),
    ]);

    const salesByPayment: Record<string, number> = {};
    for (const b of billsToday) {
      const key = String(b.payMethod);
      salesByPayment[key] = Math.round(((salesByPayment[key] ?? 0) + Number(b.total)) * 100) / 100;
    }

    const lowStockItems = rawMaterials
      .filter((m) => Number(m.currentStock) <= Number(m.reorderLevel))
      .slice(0, 8)
      .map((m) => ({
        id: m.id,
        name: m.name,
        unit: m.unit,
        stock: Number(m.currentStock),
        reorderLevel: Number(m.reorderLevel),
      }));

    const operatorIds = [...new Set(openSessions.map((s) => s.operatorUserId))];
    const operators =
      operatorIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: operatorIds } },
            select: { id: true, firstName: true, lastName: true, mobile: true },
          })
        : [];
    const opName = new Map(
      operators.map((u) => [
        u.id,
        `${u.firstName} ${u.lastName}`.trim() || u.mobile || 'Staff',
      ]),
    );

    return {
      ...base,
      businessDesk: {
        treasury: {
          drawer: treasury.counter,
          officeCash: treasury.cash,
          bank: treasury.bank,
          ledgerReady: treasury.ledgerReady,
        },
        pendingApprovals: pending,
        salesByPayment,
        lowStockItems,
        openCounterShifts: openSessions.map((s) => ({
          sessionId: s.id,
          operatorUserId: s.operatorUserId,
          operatorName: opName.get(s.operatorUserId) ?? 'Staff',
          openedAt: s.openedAt?.toISOString() ?? null,
          businessDate: s.businessDate.toISOString(),
        })),
      },
    };
  }

  async resolveTenantIdFromHost(hostRaw?: string | null): Promise<string> {
    const host = normalizeRequestHost(hostRaw);
    if (!host) throw new NotFoundException('Cafe host required');

    if (host === CAFE_INDUSTRY_DEFAULT_DOMAIN) {
      const onDefault = await this.prisma.cafeSettings.findFirst({
        where: { customDomain: CAFE_INDUSTRY_DEFAULT_DOMAIN },
      });
      if (onDefault) return onDefault.tenantId;
    }

    const byDomain = await this.prisma.cafeSettings.findFirst({
      where: { customDomain: host },
    });
    if (byDomain) return byDomain.tenantId;

    const slug = slugFromGumastaSubdomain(host);
    if (slug) {
      const bySlug = await this.prisma.cafeSettings.findFirst({ where: { slug } });
      if (bySlug) return bySlug.tenantId;
    }

    throw new NotFoundException('Cafe tenant not found for this host');
  }

  async getPublicLoginScope(hostRaw?: string | null) {
    const tenantId = await this.resolveTenantIdFromHost(hostRaw);
    const settings = await this.prisma.cafeSettings.findUnique({ where: { tenantId } });
    if (!settings) throw new NotFoundException('Cafe not configured');
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { businessName: true },
    });
    return {
      tenantId,
      cafeName: settings.cafeName,
      businessName: tenant?.businessName ?? settings.cafeName,
      slug: settings.slug,
      customDomain: settings.customDomain,
      logoUrl: settings.logoUrl,
      tagline: settings.tagline,
      primaryColor: settings.primaryColor,
      accentColor: settings.accentColor,
      canonicalOrigin: cafeCanonicalPublicOrigin(settings),
      industryDefaultHost: CAFE_INDUSTRY_DEFAULT_DOMAIN,
    };
  }

  async getCanonicalRedirect(hostRaw: string | null | undefined, path: string) {
    const host = normalizeRequestHost(hostRaw);
    const slug = slugFromGumastaSubdomain(host);
    if (!slug) return { redirectUrl: null as string | null };
    const settings = await this.prisma.cafeSettings.findFirst({ where: { slug } });
    if (!settings) return { redirectUrl: null as string | null };
    const canonOrigin = shouldRedirectHostToCanonical(host, settings);
    if (!canonOrigin) return { redirectUrl: null as string | null };
    const safePath = path.startsWith('/') ? path : '/cafe/login';
    return { redirectUrl: `${canonOrigin.replace(/\/$/, '')}${safePath}` };
  }

  async settings(tenantId: string) {
    const settings = await this.prisma.cafeSettings.findUnique({ where: { tenantId } });
    if (!settings) throw new NotFoundException('Cafe not configured');
    return { settings };
  }

  async updateSettings(tenantId: string, dto: UpdateCafeSettingsDto) {
    const existing = await this.prisma.cafeSettings.findUnique({ where: { tenantId } });
    if (!existing) throw new NotFoundException('Cafe not configured');

    const { applyVenueProfile, venueType, venueScale, ...rest } = dto;
    const nextType = (venueType ?? existing.venueType) as CafeVenueType;
    const nextScale = (venueScale ?? existing.venueScale) as CafeVenueScale;

    let patch: Record<string, unknown> = { ...rest };
    if (venueType) patch.venueType = venueType;
    if (venueScale) patch.venueScale = venueScale;

    const typeOrScaleChanged =
      (venueType && venueType !== existing.venueType) ||
      (venueScale && venueScale !== existing.venueScale);

    if (applyVenueProfile && (typeOrScaleChanged || venueType || venueScale)) {
      patch = { ...patch, ...buildVenueProfilePatch(nextType, nextScale) };
    }

    const settings = await this.prisma.cafeSettings.update({
      where: { tenantId },
      data: patch,
    });
    return { settings };
  }

  async testPrinter(tenantId: string, target: 'kot' | 'bill', printerUrl?: string) {
    const settings = await this.prisma.cafeSettings.findUnique({ where: { tenantId } });
    if (!settings) throw new NotFoundException('Cafe not configured');
    return this.printService.testPrint(settings, target, printerUrl);
  }

  /** Today (IST) qty sold per menu item — for POS “running items” sort. */
  async runningMenuItems(tenantId: string) {
    const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const start = new Date(`${day}T00:00:00+05:30`);
    const lines = await this.prisma.cafeOrderLine.findMany({
      where: {
        order: {
          tenantId,
          createdAt: { gte: start },
          status: { notIn: ['CANCELLED'] },
        },
      },
      select: { menuItemId: true, quantity: true, itemName: true },
    });
    const byId = new Map<string, { menuItemId: string; name: string; qtyToday: number }>();
    for (const line of lines) {
      const hit = byId.get(line.menuItemId) ?? {
        menuItemId: line.menuItemId,
        name: line.itemName,
        qtyToday: 0,
      };
      hit.qtyToday += Number(line.quantity);
      byId.set(line.menuItemId, hit);
    }
    const items = [...byId.values()].sort((a, b) => b.qtyToday - a.qtyToday);
    return { items, day };
  }

  async menu(tenantId: string) {
    await ensureDefaultCafeMenuCategories(this.prisma, tenantId);
    const categories = await this.prisma.cafeMenuCategory.findMany({
      where: { tenantId, isActive: true, deletedAt: null },
      orderBy: { sortOrder: 'asc' },
      include: {
        items: {
          where: { isActive: true, deletedAt: null },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    return { categories };
  }

  /** Counter billing — active categories, all items (incl. sold out) for toggle UI. */
  async menuForBilling(tenantId: string) {
    await ensureDefaultCafeMenuCategories(this.prisma, tenantId);
    const categories = await this.prisma.cafeMenuCategory.findMany({
      where: { tenantId, isActive: true, deletedAt: null },
      orderBy: { sortOrder: 'asc' },
      include: {
        items: {
          where: { deletedAt: null },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    return { categories };
  }

  /** Full menu for admin — includes inactive categories/items. */
  async menuManage(tenantId: string) {
    await ensureDefaultCafeMenuCategories(this.prisma, tenantId);
    const categories = await this.prisma.cafeMenuCategory.findMany({
      where: { tenantId, deletedAt: null },
      orderBy: { sortOrder: 'asc' },
      include: {
        items: {
          where: { deletedAt: null },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    return { categories };
  }

  async createCategory(tenantId: string, dto: CafeMenuCategoryDto) {
    const slug = slugify(dto.name);
    const category = await this.prisma.cafeMenuCategory.create({
      data: {
        tenantId,
        name: dto.name.trim(),
        slug,
        mealSlot: dto.mealSlot,
      },
    });
    return { category };
  }

  async updateCategory(tenantId: string, categoryId: string, dto: UpdateCafeMenuCategoryDto) {
    const existing = await this.prisma.cafeMenuCategory.findFirst({
      where: { id: categoryId, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Menu category not found');
    const name = dto.name != null ? dto.name.trim() : undefined;
    const category = await this.prisma.cafeMenuCategory.update({
      where: { id: categoryId },
      data: {
        ...(name != null ? { name, slug: slugify(name) } : {}),
        ...(dto.mealSlot != null ? { mealSlot: dto.mealSlot.trim() || null } : {}),
        ...(dto.isActive != null ? { isActive: dto.isActive } : {}),
        ...(dto.sortOrder != null ? { sortOrder: dto.sortOrder } : {}),
      },
    });
    return { category };
  }

  async createMenuItem(tenantId: string, dto: CafeMenuItemDto) {
    const slug = slugify(dto.name);
    const category = await this.prisma.cafeMenuCategory.findFirst({
      where: { id: dto.categoryId, tenantId },
    });
    const item = await this.prisma.cafeMenuItem.upsert({
      where: { tenantId_slug: { tenantId, slug } },
      create: {
        tenantId,
        categoryId: dto.categoryId,
        name: dto.name.trim(),
        slug,
        price: dto.price,
        isVeg: dto.isVeg ?? true,
        kotStation: dto.kotStation ?? 'KITCHEN',
        passEligible: dto.passEligible ?? true,
        passGroup: dto.passGroup?.trim() || null,
        mealSize: dto.mealSize || null,
      },
      update: {
        categoryId: dto.categoryId,
        name: dto.name.trim(),
        price: dto.price,
        isVeg: dto.isVeg ?? true,
        kotStation: dto.kotStation ?? 'KITCHEN',
        passEligible: dto.passEligible ?? true,
        passGroup: dto.passGroup?.trim() || null,
        mealSize: dto.mealSize || null,
        isActive: true,
        deletedAt: null,
      },
    });

    const autoImage = this.images.shouldAutoGenerate(dto.autoGenerateImage);

    if (autoImage && this.images.isEnabled() && !item.imageUrl) {
      const gen = await this.images.generateForName(
        tenantId,
        item.name,
        category?.name,
        item.isVeg,
      );
      if (gen.ok) {
        const updated = await this.prisma.cafeMenuItem.update({
          where: { id: item.id },
          data: { imageUrl: gen.imageUrl },
        });
        return { item: updated, imageGenerated: true };
      }
    }

    return { item, imageGenerated: false };
  }

  async updateMenuItem(tenantId: string, itemId: string, dto: UpdateCafeMenuItemDto) {
    const existing = await this.prisma.cafeMenuItem.findFirst({
      where: { id: itemId, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Menu item not found');
    const item = await this.prisma.cafeMenuItem.update({
      where: { id: itemId },
      data: {
        ...(dto.name != null ? { name: dto.name.trim() } : {}),
        ...(dto.price != null ? { price: dto.price } : {}),
        ...(dto.isVeg != null ? { isVeg: dto.isVeg } : {}),
        ...(dto.kotStation != null ? { kotStation: dto.kotStation } : {}),
        ...(dto.passEligible != null ? { passEligible: dto.passEligible } : {}),
        ...(dto.passGroup != null ? { passGroup: dto.passGroup.trim() || null } : {}),
        ...(dto.mealSize != null ? { mealSize: dto.mealSize || null } : {}),
        ...(dto.isActive != null ? { isActive: dto.isActive } : {}),
        ...(dto.imageUrl != null ? { imageUrl: dto.imageUrl.trim() || null } : {}),
      },
    });
    return { item };
  }

  async deleteMenuItem(tenantId: string, itemId: string) {
    const existing = await this.prisma.cafeMenuItem.findFirst({
      where: { id: itemId, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Menu item not found');
    const item = await this.prisma.cafeMenuItem.update({
      where: { id: itemId },
      data: { deletedAt: new Date(), isActive: false },
    });
    return { item };
  }

  async deleteMenuCategory(tenantId: string, categoryId: string) {
    const existing = await this.prisma.cafeMenuCategory.findFirst({
      where: { id: categoryId, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Menu category not found');
    const now = new Date();
    await this.prisma.cafeMenuItem.updateMany({
      where: { categoryId, tenantId, deletedAt: null },
      data: { deletedAt: now, isActive: false },
    });
    const category = await this.prisma.cafeMenuCategory.update({
      where: { id: categoryId },
      data: { deletedAt: now, isActive: false },
    });
    return { category };
  }

  async uploadMenuItemImage(
    tenantId: string,
    itemId: string,
    file: Express.Multer.File,
    publicBase: string,
  ) {
    const existing = await this.prisma.cafeMenuItem.findFirst({
      where: { id: itemId, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Menu item not found');

    const { url } = await this.uploads.saveMenuImage(tenantId, file, publicBase);
    const item = await this.prisma.cafeMenuItem.update({
      where: { id: itemId },
      data: { imageUrl: url },
    });
    return { item, imageUrl: url };
  }

  async uploadBrandingLogo(
    tenantId: string,
    file: Express.Multer.File,
    publicBase: string,
  ) {
    const { url } = await this.uploads.saveBrandingLogo(tenantId, file, publicBase);
    const settings = await this.prisma.cafeSettings.update({
      where: { tenantId },
      data: { logoUrl: url },
    });
    return { settings, logoUrl: url };
  }

  async tables(tenantId: string) {
    const tables = await this.prisma.cafeTable.findMany({
      where: { tenantId, isActive: true },
      orderBy: { tableNo: 'asc' },
    });
    return { tables };
  }

  async createTable(tenantId: string, dto: CafeTableDto) {
    const table = await this.prisma.cafeTable.create({
      data: {
        tenantId,
        tableNo: dto.tableNo.trim(),
        seats: dto.seats ?? 4,
        zone: dto.zone,
      },
    });
    return { table };
  }

  async orders(tenantId: string) {
    const orders = await this.prisma.cafeOrder.findMany({
      where: { tenantId, createdAt: { gte: new Date(new Date().toISOString().slice(0, 10)) } },
      include: { lines: true, table: true, bill: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return { orders };
  }

  async publicConfig(slug: string) {
    const settings = await this.prisma.cafeSettings.findFirst({
      where: { slug },
    });
    if (!settings) throw new NotFoundException('Cafe not found');
    const menu = await this.menu(settings.tenantId);
    const slides = await this.prisma.cafeTvSlide.findMany({
      where: { tenantId: settings.tenantId, isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
    return {
      cafeName: settings.cafeName,
      slug: settings.slug,
      logoUrl: settings.logoUrl,
      primaryColor: settings.primaryColor,
      accentColor: settings.accentColor,
      menu: menu.categories,
      slides,
    };
  }

  async publicActiveTokens(slug: string) {
    const settings = await this.prisma.cafeSettings.findFirst({ where: { slug } });
    if (!settings) throw new NotFoundException('Cafe not found');
    const orders = await this.prisma.cafeOrder.findMany({
      where: {
        tenantId: settings.tenantId,
        tokenNo: { not: null },
        status: { in: ['KOT_SENT', 'PREPARING', 'READY'] },
        createdAt: { gte: new Date(new Date().toISOString().slice(0, 10)) },
      },
      select: { tokenNo: true, status: true },
      orderBy: { createdAt: 'asc' },
    });
    return { tokens: orders };
  }

  async generatePassOtp(tenantId: string, passId: string) {
    const existing = await this.prisma.cafeCustomerPass.findFirst({
      where: { id: passId, tenantId },
      include: { customer: true },
    });
    if (!existing) throw new NotFoundException('Pass not found');
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const pass = await this.prisma.cafeCustomerPass.update({
      where: { id: passId },
      data: {
        dailyOtp: otp,
        otpExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });
    return {
      otp,
      passId: pass.id,
      expiresAt: pass.otpExpiresAt,
      mobile: existing.customer.mobile,
      customerName: existing.customer.name,
    };
  }

  async passPlans(tenantId: string) {
    const plans = await this.prisma.cafePassPlan.findMany({
      where: { tenantId, isActive: true },
      orderBy: { priceMonthly: 'asc' },
    });
    return {
      plans: plans.map((p) => ({
        ...p,
        rulesSummary: summarizeEntitlements(p.rulesJson),
        entitlements: normalizePassRules(p.rulesJson).entitlements ?? [],
      })),
    };
  }

  async passGroups(tenantId: string) {
    const items = await this.prisma.cafeMenuItem.findMany({
      where: { tenantId, isActive: true, deletedAt: null },
      select: {
        id: true,
        name: true,
        passGroup: true,
        mealSize: true,
        passEligible: true,
        category: { select: { name: true, mealSlot: true } },
      },
      orderBy: { name: 'asc' },
    });

    const byCode = new Map<string, Array<{ id: string; name: string; mealSize?: string | null }>>();
    for (const item of items) {
      if (!item.passGroup) continue;
      const list = byCode.get(item.passGroup) ?? [];
      list.push({ id: item.id, name: item.name, mealSize: item.mealSize });
      byCode.set(item.passGroup, list);
    }

    const codes = new Set([...Object.keys(DEFAULT_PASS_GROUP_LABELS), ...byCode.keys()]);
    const groups = [...codes].map((code) => ({
      code,
      label: passGroupLabel(code),
      items: byCode.get(code) ?? [],
      itemCount: (byCode.get(code) ?? []).length,
    }));

    return {
      groups: groups.sort((a, b) => a.label.localeCompare(b.label)),
      ungroupedPassItems: items
        .filter((i) => i.passEligible && !i.passGroup && !i.mealSize)
        .map((i) => ({ id: i.id, name: i.name, category: i.category?.name })),
    };
  }

  async createPassPlan(tenantId: string, dto: CreateCafePassPlanDto) {
    const entitlements =
      dto.entitlements?.map((e, i) => ({
        key: e.key?.trim() || `rule-${i + 1}`,
        label: e.label.trim(),
        mealSlot: e.mealSlot?.toUpperCase(),
        mealSize: e.mealSize as 'MINI' | 'FULL' | undefined,
        qtyPerDay: e.qtyPerDay,
        pickMode: e.pickMode,
        passGroup: e.passGroup?.trim(),
        itemIds: e.itemIds,
      })) ?? [];

    const rulesJson =
      entitlements.length > 0
        ? { entitlements }
        : { categories: dto.categories ?? [], itemsPerDay: 1 };

    const plan = await this.prisma.cafePassPlan.create({
      data: {
        tenantId,
        name: dto.name.trim(),
        planType: dto.planType,
        ruleMode: dto.ruleMode ?? 'ONE_PER_CATEGORY',
        priceMonthly: dto.priceMonthly,
        rulesJson,
      },
    });
    return {
      plan: {
        ...plan,
        rulesSummary: summarizeEntitlements(plan.rulesJson),
      },
    };
  }

  async customerPasses(tenantId: string, includeExpired = false) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const passes = await this.prisma.cafeCustomerPass.findMany({
      where: {
        tenantId,
        ...(includeExpired ? {} : { isActive: true, validTo: { gte: today } }),
      },
      include: { customer: true, plan: true },
      orderBy: { validTo: 'desc' },
      take: 200,
    });
    return { passes: passes.map(mapPassRow) };
  }

  async updatePass(tenantId: string, id: string, dto: UpdateCafePassDto) {
    const existing = await this.prisma.cafeCustomerPass.findFirst({
      where: { id, tenantId },
      include: { customer: true, plan: true },
    });
    if (!existing) throw new NotFoundException('Pass not found');

    const pass = await this.prisma.cafeCustomerPass.update({
      where: { id },
      data: {
        ...(dto.validFrom != null ? { validFrom: parseIstDate(dto.validFrom) } : {}),
        ...(dto.validTo != null ? { validTo: parseIstDate(dto.validTo) } : {}),
        ...(dto.isActive != null ? { isActive: dto.isActive } : {}),
      },
      include: { customer: true, plan: true },
    });
    return { pass: mapPassRow(pass) };
  }

  private async passLookupPayload(
    _tenantId: string,
    pass: {
      id: string;
      plan: { name: string; rulesJson: unknown };
    },
    customer: { id: string; name: string; mobile: string },
  ) {
    const today = new Date();
    const redeemedToday = await this.prisma.cafePassRedemption.findFirst({
      where: { passId: pass.id, redeemDate: new Date(today.toISOString().slice(0, 10)) },
    });

    const rules = normalizePassRules(pass.plan.rulesJson);
    const recentRedemptions = await this.prisma.cafePassRedemption.findMany({
      where: { passId: pass.id },
      include: {
        order: {
          select: { tokenNo: true, createdAt: true, lines: { select: { itemName: true, quantity: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 8,
    });

    return {
      found: true as const,
      customer,
      pass,
      redeemedToday: !!redeemedToday,
      allowedCategories: rules.categories ?? [],
      entitlements: rules.entitlements ?? [],
      rulesSummary: summarizeEntitlements(pass.plan.rulesJson),
      planName: pass.plan.name,
      recentRedemptions: recentRedemptions.map((r) => ({
        id: r.id,
        date: r.redeemDate.toISOString().slice(0, 10),
        tokenNo: r.order?.tokenNo ?? null,
        createdAt: r.createdAt.toISOString(),
        itemsLabel:
          r.order?.lines?.length
            ? r.order.lines.map((l) => `${Number(l.quantity)}× ${l.itemName}`).join(', ')
            : 'Pass meal',
      })),
    };
  }

  /** Admin pass detail — includes expired/inactive; same payload shape as lookup. */
  async getPassAdmin(tenantId: string, passId: string) {
    const pass = await this.prisma.cafeCustomerPass.findFirst({
      where: { id: passId, tenantId },
      include: { plan: true, customer: true },
    });
    if (!pass) throw new NotFoundException('Pass not found');
    return this.passLookupPayload(tenantId, pass, pass.customer);
  }

  async lookupPassById(tenantId: string, passId: string) {
    const today = new Date();
    const pass = await this.prisma.cafeCustomerPass.findFirst({
      where: {
        id: passId,
        tenantId,
        isActive: true,
        validFrom: { lte: today },
        validTo: { gte: today },
      },
      include: { plan: true, customer: true },
    });
    if (!pass) return { found: false as const };
    return this.passLookupPayload(tenantId, pass, pass.customer);
  }

  async lookupPassByMobile(tenantId: string, mobile: string) {
    const customer = await this.prisma.cafeCustomer.findFirst({
      where: { tenantId, mobile: mobile.trim(), isActive: true },
    });
    if (!customer) return { found: false as const };

    const today = new Date();
    const pass = await this.prisma.cafeCustomerPass.findFirst({
      where: {
        tenantId,
        customerId: customer.id,
        isActive: true,
        validFrom: { lte: today },
        validTo: { gte: today },
      },
      include: { plan: true },
      orderBy: { validTo: 'desc' },
    });
    if (!pass) return { found: false as const, customer };

    return this.passLookupPayload(tenantId, pass, customer);
  }

  async passShareCard(tenantId: string, passId: string) {
    const pass = await this.prisma.cafeCustomerPass.findFirst({
      where: { id: passId, tenantId },
      include: { customer: true, plan: true },
    });
    if (!pass) throw new NotFoundException('Pass not found');
    const settings = await this.prisma.cafeSettings.findUnique({ where: { tenantId } });
    const cafeName = settings?.cafeName ?? 'Cafe';
    const qrPayload = pass.id;
    const validFrom = formatPassDate(pass.validFrom);
    const validTo = formatPassDate(pass.validTo);
    const today = formatPassDate(new Date());
    const todayMs = new Date(`${today}T00:00:00+05:30`).getTime();
    const toMs = new Date(`${validTo}T00:00:00+05:30`).getTime();
    const fromMs = new Date(`${validFrom}T00:00:00+05:30`).getTime();
    const daysLeft = Math.max(0, Math.ceil((toMs - todayMs) / 86400000));
    const totalDays = Math.max(1, Math.ceil((toMs - fromMs) / 86400000) + 1);
    const rulesSummary = summarizeEntitlements(pass.plan.rulesJson);
    const rulesBlock = rulesSummary.length
      ? rulesSummary.map((r) => `• ${r}`).join('\n')
      : '• One meal per day (as per plan)';
    const price = Number(pass.plan.priceMonthly ?? 0);
    const lines = [
      `🍽 ${cafeName} — Monthly meal pass`,
      ``,
      `Hi ${pass.customer.name},`,
      `Plan: ${pass.plan.name}${price > 0 ? ` (₹${price}/month)` : ''}`,
      `Valid: ${validFrom} to ${validTo} (${daysLeft} days left)`,
      ``,
      `Daily includes:`,
      rulesBlock,
      ``,
      `At counter: show QR scan or mobile ${pass.customer.mobile}`,
      `Pass ID: ${pass.id}`,
    ];
    const text = lines.join('\n');
    const waMobile = pass.customer.mobile.replace(/\D/g, '');
    const whatsappUrl = `https://wa.me/91${waMobile}?text=${encodeURIComponent(text)}`;
    return {
      passId: pass.id,
      qrPayload,
      customerName: pass.customer.name,
      mobile: pass.customer.mobile,
      planName: pass.plan.name,
      validFrom,
      validTo,
      daysLeft,
      totalDays,
      rulesSummary,
      priceMonthly: price > 0 ? price : null,
      cafeName,
      whatsappUrl,
    };
  }

  async assignPass(tenantId: string, dto: AssignCafePassDto) {
    let customer = await this.prisma.cafeCustomer.findFirst({
      where: { tenantId, mobile: dto.mobile.trim() },
    });
    if (!customer) {
      customer = await this.prisma.cafeCustomer.create({
        data: {
          tenantId,
          name: dto.customerName.trim(),
          mobile: dto.mobile.trim(),
          companyName: dto.companyName,
        },
      });
    }

    const pass = await this.prisma.cafeCustomerPass.create({
      data: {
        tenantId,
        customerId: customer.id,
        planId: dto.planId,
        validFrom: parseIstDate(dto.validFrom),
        validTo: parseIstDate(dto.validTo),
      },
      include: { plan: true, customer: true },
    });
    return { pass: mapPassRow(pass) };
  }

  async customers(tenantId: string) {
    const customers = await this.prisma.cafeCustomer.findMany({
      where: { tenantId, isActive: true, deletedAt: null },
      orderBy: { name: 'asc' },
      take: 200,
    });
    return { customers };
  }

  async createCustomer(tenantId: string, dto: CafeCustomerDto) {
    const customer = await this.prisma.cafeCustomer.upsert({
      where: { tenantId_mobile: { tenantId, mobile: dto.mobile.trim() } },
      create: {
        tenantId,
        name: dto.name.trim(),
        mobile: dto.mobile.trim(),
        companyName: dto.companyName,
        creditLimit: dto.creditLimit ?? 0,
      },
      update: {
        name: dto.name.trim(),
        companyName: dto.companyName,
        creditLimit: dto.creditLimit ?? 0,
      },
    });
    return { customer };
  }

  async deliveryLocations(tenantId: string) {
    const locations = await this.prisma.cafeDeliveryLocation.findMany({
      where: { tenantId, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return { locations };
  }

  async createDeliveryLocation(tenantId: string, dto: CafeDeliveryLocationDto) {
    const count = await this.prisma.cafeDeliveryLocation.count({ where: { tenantId } });
    const location = await this.prisma.cafeDeliveryLocation.create({
      data: {
        tenantId,
        name: dto.name.trim(),
        building: dto.building,
        floor: dto.floor,
        sortOrder: count + 1,
      },
    });
    return { location };
  }

  async deliveryQueue(tenantId: string) {
    const today = new Date(new Date().toISOString().slice(0, 10));
    const orders = await this.prisma.cafeOrder.findMany({
      where: {
        tenantId,
        orderType: 'DELIVERY',
        deliveryStatus: { in: ['PENDING', 'OUT_FOR_DELIVERY'] },
        createdAt: { gte: today },
      },
      include: {
        deliveryLocation: true,
        lines: true,
      },
      orderBy: { createdAt: 'asc' },
    });
    return { orders };
  }

  async lookupCreditCustomer(tenantId: string, mobile: string) {
    const customer = await this.prisma.cafeCustomer.findFirst({
      where: { tenantId, mobile: mobile.trim(), isActive: true, deletedAt: null },
    });
    if (!customer) return { found: false as const };

    const recentCreditOrders = await this.prisma.cafeOrder.findMany({
      where: {
        tenantId,
        customerId: customer.id,
        orderType: 'CREDIT',
        status: 'BILLED',
      },
      include: { bill: { select: { billNo: true, createdAt: true } } },
      orderBy: { billedAt: 'desc' },
      take: 8,
    });

    return {
      found: true as const,
      customer: {
        id: customer.id,
        name: customer.name,
        mobile: customer.mobile,
        companyName: customer.companyName,
        creditLimit: Number(customer.creditLimit),
        creditUsed: Number(customer.creditUsed),
      },
      recentTransactions: recentCreditOrders.map((o) => ({
        id: o.id,
        billNo: o.bill?.billNo ?? null,
        tokenNo: o.tokenNo,
        amount: Number(o.total),
        date: (o.billedAt ?? o.bill?.createdAt ?? o.createdAt).toISOString(),
      })),
    };
  }

  async generateMenuItemImage(tenantId: string, itemId: string) {
    return this.images.generateForMenuItem(tenantId, itemId);
  }

  isImageAiEnabled() {
    return this.images.isEnabled();
  }

  async updateDeliveryStatus(tenantId: string, orderId: string, status: CafeDeliveryStatus) {
    const order = await this.prisma.cafeOrder.findFirst({
      where: { id: orderId, tenantId, orderType: 'DELIVERY' },
    });
    if (!order) throw new NotFoundException('Delivery order not found');

    const orderUpdate: {
      deliveryStatus: CafeDeliveryStatus;
      deliveredAt?: Date;
      status?: CafeOrderStatus;
    } = { deliveryStatus: status };
    if (status === 'DELIVERED') {
      orderUpdate.deliveredAt = new Date();
      orderUpdate.status = CafeOrderStatus.READY;
    }

    const updated = await this.prisma.cafeOrder.update({
      where: { id: orderId },
      data: orderUpdate,
      include: { deliveryLocation: true, lines: true },
    });
    void this.tvGateway.broadcastTenant(tenantId).catch(() => undefined);
    return { order: updated };
  }

  async listTvSlides(tenantId: string) {
    const slides = await this.prisma.cafeTvSlide.findMany({
      where: { tenantId },
      orderBy: { sortOrder: 'asc' },
    });
    return { slides };
  }

  async createTvSlide(tenantId: string, dto: { title: string; imageUrl?: string; sortOrder?: number }) {
    const slide = await this.prisma.cafeTvSlide.create({
      data: {
        tenantId,
        title: dto.title.trim(),
        imageUrl: dto.imageUrl,
        sortOrder: dto.sortOrder ?? 0,
      },
    });
    void this.tvGateway.broadcastTenant(tenantId).catch(() => undefined);
    return { slide };
  }

  async updateTvSlide(
    tenantId: string,
    id: string,
    dto: { title?: string; imageUrl?: string; sortOrder?: number; isActive?: boolean },
  ) {
    const existing = await this.prisma.cafeTvSlide.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Slide not found');
    const slide = await this.prisma.cafeTvSlide.update({
      where: { id },
      data: {
        ...(dto.title != null ? { title: dto.title.trim() } : {}),
        ...(dto.imageUrl != null ? { imageUrl: dto.imageUrl } : {}),
        ...(dto.sortOrder != null ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.isActive != null ? { isActive: dto.isActive } : {}),
      },
    });
    void this.tvGateway.broadcastTenant(tenantId).catch(() => undefined);
    return { slide };
  }

  async deleteTvSlide(tenantId: string, id: string) {
    const existing = await this.prisma.cafeTvSlide.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Slide not found');
    await this.prisma.cafeTvSlide.delete({ where: { id } });
    void this.tvGateway.broadcastTenant(tenantId).catch(() => undefined);
    return { ok: true };
  }
}
