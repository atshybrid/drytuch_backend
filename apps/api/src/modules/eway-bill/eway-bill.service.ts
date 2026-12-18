import { derivedSecret } from '../../common/config/secrets.util';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  isEwayBillRequired,
  isEwayBillThresholdMet,
} from '../manufacturing/manufacturing-stock-transfer.util';
import { EwayBillClient, type EwayBillClientContext } from './eway-bill.client';
import {
  isEwayBillSessionActive,
  mergeEwayBillConfig,
  mergeEwayBillStore,
  parseEwayBillConfig,
  readEwayBillStore,
} from './eway-bill-config.util';
import { buildStockTransferEwayPayload, buildSupplyBillEwayPayload } from './eway-bill-payload.util';
import { isInterState, stateCodeFromGstin } from '../manufacturing/manufacturing-gst-report.util';
import { renderEwayBillPrintHtml } from './eway-bill-print.util';
import { buildSandboxEwaySample } from './eway-bill-sandbox-sample.util';
import {
  listEwaySandboxStates,
  applySandboxPayloadGstins,
  resolveEwaySandboxByGstin,
  resolveEwaySandboxCredential,
} from './eway-bill-sandbox.util';
import { openEwayAuthToken, sealEwayAuthToken } from './eway-bill-session.util';
import type {
  GenerateSupplyBillEwayDto,
  SandboxGenerateEwayBillDto,
  UpdateEwayBillSettingsDto,
} from './dto/eway-bill.dto';

@Injectable()
export class EwayBillService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly client: EwayBillClient,
    private readonly config: ConfigService,
  ) {}

  async getStatus(tenantId: string) {
    const settings = await this.requireSettings(tenantId);
    const store = readEwayBillStore(settings.financeConfig);
    const tenantConfig = parseEwayBillConfig(store.config ?? {});
    const session = store.session;
    const active = isEwayBillSessionActive(session);

    return {
      globallyEnabled: this.client.isGloballyEnabled(),
      configured: this.client.isConfigured(),
      mockMode: this.client.isMockMode(),
      enabled: tenantConfig.enabled,
      sandbox: tenantConfig.sandbox,
      gstin: settings.gstin,
      connected: active,
      sessionGstin: active ? session?.gstin : null,
      sessionUsername: active ? session?.username : null,
      expiresAt: active ? session?.expiresAt : null,
      sandboxStates: tenantConfig.sandbox ? listEwaySandboxStates() : [],
      baseUrl: this.client.baseUrl(),
      stagingHost: this.client.isStagingHost(),
      testPagePath: '/manufacturing/gst/eway-bill-test',
      message: this.statusMessage(tenantConfig),
    };
  }

  async getSandboxSample(tenantId: string, gstStateCode?: string) {
    const settings = await this.requireSettings(tenantId);
    const sample = buildSandboxEwaySample({
      gstStateCode,
      legalName: settings.legalName ?? settings.businessName ?? 'Gumasta Manufacturing',
    });
    return {
      ...sample,
      tenantGstin: settings.gstin,
      baseUrl: this.client.baseUrl(),
    };
  }

  async generateSandboxTest(tenantId: string, dto: SandboxGenerateEwayBillDto) {
    const settings = await this.requireSettings(tenantId);
    this.assertFeatureAvailable(settings.financeConfig);
    const tenantConfig = parseEwayBillConfig(readEwayBillStore(settings.financeConfig).config ?? {});
    if (!tenantConfig.sandbox && !this.client.isMockMode()) {
      throw new BadRequestException('Sandbox generate is only available when sandbox mode is enabled');
    }

    const sample = buildSandboxEwaySample({
      gstStateCode: dto.gstStateCode,
      legalName: settings.legalName ?? settings.businessName ?? 'Gumasta Manufacturing',
      vehicleNo: dto.vehicleNo,
      docNo: dto.docNo,
      isInterState: dto.isInterState,
    });

    const ctx = this.resolveClientContext(settings, sample.gstStateCode, sample.gstin);

    let authToken: string;
    try {
      authToken = await this.ensureAuthToken(tenantId, settings.financeConfig, ctx);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'E-way bill authentication failed';
      const allowMock =
        dto.allowMockOnFailure !== false &&
        (this.client.isMockMode() || this.client.isStagingHost() || tenantConfig.sandbox);
      if (!allowMock) {
        throw new BadRequestException({
          message,
          invoice: sample.invoice,
          ewayPayload: sample.ewayPayload,
        });
      }
      return this.sandboxPreviewResponse(sample, settings, message);
    }

    try {
      const result = await this.client.generateEwayBill(ctx, authToken, sample.ewayPayload);
      return {
        ok: true,
        ewayBillNo: result.ewayBillNo,
        validUpto: result.validUpto,
        mockMode: this.client.isMockMode(),
        sandbox: true,
        docNo: sample.invoice.docNo,
        invoice: sample.invoice,
        ewayPayload: sample.ewayPayload,
        apiResponse: result.raw,
        print: this.buildPrintFromSample(sample, settings, result.ewayBillNo, result.validUpto),
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'E-way bill generation failed';
      const allowMock =
        dto.allowMockOnFailure !== false &&
        (this.client.isMockMode() || this.client.isStagingHost() || tenantConfig.sandbox);
      if (!allowMock) {
        throw new BadRequestException({
          message,
          invoice: sample.invoice,
          ewayPayload: sample.ewayPayload,
        });
      }

      return this.sandboxPreviewResponse(sample, settings, message);
    }
  }

  async getSandboxPrintPreview(
    tenantId: string,
    opts?: { ewayBillNo?: string; gstStateCode?: string; vehicleNo?: string },
  ) {
    return this.buildSandboxPrint(tenantId, opts);
  }

  private async buildSandboxPrint(
    tenantId: string,
    opts?: { ewayBillNo?: string; gstStateCode?: string; vehicleNo?: string },
  ) {
    const settings = await this.requireSettings(tenantId);
    const sample = buildSandboxEwaySample({
      gstStateCode: opts?.gstStateCode,
      legalName: settings.legalName ?? settings.businessName ?? 'Gumasta Manufacturing',
      vehicleNo: opts?.vehicleNo,
    });
    const ewayBillNo = opts?.ewayBillNo ?? `99${String(Date.now()).slice(-10)}`.slice(0, 12);
    const html = this.buildPrintFromSample(
      sample,
      settings,
      ewayBillNo,
      new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      true,
    );
    return {
      html,
      ewayBillNo,
      docNo: sample.invoice.docNo,
      layout: 'A4_PORTRAIT',
    };
  }

  private buildPrintFromSample(
    sample: ReturnType<typeof buildSandboxEwaySample>,
    settings: { legalName: string | null; businessName: string; gstin: string | null },
    ewayBillNo: string,
    validUpto?: string | null,
    previewOnly = false,
  ) {
    const invoice = sample.invoice;
    const from = invoice.from as Record<string, unknown>;
    const to = invoice.to as Record<string, unknown>;
    const totals = invoice.totals as Record<string, number>;
    const transport = invoice.transport as Record<string, unknown>;
    const lineRecords = invoice.lines as Array<Record<string, unknown>>;
    const html = renderEwayBillPrintHtml({
      ewayBillNo,
      validUpto,
      generatedAt: new Date().toISOString(),
      mockMode: previewOnly || this.client.isMockMode(),
      sandbox: true,
      generatedByGstin: sample.gstin,
      generatedByName: settings.legalName ?? settings.businessName,
      legalName: settings.legalName ?? settings.businessName,
      gstin: sample.gstin,
      docNo: String(invoice.docNo),
      docDate: String(invoice.docDate),
      docType: 'CHL',
      supplyType: String(invoice.supplyType ?? 'Outward'),
      subSupplyType: String(invoice.subSupplyType ?? 'Stock Transfer'),
      reasonForTransport: String(invoice.subSupplyType ?? 'Stock Transfer'),
      vehicleNo: String(transport.vehicleNo ?? ''),
      transDistance: transport.distanceKm as number,
      transMode: 'Road',
      from: {
        name: String(from.name),
        gstin: String(from.gstin),
        address: String(from.address),
        place: String(from.place),
        pincode: from.pincode as number,
        stateCode: from.stateCode as number,
      },
      to: {
        name: String(to.name),
        gstin: String(to.gstin),
        address: String(to.address),
        place: String(to.place),
        pincode: to.pincode as number,
        stateCode: to.stateCode as number,
      },
      lines: lineRecords.map((line) => {
        const gstPercent = Number(line.gstPercent ?? 0);
        const igstAmount = Number(line.igstAmount ?? 0);
        const half = igstAmount > 0 ? 0 : gstPercent / 2;
        return {
          productName: String(line.productName),
          hsnCode: line.hsnCode as string,
          quantity: Number(line.quantity),
          uom: String(line.uom ?? 'NOS'),
          taxableValue: Number(line.taxableValue),
          cgstRate: half,
          sgstRate: half,
          igstRate: igstAmount > 0 ? gstPercent : 0,
        };
      }),
      totals: {
        taxableTotal: totals.taxableTotal,
        cgstTotal: totals.cgstTotal,
        sgstTotal: totals.sgstTotal,
        igstTotal: totals.igstTotal,
        grandTotal: totals.grandTotal,
      },
    });

    return { html, ewayBillNo, layout: 'A4_PORTRAIT' };
  }

  async updateSettings(tenantId: string, dto: UpdateEwayBillSettingsDto) {
    if (!this.client.isGloballyEnabled()) {
      throw new ServiceUnavailableException('E-way bill is disabled on this server (EWAYBILL_ENABLED=false)');
    }

    const settings = await this.requireSettings(tenantId);
    const patch: Record<string, unknown> = {};
    if (dto.enabled != null) patch.enabled = dto.enabled;
    if (dto.sandbox != null) patch.sandbox = dto.sandbox;
    if (dto.email != null) patch.email = dto.email.trim() || null;
    if (dto.username != null) patch.username = dto.username.trim() || null;
    if (dto.password != null) patch.password = dto.password || null;

    const financeConfig = mergeEwayBillConfig(settings.financeConfig, patch);
    await this.prisma.manufactureSettings.update({
      where: { tenantId },
      data: { financeConfig },
    });

    return this.getStatus(tenantId);
  }

  async testAuth(
    tenantId: string,
    opts?: { gstStateCode?: string; gstin?: string },
  ) {
    const settings = await this.requireSettings(tenantId);
    this.assertFeatureAvailable(settings.financeConfig);

    const ctx = this.resolveClientContext(settings, opts?.gstStateCode, opts?.gstin);

    let auth: Awaited<ReturnType<EwayBillClient['authenticate']>>;
    try {
      auth = await this.client.authenticate(ctx);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'E-way bill authentication failed';
      throw new BadRequestException({
        ok: false,
        message,
        hint: 'Ensure EWAYBILL_EMAIL in server .env matches your PeriOne / MasterGST signup email',
        email: ctx.email,
        gstin: ctx.gstin,
        username: ctx.username,
      });
    }

    const financeConfig = mergeEwayBillStore(settings.financeConfig, {
      session: sealEwayAuthToken(
        {
          gstin: ctx.gstin,
          username: ctx.username,
          authToken: auth.authToken,
          expiresAt: auth.expiresAt.toISOString(),
          connectedAt: new Date().toISOString(),
          mock: this.client.isMockMode(),
        },
        this.sessionSecret(),
      ),
    });

    await this.prisma.manufactureSettings.update({
      where: { tenantId },
      data: { financeConfig },
    });

    return {
      ok: true,
      gstin: ctx.gstin,
      username: ctx.username,
      mockMode: this.client.isMockMode(),
      expiresAt: auth.expiresAt.toISOString(),
      message: this.client.isMockMode()
        ? 'Mock authentication successful'
        : 'PeriOne / MasterGST sandbox authentication successful',
    };
  }

  async generateForStockTransfer(
    tenantId: string,
    transferId: string,
    opts?: { vehicleNo?: string; transporterName?: string; lrNo?: string },
  ) {
    const settings = await this.requireSettings(tenantId);
    this.assertFeatureAvailable(settings.financeConfig);
    const tenantConfig = parseEwayBillConfig(readEwayBillStore(settings.financeConfig).config ?? {});

    const transfer = await this.prisma.manufactureStockTransfer.findFirst({
      where: { id: transferId, tenantId },
      include: {
        lines: {
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    if (!transfer) throw new NotFoundException('Stock transfer not found');
    if (transfer.ewayBillNo) {
      return {
        ewayBillNo: transfer.ewayBillNo,
        alreadyGenerated: true,
        transferId: transfer.id,
      };
    }

    const grandTotal = Number(transfer.grandTotal);
    if (!isEwayBillThresholdMet(grandTotal)) {
      throw new BadRequestException('E-way bill is only generated when consignment value is ₹50,000 or more');
    }

    const [fromWh, toWh] = await Promise.all([
      this.prisma.warehouse.findFirst({ where: { id: transfer.fromWarehouseId, tenantId } }),
      this.prisma.warehouse.findFirst({ where: { id: transfer.toWarehouseId, tenantId } }),
    ]);
    if (!fromWh || !toWh) throw new BadRequestException('Warehouse details missing for e-way bill');

    const variantIds = transfer.lines.map((l) => l.tenantProductVariantId);
    const variants = variantIds.length
      ? await this.prisma.tenantProductVariant.findMany({
          where: { id: { in: variantIds } },
          include: {
            tenantProduct: { select: { name: true } },
            baseUom: { select: { code: true } },
          },
        })
      : [];
    const variantMap = new Map(variants.map((v) => [v.id, v]));

    let payload = buildStockTransferEwayPayload({
      transferNo: transfer.transferNo,
      transferDate: transfer.transferDate,
      documentType: transfer.documentType,
      sourceGstin: transfer.sourceGstin,
      destGstin: transfer.destGstin,
      sourceStateCode: transfer.sourceStateCode,
      destStateCode: transfer.destStateCode,
      isInterState: transfer.isInterState,
      taxableTotal: Number(transfer.taxableTotal),
      cgstTotal: Number(transfer.cgstTotal),
      sgstTotal: Number(transfer.sgstTotal),
      igstTotal: Number(transfer.igstTotal),
      grandTotal,
      legalName: settings.legalName ?? settings.businessName,
      vehicleNo: opts?.vehicleNo ?? transfer.vehicleNo,
      transporterName: opts?.transporterName ?? transfer.transporterName,
      lrNo: opts?.lrNo ?? transfer.lrNo,
      fromWarehouse: {
        gstin: transfer.sourceGstin ?? fromWh.gstin ?? settings.gstin,
        name: fromWh.name,
        address: fromWh.address,
        city: fromWh.city,
        state: fromWh.state,
        stateCode: transfer.sourceStateCode ?? fromWh.stateCode,
        pincode: fromWh.pincode,
      },
      toWarehouse: {
        gstin: transfer.destGstin ?? toWh.gstin ?? settings.gstin,
        name: toWh.name,
        address: toWh.address,
        city: toWh.city,
        state: toWh.state,
        stateCode: transfer.destStateCode ?? toWh.stateCode,
        pincode: toWh.pincode,
      },
      lines: transfer.lines.map((line) => {
        const variant = variantMap.get(line.tenantProductVariantId);
        return {
          productName: variant?.tenantProduct.name ?? 'Goods',
          hsnCode: line.hsnCode,
          quantity: Number(line.quantity),
          uom: variant?.baseUom.code ?? null,
          taxableValue: Number(line.taxableValue),
          cgstAmount: Number(line.cgstAmount),
          sgstAmount: Number(line.sgstAmount),
          igstAmount: Number(line.igstAmount),
          gstPercent: Number(line.gstPercent),
        };
      }),
    });

    if (tenantConfig.sandbox) {
      payload = applySandboxPayloadGstins(payload, { isInterState: transfer.isInterState });
    }

    const sourceGstin = String(payload.fromGstin ?? transfer.sourceGstin ?? settings.gstin ?? '');
    const ctx = this.resolveClientContext(settings, transfer.sourceStateCode, sourceGstin);
    const authToken = await this.ensureAuthToken(tenantId, settings.financeConfig, ctx);
    const result = await this.client.generateEwayBill(ctx, authToken, payload);

    await this.prisma.manufactureStockTransfer.update({
      where: { id: transferId },
      data: { ewayBillNo: result.ewayBillNo },
    });

    return {
      ewayBillNo: result.ewayBillNo,
      validUpto: result.validUpto,
      transferId: transfer.id,
      transferNo: transfer.transferNo,
      mockMode: this.client.isMockMode(),
      sandbox: parseEwayBillConfig(readEwayBillStore(settings.financeConfig).config ?? {}).sandbox,
    };
  }

  async generateForSupplyBill(
    tenantId: string,
    billId: string,
    dto?: GenerateSupplyBillEwayDto,
  ) {
    const settings = await this.requireSettings(tenantId);
    this.assertFeatureAvailable(settings.financeConfig);
    const tenantConfig = parseEwayBillConfig(readEwayBillStore(settings.financeConfig).config ?? {});

    const bill = await this.prisma.manufactureSupplyBill.findFirst({
      where: { id: billId, tenantId },
      include: {
        lines: { orderBy: { sortOrder: 'asc' } },
        gatePass: true,
      },
    });
    if (!bill) throw new NotFoundException('Supply bill not found');
    if (bill.ewayBillNo) {
      return {
        ewayBillNo: bill.ewayBillNo,
        alreadyGenerated: true,
        billId: bill.id,
        billNo: bill.billNo,
        print: await this.buildSupplyBillPrint(tenantId, bill, bill.ewayBillNo),
      };
    }

    const grandTotal = Number(bill.grandTotal);
    if (!isEwayBillRequired(grandTotal)) {
      throw new BadRequestException('E-way bill is only required when consignment value is ₹50,000 or more');
    }

    const vehicleNo = dto?.vehicleNo?.trim() || bill.gatePass?.vehicleNo?.trim();
    if (!vehicleNo) {
      throw new BadRequestException('Vehicle number is required — add on gate pass or enter when generating e-way bill');
    }

    let partner: {
      displayName: string;
      legalName: string;
      gstin: string | null;
      stateCode: string | null;
      addresses: Array<{
        addressLine1: string;
        addressLine2: string | null;
        city: string | null;
        state: string | null;
        pincode: string | null;
      }>;
    } | null = null;
    if (bill.partnerId) {
      partner = await this.prisma.businessPartner.findFirst({
        where: { id: bill.partnerId, tenantId },
        include: { addresses: { where: { isDefault: true }, take: 1 } },
      });
    }

    const warehouse = bill.warehouseId
      ? await this.prisma.warehouse.findFirst({ where: { id: bill.warehouseId, tenantId } })
      : null;

    const sellerGstin = warehouse?.gstin ?? settings.gstin;
    const sellerStateCode = warehouse?.stateCode ?? settings.stateCode ?? stateCodeFromGstin(sellerGstin);
    const buyerGstin = partner?.gstin ?? null;
    const buyerStateCode = partner?.stateCode ?? stateCodeFromGstin(buyerGstin);
    const interstate = isInterState(sellerStateCode, buyerStateCode, sellerGstin, buyerGstin);
    const buyerAddr = partner?.addresses[0];
    const buyerName = partner?.displayName ?? partner?.legalName ?? bill.customerName ?? 'Customer';

    const ewayLines = bill.lines.map((line) => {
      const taxAmount = Number(line.taxAmount);
      const half = interstate ? 0 : taxAmount / 2;
      return {
        productName: line.productName,
        hsnCode: line.hsnCode,
        quantity: Number(line.quantity),
        uom: line.uom,
        taxableValue: Number(line.taxableAmount),
        cgstAmount: interstate ? 0 : half,
        sgstAmount: interstate ? 0 : half,
        igstAmount: interstate ? taxAmount : 0,
        gstPercent: Number(line.gstPercent),
      };
    });

    let payload = buildSupplyBillEwayPayload({
      billNo: bill.billNo,
      gstInvoiceNo: bill.gstInvoiceNo,
      billDate: bill.billDate,
      legalName: settings.legalName ?? settings.businessName,
      sellerGstin,
      sellerStateCode,
      sellerAddress: warehouse?.address ?? settings.address,
      sellerCity: warehouse?.city ?? settings.city,
      sellerState: warehouse?.state ?? settings.state,
      sellerPincode: warehouse?.pincode ?? settings.pincode,
      buyerName,
      buyerGstin,
      buyerStateCode,
      buyerAddress: buyerAddr
        ? [buyerAddr.addressLine1, buyerAddr.addressLine2].filter(Boolean).join(', ')
        : null,
      buyerCity: buyerAddr?.city ?? null,
      buyerState: buyerAddr?.state ?? null,
      buyerPincode: buyerAddr?.pincode ?? null,
      taxableTotal: Number(bill.subtotal),
      taxTotal: Number(bill.taxAmount),
      grandTotal,
      isInterState: interstate,
      vehicleNo,
      lines: ewayLines.filter((line) => line.taxableValue > 0),
    });

    if (tenantConfig.sandbox) {
      payload = applySandboxPayloadGstins(payload, { isInterState: interstate });
    }

    const sourceGstin = String(payload.fromGstin ?? sellerGstin ?? settings.gstin ?? '');
    const ctx = this.resolveClientContext(settings, sellerStateCode, sourceGstin);

    const allowMock =
      dto?.allowMockOnFailure !== false &&
      (this.client.isMockMode() || this.client.isStagingHost() || tenantConfig.sandbox);

    let authToken: string;
    try {
      authToken = await this.ensureAuthToken(tenantId, settings.financeConfig, ctx);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'E-way bill authentication failed';
      if (!allowMock) throw new BadRequestException(message);
      return this.supplyBillPreviewResult(tenantId, bill, message, tenantConfig.sandbox);
    }

    try {
      const result = await this.client.generateEwayBill(ctx, authToken, payload);
      await this.prisma.manufactureSupplyBill.update({
        where: { id: billId },
        data: { ewayBillNo: result.ewayBillNo },
      });
      const updatedBill = { ...bill, ewayBillNo: result.ewayBillNo };
      return {
        ok: true,
        ewayBillNo: result.ewayBillNo,
        validUpto: result.validUpto,
        billId: bill.id,
        billNo: bill.billNo,
        mockMode: this.client.isMockMode(),
        sandbox: tenantConfig.sandbox,
        print: await this.buildSupplyBillPrint(tenantId, updatedBill, result.ewayBillNo, result.validUpto),
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'E-way bill generation failed';
      if (!allowMock) throw new BadRequestException(message);
      return this.supplyBillPreviewResult(tenantId, bill, message, tenantConfig.sandbox);
    }
  }

  private async supplyBillPreviewResult(
    tenantId: string,
    bill: {
      id: string;
      billNo: string;
      billDate: Date;
      gstInvoiceNo: string | null;
      subtotal: { toString(): string } | number;
      taxAmount: { toString(): string } | number;
      grandTotal: { toString(): string } | number;
      customerName: string | null;
      partnerId: string | null;
      warehouseId: string | null;
      lines: Array<{
        productName: string;
        hsnCode: string | null;
        quantity: { toString(): string } | number;
        uom: string | null;
        taxableAmount: { toString(): string } | number;
        taxAmount: { toString(): string } | number;
        gstPercent: { toString(): string } | number;
      }>;
      gatePass?: { vehicleNo?: string | null } | null;
    },
    apiError: string,
    sandbox: boolean,
  ) {
    const suffix = String(Date.now()).slice(-8);
    const previewNo = `99${suffix.padStart(10, '0')}`.slice(0, 12);
    const validUpto = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    await this.prisma.manufactureSupplyBill.update({
      where: { id: bill.id },
      data: { ewayBillNo: previewNo },
    });
    const updatedBill = { ...bill, ewayBillNo: previewNo };
    return {
      ok: false,
      previewOnly: true,
      ewayBillNo: previewNo,
      validUpto,
      billId: bill.id,
      billNo: bill.billNo,
      apiError,
      mockMode: true,
      sandbox,
      message: 'PeriOne returned an error — saved preview e-way number for print testing',
      print: await this.buildSupplyBillPrint(tenantId, updatedBill, previewNo, validUpto, true),
    };
  }

  async getSupplyBillEwayPrint(tenantId: string, billId: string) {
    const bill = await this.prisma.manufactureSupplyBill.findFirst({
      where: { id: billId, tenantId },
      include: { lines: true, gatePass: true },
    });
    if (!bill) throw new NotFoundException('Supply bill not found');
    if (!bill.ewayBillNo) {
      throw new BadRequestException('Generate e-way bill first');
    }
    return this.buildSupplyBillPrint(tenantId, bill, bill.ewayBillNo);
  }

  private async buildSupplyBillPrint(
    tenantId: string,
    bill: {
      billNo: string;
      billDate: Date;
      gstInvoiceNo: string | null;
      subtotal: { toString(): string } | number;
      taxAmount: { toString(): string } | number;
      grandTotal: { toString(): string } | number;
      customerName: string | null;
      partnerId: string | null;
      warehouseId: string | null;
      lines: Array<{
        productName: string;
        hsnCode: string | null;
        quantity: { toString(): string } | number;
        uom: string | null;
        taxableAmount: { toString(): string } | number;
        taxAmount: { toString(): string } | number;
        gstPercent: { toString(): string } | number;
      }>;
      gatePass?: { vehicleNo?: string | null } | null;
    },
    ewayBillNo: string,
    validUpto?: string | null,
    previewOnly = false,
  ) {
    const settings = await this.requireSettings(tenantId);
    let partner: {
      displayName: string;
      legalName: string;
      gstin: string | null;
      stateCode: string | null;
      addresses: Array<{
        addressLine1: string;
        addressLine2: string | null;
        city: string | null;
        state: string | null;
        pincode: string | null;
      }>;
    } | null = null;
    if (bill.partnerId) {
      partner = await this.prisma.businessPartner.findFirst({
        where: { id: bill.partnerId, tenantId },
        include: { addresses: { where: { isDefault: true }, take: 1 } },
      });
    }
    const warehouse = bill.warehouseId
      ? await this.prisma.warehouse.findFirst({ where: { id: bill.warehouseId, tenantId } })
      : null;
    const sellerGstin = warehouse?.gstin ?? settings.gstin ?? '';
    const sellerStateCode = warehouse?.stateCode ?? settings.stateCode ?? stateCodeFromGstin(sellerGstin);
    const buyerGstin = partner?.gstin ?? null;
    const buyerStateCode = partner?.stateCode ?? stateCodeFromGstin(buyerGstin);
    const interstate = isInterState(sellerStateCode, buyerStateCode, sellerGstin, buyerGstin);
    const buyerAddr = partner?.addresses[0];
    const taxTotal = Number(bill.taxAmount);
    const cgstTotal = interstate ? 0 : taxTotal / 2;
    const sgstTotal = interstate ? 0 : taxTotal / 2;
    const igstTotal = interstate ? taxTotal : 0;
    const docDate = `${String(bill.billDate.getDate()).padStart(2, '0')}/${String(bill.billDate.getMonth() + 1).padStart(2, '0')}/${bill.billDate.getFullYear()}`;

    const tenantConfig = parseEwayBillConfig(readEwayBillStore(settings.financeConfig).config ?? {});
    const html = renderEwayBillPrintHtml({
      ewayBillNo,
      validUpto,
      generatedAt: new Date().toISOString(),
      mockMode: previewOnly || this.client.isMockMode(),
      sandbox: tenantConfig.sandbox,
      generatedByGstin: sellerGstin,
      generatedByName: settings.legalName ?? settings.businessName,
      enteredBy: tenantConfig.username ?? this.config.get<string>('EWAYBILL_USERNAME') ?? null,
      legalName: settings.legalName ?? settings.businessName,
      gstin: sellerGstin,
      docNo: bill.gstInvoiceNo ?? bill.billNo,
      docDate,
      docType: bill.gstInvoiceNo ? 'INV' : 'CHL',
      supplyType: 'Outward',
      subSupplyType: 'Supply',
      reasonForTransport: 'Supply',
      vehicleNo: bill.gatePass?.vehicleNo,
      transDistance: 0,
      transMode: 'Road',
      from: {
        name: settings.legalName ?? settings.businessName,
        gstin: sellerGstin,
        address: warehouse?.address ?? settings.address ?? '',
        place: warehouse?.city ?? settings.city ?? '',
        pincode: warehouse?.pincode ?? settings.pincode ?? '',
        stateCode: sellerStateCode ?? '',
      },
      to: {
        name: partner?.displayName ?? partner?.legalName ?? bill.customerName ?? 'Customer',
        gstin: buyerGstin ?? 'URP',
        address: buyerAddr
          ? [buyerAddr.addressLine1, buyerAddr.addressLine2].filter(Boolean).join(', ')
          : '',
        place: buyerAddr?.city ?? '',
        pincode: buyerAddr?.pincode ?? '',
        stateCode: buyerStateCode ?? '',
      },
      lines: bill.lines.map((line) => {
        const gstPercent = Number(line.gstPercent);
        const half = interstate ? 0 : gstPercent / 2;
        return {
          productName: line.productName,
          hsnCode: line.hsnCode,
          quantity: Number(line.quantity),
          uom: line.uom,
          taxableValue: Number(line.taxableAmount),
          cgstRate: half,
          sgstRate: half,
          igstRate: interstate ? gstPercent : 0,
        };
      }),
      totals: {
        taxableTotal: Number(bill.subtotal),
        cgstTotal,
        sgstTotal,
        igstTotal,
        grandTotal: Number(bill.grandTotal),
      },
    });

    return { html, ewayBillNo, layout: 'A4_PORTRAIT' };
  }

  async tryGenerateForDispatch(
    tenantId: string,
    transferId: string,
    dto?: { vehicleNo?: string; transporterName?: string; lrNo?: string },
  ): Promise<string | undefined> {
    const settings = await this.requireSettings(tenantId);
    const tenantConfig = parseEwayBillConfig(readEwayBillStore(settings.financeConfig).config ?? {});
    if (!tenantConfig.enabled || !this.client.isGloballyEnabled()) return undefined;

    const result = await this.generateForStockTransfer(tenantId, transferId, dto);
    return result.ewayBillNo;
  }

  isTenantFeatureEnabled(financeConfig: unknown): boolean {
    if (!this.client.isGloballyEnabled()) return false;
    const tenantConfig = parseEwayBillConfig(readEwayBillStore(financeConfig).config ?? {});
    return tenantConfig.enabled;
  }

  private async ensureAuthToken(
    tenantId: string,
    financeConfig: unknown,
    ctx: EwayBillClientContext,
  ): Promise<string> {
    const store = readEwayBillStore(financeConfig);
    const session = store.session;
    if (
      isEwayBillSessionActive(session) &&
      session?.gstin?.toUpperCase() === ctx.gstin.toUpperCase() &&
      session.username === ctx.username
    ) {
      try {
        return openEwayAuthToken(session, this.sessionSecret());
      } catch {
        // Stale session or secret mismatch — re-authenticate below
      }
    }

    const auth = await this.client.authenticate(ctx);
    const nextFinanceConfig = mergeEwayBillStore(financeConfig, {
      session: sealEwayAuthToken(
        {
          gstin: ctx.gstin,
          username: ctx.username,
          authToken: auth.authToken,
          expiresAt: auth.expiresAt.toISOString(),
          connectedAt: new Date().toISOString(),
          mock: this.client.isMockMode(),
        },
        this.sessionSecret(),
      ),
    });
    await this.prisma.manufactureSettings.update({
      where: { tenantId },
      data: { financeConfig: nextFinanceConfig },
    });
    return auth.authToken;
  }

  private resolveClientContext(
    settings: {
      gstin: string | null;
      email: string | null;
      stateCode: string | null;
      financeConfig: unknown;
    },
    gstStateCode?: string | null,
    gstinOverride?: string | null,
  ): EwayBillClientContext {
    const store = readEwayBillStore(settings.financeConfig);
    const tenantConfig = parseEwayBillConfig(store.config ?? {});
    const email = this.resolveEwayEmail(tenantConfig, settings);

    if (tenantConfig.sandbox) {
      const sandbox = resolveEwaySandboxByGstin(gstinOverride)
        ?? resolveEwaySandboxCredential(gstStateCode ?? settings.stateCode)
        ?? resolveEwaySandboxCredential('29');
      if (!sandbox) throw new BadRequestException('No sandbox credentials for this state');

      return {
        gstin: sandbox.gstin,
        email,
        username:
          tenantConfig.username ??
          this.config.get<string>('EWAYBILL_USERNAME') ??
          sandbox.username,
        password:
          tenantConfig.password ??
          this.config.get<string>('EWAYBILL_PASSWORD') ??
          sandbox.password,
      };
    }

    const gstin = (gstinOverride ?? settings.gstin ?? '').trim().toUpperCase();
    const username = tenantConfig.username ?? this.config.get<string>('EWAYBILL_USERNAME');
    const password = tenantConfig.password ?? this.config.get<string>('EWAYBILL_PASSWORD');
    if (!gstin || !username || !password) {
      throw new BadRequestException(
        'Production e-way bill requires tenant GSTIN and portal username/password in settings',
      );
    }

    return { gstin, email, username, password };
  }

  private assertFeatureAvailable(financeConfig: unknown) {
    if (!this.client.isGloballyEnabled()) {
      throw new ServiceUnavailableException('E-way bill is disabled on this server');
    }
    if (!this.client.isConfigured()) {
      throw new ServiceUnavailableException(
        'E-way bill GSP credentials not configured — set EWAYBILL_CLIENT_ID and EWAYBILL_CLIENT_SECRET',
      );
    }
    const tenantConfig = parseEwayBillConfig(readEwayBillStore(financeConfig).config ?? {});
    if (!tenantConfig.enabled) {
      throw new BadRequestException('Enable e-way bill in manufacturing settings first');
    }
  }

  private statusMessage(tenantConfig: ReturnType<typeof parseEwayBillConfig>): string {
    if (!this.client.isGloballyEnabled()) return 'Disabled on server — set EWAYBILL_ENABLED=true';
    if (!this.client.isConfigured()) {
      return 'Set EWAYBILL_CLIENT_ID / EWAYBILL_CLIENT_SECRET in server .env (or EWAYBILL_MOCK=true for local testing)';
    }
    if (!tenantConfig.enabled) return 'Feature available — enable per tenant to generate e-way bills';
    if (this.client.isMockMode()) return 'Mock mode — generates test e-way numbers without calling PeriOne';
    if (tenantConfig.sandbox) return 'Sandbox mode — uses PeriOne NIC state-wise test GSTINs';
    return 'Live mode — uses tenant GST portal credentials';
  }

  private resolveEwayEmail(
    tenantConfig: ReturnType<typeof parseEwayBillConfig>,
    settings: { email: string | null },
  ): string {
    const serverEmail = this.config.get<string>('EWAYBILL_EMAIL')?.trim();
    if (serverEmail) return serverEmail;
    if (tenantConfig.email) return tenantConfig.email;
    if (settings.email?.trim()) return settings.email.trim();
    return 'sandbox@gumasta.in';
  }

  private sandboxPreviewResponse(
    sample: ReturnType<typeof buildSandboxEwaySample>,
    settings: { legalName: string | null; businessName: string; gstin: string | null },
    apiError: string,
  ) {
    const suffix = String(Date.now()).slice(-8);
    const previewNo = `99${suffix.padStart(10, '0')}`.slice(0, 12);
    const validUpto = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    return {
      ok: false,
      ewayBillNo: previewNo,
      validUpto,
      mockMode: true,
      sandbox: true,
      previewOnly: true,
      apiError,
      docNo: sample.invoice.docNo,
      invoice: sample.invoice,
      ewayPayload: sample.ewayPayload,
      print: this.buildPrintFromSample(sample, settings, previewNo, validUpto, true),
      message:
        'PeriOne staging returned validation errors — showing preview e-way number for print testing',
    };
  }

  private sessionSecret(): string {
    const eway = this.config.get<string>('EWAYBILL_SESSION_SECRET')?.trim();
    const gst = this.config.get<string>('GST_PORTAL_SESSION_SECRET')?.trim();
    // Old hardcoded fallback removed; a key change only forces one e-way portal re-login (handled above).
    return eway || gst || derivedSecret('eway-bill-session');
  }

  private async requireSettings(tenantId: string) {
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    if (!settings) throw new NotFoundException('Manufacturing settings not found');
    return settings;
  }
}
