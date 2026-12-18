import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Prisma } from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CashfreePgLinkClient } from '../cashfree-pos/cashfree-pg-link.client';
import { readCashfreeEnvFromProcess } from '../cashfree-pos/cashfree-env.util';
import { CashfreePgClient } from './cashfree-pg.client';
import { resolveWarehouseOrgContext } from './manufacturing-org-context.util';
import {
  type CashfreePgCredentials,
  deskCollectProvider,
  maskPaymentCollectForApi,
  mergePaymentCollectIntoFinanceConfig,
  readPaymentCollectConfig,
  resolveStoredRazorpay,
  razorpayKeyMode,
  uiCollectProvider,
  type CollectProvider,
  type RazorpayPgCredentials,
} from './manufacturing-payment-collect-config.util';
import {
  RazorpayPgClient,
  readRazorpayEnvFromProcess,
  type RazorpayCredentials,
} from './razorpay-pg.client';
import { qrPngDataUrl } from './manufacturing-hrm-id-card-qr.util';

@Injectable()
export class ManufacturingPaymentCollectService {
  private readonly logger = new Logger(ManufacturingPaymentCollectService.name);
  private readonly cashfree = new CashfreePgClient();
  private readonly linkClient = new CashfreePgLinkClient();
  private readonly razorpay = new RazorpayPgClient();

  constructor(private readonly prisma: PrismaService) {}

  private async requireSettings(tenantId: string) {
    const row = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    if (!row) throw new BadRequestException('Manufacturing settings not found');
    return row;
  }

  resolveCredentials(
    financeConfig: unknown,
    legalEntityId?: string | null,
  ): CashfreePgCredentials {
    const cfg = readPaymentCollectConfig(financeConfig);
    if (cfg.useOneCashfreeForAll && cfg.cashfree?.clientSecret) {
      return cfg.cashfree;
    }
    const leId = legalEntityId?.trim();
    if (leId && cfg.legalEntities?.[leId]?.clientSecret) {
      return cfg.legalEntities[leId]!;
    }
    if (cfg.cashfree?.clientSecret) return cfg.cashfree;
    throw new ServiceUnavailableException(
      'Cashfree PG not configured. Save Client ID and secret under Manufacturing → Settings → Payment gateway.',
    );
  }

  /** Test QR panel: use sandbox test keys when live factory keys are production (Order Pay may be disabled). */
  resolveCredentialsForTestQr(
    financeConfig: unknown,
    legalEntityId?: string | null,
  ): { cred: CashfreePgCredentials; usedSandboxTestKeys: boolean } {
    const cfg = readPaymentCollectConfig(financeConfig);
    const cred = this.resolveCredentials(financeConfig, legalEntityId);
    if (cred.sandbox) {
      return { cred, usedSandboxTestKeys: false };
    }
    const test = cfg.cashfreeSandboxTest;
    if (test?.clientId?.trim() && test.clientSecret?.trim()) {
      return {
        cred: { sandbox: true, clientId: test.clientId.trim(), clientSecret: test.clientSecret.trim() },
        usedSandboxTestKeys: true,
      };
    }
    return { cred, usedSandboxTestKeys: false };
  }

  async getSettings(tenantId: string) {
    const settings = await this.requireSettings(tenantId);
    const config = readPaymentCollectConfig(settings.financeConfig);
    const rzp = this.pickRazorpayForDesk(config);
    return {
      paymentCollect: maskPaymentCollectForApi(config),
      razorpay: rzp
        ? {
            configured: true,
            keyIdPrefix: rzp.keyId.slice(0, 12),
            mode: razorpayKeyMode(rzp.keyId),
          }
        : { configured: false, keyIdPrefix: null, mode: null },
    };
  }

  private pickRazorpayForDesk(config: ReturnType<typeof readPaymentCollectConfig>): RazorpayCredentials | null {
    const stored = resolveStoredRazorpay(config);
    if (stored?.keySecret) return { keyId: stored.keyId, keySecret: stored.keySecret };
    const child = Object.values(config.razorpayLegalEntities ?? {}).find((c) => c.keyId && c.keySecret);
    if (child) return { keyId: child.keyId, keySecret: child.keySecret };
    return readRazorpayEnvFromProcess();
  }

  private async razorpayCredCandidates(tenantId: string): Promise<RazorpayCredentials[]> {
    const settings = await this.requireSettings(tenantId);
    const cfg = readPaymentCollectConfig(settings.financeConfig);
    const out: RazorpayCredentials[] = [];
    const add = (c?: RazorpayPgCredentials | RazorpayCredentials | null) => {
      const keyId = c?.keyId?.trim();
      const keySecret = c?.keySecret?.trim();
      if (!keyId || !keySecret) return;
      if (out.some((x) => x.keyId === keyId)) return;
      out.push({ keyId, keySecret });
    };
    add(cfg.razorpay);
    for (const c of Object.values(cfg.razorpayLegalEntities ?? {})) add(c);
    add(readRazorpayEnvFromProcess());
    return out;
  }

  async resolveRazorpayCredentials(
    tenantId: string,
    legalEntityId?: string | null,
  ): Promise<RazorpayCredentials> {
    const settings = await this.requireSettings(tenantId);
    const cfg = readPaymentCollectConfig(settings.financeConfig);
    const stored = resolveStoredRazorpay(cfg, legalEntityId);
    if (stored?.keySecret) return { keyId: stored.keyId, keySecret: stored.keySecret };
    const env = readRazorpayEnvFromProcess();
    if (env) return env;
    throw new ServiceUnavailableException(
      'Razorpay not configured. Add Key ID and secret under Manufacturing → Settings → Payment gateway.',
    );
  }

  private async withRazorpayCred<T>(
    tenantId: string,
    fn: (cred: RazorpayCredentials) => Promise<T>,
  ): Promise<T> {
    const creds = await this.razorpayCredCandidates(tenantId);
    if (!creds.length) {
      throw new ServiceUnavailableException(
        'Razorpay not configured. Add Key ID and secret under Manufacturing → Settings → Payment gateway.',
      );
    }
    let last: unknown;
    for (const cred of creds) {
      try {
        return await fn(cred);
      } catch (e) {
        last = e;
      }
    }
    if (last instanceof BadRequestException || last instanceof UnauthorizedException) throw last;
    throw last instanceof Error ? last : new BadRequestException('Razorpay request failed');
  }

  /** Branch desk / POS — no secrets; only how UPI should be collected. */
  async getDeskConfig(tenantId: string) {
    const settings = await this.requireSettings(tenantId);
    const config = readPaymentCollectConfig(settings.financeConfig);
    const gatewayOn = config.paymentGatewayEnabled !== false;
    let cashfreeConfigured = false;
    try {
      if (gatewayOn) {
        this.resolveCredentials(settings.financeConfig);
        cashfreeConfigured = true;
      }
    } catch {
      cashfreeConfigured = false;
    }
    const rzp = gatewayOn ? this.pickRazorpayForDesk(config) : null;
    const razorpayConfigured = Boolean(rzp);
    const preferredCollectProvider = deskCollectProvider(
      config,
      razorpayConfigured,
      cashfreeConfigured,
    );
    const useRazorpay = gatewayOn && preferredCollectProvider === 'RAZORPAY';
    const useCashfree = gatewayOn && preferredCollectProvider === 'CASHFREE';
    const razorpayCheckoutEnabled = useRazorpay && razorpayConfigured;
    const upiDynamicQrEnabled =
      (useRazorpay && razorpayConfigured) ||
      (useCashfree && config.upiDynamicQrEnabled !== false && cashfreeConfigured);
    const upiPaymentLinkEnabled =
      useCashfree && config.upiPaymentLinkEnabled !== false && cashfreeConfigured;
    return {
      paymentGatewayEnabled: gatewayOn,
      upiDynamicQrEnabled,
      upiPaymentLinkEnabled,
      cashfreeConfigured,
      razorpayConfigured,
      razorpayCheckoutEnabled,
      razorpayKeyId: rzp?.keyId ?? null,
      razorpayMode: rzp?.keyId.startsWith('rzp_live')
        ? 'live'
        : rzp?.keyId.startsWith('rzp_test')
          ? 'test'
          : null,
      preferredCollectProvider,
      /** Raw tenant toggle (QR allowed when keys exist). */
      upiDynamicQrSetting: gatewayOn && config.upiDynamicQrEnabled !== false,
      upiPaymentLinkSetting: gatewayOn && config.upiPaymentLinkEnabled !== false,
    };
  }

  /** Create order + UPI QR — same path as branch POS test button. */
  private async pingUpiQrFlow(cred: CashfreePgCredentials): Promise<void> {
    const orderId = `mfg_qr_ping_${Date.now()}`;
    const order = await this.cashfree.createOrder(cred, {
      orderId,
      amountInr: 1,
      customerName: 'Gumasta UPI QR check',
    });
    await this.cashfree.createUpiQr(cred, order.paymentSessionId);
  }

  async cashfreeHealth(tenantId: string) {
    const settings = await this.requireSettings(tenantId);
    const cfg = readPaymentCollectConfig(settings.financeConfig);
    const cred = cfg.cashfree;
    if (!cred?.clientId?.trim()) {
      return {
        ok: false,
        configured: false,
        message: 'No default Cashfree PG keys saved',
      };
    }
    if (!cred.clientSecret?.trim()) {
      return {
        ok: false,
        configured: true,
        sandbox: cred.sandbox,
        clientIdPrefix: cred.clientId.slice(0, 8),
        message: 'Client secret missing — re-save secret on Payment gateway settings',
      };
    }
    try {
      const validated = await this.pingCashfreeCredentials(cred);
      let upiQrOk = false;
      let upiQrMessage: string | undefined;
      try {
        await this.pingUpiQrFlow(validated);
        upiQrOk = true;
        upiQrMessage = validated.sandbox
          ? 'Test UPI QR works in sandbox'
          : 'Test UPI QR works in production';
      } catch (qrErr) {
        upiQrMessage =
          qrErr instanceof BadRequestException
            ? String(qrErr.message)
            : 'UPI QR test failed — see Cashfree Order Pay / S2S approval';
        if (!validated.sandbox && cfg.cashfreeSandboxTest?.clientSecret?.trim()) {
          try {
            await this.pingUpiQrFlow({
              sandbox: true,
              clientId: cfg.cashfreeSandboxTest.clientId,
              clientSecret: cfg.cashfreeSandboxTest.clientSecret,
            });
            upiQrOk = true;
            upiQrMessage =
              'Production Order Pay not enabled yet — “Generate test QR” uses your saved sandbox test keys.';
          } catch {
            /* keep production error message */
          }
        }
      }
      return {
        ok: true,
        configured: true,
        sandbox: validated.sandbox,
        clientIdPrefix: validated.clientId.slice(0, 8),
        useOneCashfreeForAll: cfg.useOneCashfreeForAll === true,
        clientSecretConfigured: true,
        upiQrOk,
        upiQrMessage,
        message: validated.sandbox
          ? 'Cashfree sandbox accepted keys'
          : 'Cashfree production accepted keys',
        sandboxCorrected: validated.sandbox !== cred.sandbox,
      };
    } catch (e) {
      const msg = e instanceof BadRequestException ? String(e.message) : 'Cashfree ping failed';
      if (!cred.sandbox) {
        try {
          await this.pingCashfreeCredentials({ ...cred, sandbox: true });
          return {
            ok: false,
            configured: true,
            sandbox: cred.sandbox,
            clientIdPrefix: cred.clientId.slice(0, 8),
            sandboxMismatch: true,
            message:
              'These are Cashfree test keys but Environment is Production. Switch to Sandbox (test) and save again.',
          };
        } catch {
          /* fall through */
        }
      }
      return {
        ok: false,
        configured: true,
        sandbox: cred.sandbox,
        clientIdPrefix: cred.clientId.slice(0, 8),
        message: msg,
      };
    }
  }

  /** Returns credentials that successfully ping Cashfree (may auto-correct sandbox). */
  private async pingCashfreeCredentials(cred: CashfreePgCredentials): Promise<CashfreePgCredentials> {
    if (!cred.clientSecret?.trim()) return cred;
    const orderId = `mfg_key_ping_${Date.now()}`;
    try {
      await this.cashfree.createOrder(cred, {
        orderId,
        amountInr: 1,
        customerName: 'Gumasta key check',
      });
      return cred;
    } catch (first) {
      if (cred.sandbox) throw first;
      const sandboxCred = { ...cred, sandbox: true };
      await this.cashfree.createOrder(sandboxCred, {
        orderId: `mfg_key_ping_sb_${Date.now()}`,
        amountInr: 1,
        customerName: 'Gumasta key check',
      });
      return sandboxCred;
    }
  }

  async updateSettings(
    tenantId: string,
    body: {
      cashfree?: { sandbox?: boolean; clientId?: string; clientSecret?: string };
      cashfreeSandboxTest?: { clientId?: string; clientSecret?: string; clearSecret?: boolean };
      legalEntityId?: string;
      legalEntityCashfree?: { sandbox?: boolean; clientId?: string; clientSecret?: string };
      useOneCashfreeForAll?: boolean;
      razorpay?: { keyId?: string; keySecret?: string; webhookSecret?: string };
      razorpayLegalEntityId?: string;
      legalEntityRazorpay?: { keyId?: string; keySecret?: string; webhookSecret?: string };
      useOneRazorpayForAll?: boolean;
      collectProvider?: CollectProvider;
      upiDynamicQrEnabled?: boolean;
      upiPaymentLinkEnabled?: boolean;
      paymentGatewayEnabled?: boolean;
    },
  ) {
    const settings = await this.requireSettings(tenantId);
    const merged = mergePaymentCollectIntoFinanceConfig(settings.financeConfig, {
      cashfree: body.cashfree,
      cashfreeSandboxTest: body.cashfreeSandboxTest,
      legalEntityId: body.legalEntityId,
      legalEntityCashfree: body.legalEntityCashfree,
      useOneCashfreeForAll: body.useOneCashfreeForAll,
      razorpay: body.razorpay,
      razorpayLegalEntityId: body.razorpayLegalEntityId,
      legalEntityRazorpay: body.legalEntityRazorpay,
      useOneRazorpayForAll: body.useOneRazorpayForAll,
      collectProvider: body.collectProvider,
      upiDynamicQrEnabled: body.upiDynamicQrEnabled,
      upiPaymentLinkEnabled: body.upiPaymentLinkEnabled,
      paymentGatewayEnabled: body.paymentGatewayEnabled,
    });
    const nextCfg = readPaymentCollectConfig(merged);
    let financeToSave = merged;
    if (body.cashfree?.clientId || body.cashfree?.clientSecret || body.cashfree?.sandbox !== undefined) {
      if (nextCfg.cashfree) {
        const validated = await this.pingCashfreeCredentials(nextCfg.cashfree);
        if (validated.sandbox !== nextCfg.cashfree.sandbox) {
          financeToSave = mergePaymentCollectIntoFinanceConfig(financeToSave, {
            cashfree: { sandbox: true },
          });
        }
      }
    }
    if (body.cashfreeSandboxTest?.clientId || body.cashfreeSandboxTest?.clientSecret) {
      const testCred = readPaymentCollectConfig(financeToSave).cashfreeSandboxTest;
      if (testCred?.clientSecret) {
        await this.pingCashfreeCredentials({ ...testCred, sandbox: true });
      }
    }
    if (body.legalEntityId && body.legalEntityCashfree) {
      const leCfg = readPaymentCollectConfig(financeToSave);
      const leCred = leCfg.legalEntities?.[body.legalEntityId];
      if (leCred) {
        const validated = await this.pingCashfreeCredentials(leCred);
        if (validated.sandbox !== leCred.sandbox) {
          financeToSave = mergePaymentCollectIntoFinanceConfig(financeToSave, {
            legalEntityId: body.legalEntityId,
            legalEntityCashfree: { sandbox: true },
          });
        }
      }
    }
    await this.prisma.manufactureSettings.update({
      where: { tenantId },
      data: { financeConfig: financeToSave as Prisma.InputJsonValue },
    });
    return this.getSettings(tenantId);
  }

  private async legalEntityForRetailBranch(tenantId: string, retailBranchId: string) {
    const rb = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: retailBranchId, tenantId, status: 'ACTIVE' },
      select: { warehouseId: true },
    });
    if (!rb?.warehouseId) return null;
    const org = await resolveWarehouseOrgContext(this.prisma, tenantId, rb.warehouseId);
    return org?.legalEntityId ?? null;
  }

  async createRetailUpiQr(
    tenantId: string,
    opts: {
      retailBranchId: string;
      amountInr: number;
      customerPhone?: string;
      customerName?: string;
    },
  ) {
    const settings = await this.requireSettings(tenantId);
    const config = readPaymentCollectConfig(settings.financeConfig);
    if (config.upiDynamicQrEnabled === false) {
      throw new BadRequestException(
        'Dynamic UPI QR is turned off for this company. Collect UPI manually and enter the transaction reference on the payment screen.',
      );
    }
    const legalEntityId = await this.legalEntityForRetailBranch(tenantId, opts.retailBranchId);
    const cred = this.resolveCredentials(settings.financeConfig, legalEntityId);
    const amount = Math.round(opts.amountInr * 100) / 100;
    if (amount < 1) throw new BadRequestException('Amount must be at least ₹1');

    const orderId = `mfg_rb_${opts.retailBranchId.replace(/-/g, '').slice(0, 8)}_${Date.now()}`;
    const order = await this.cashfree.createOrder(cred, {
      orderId,
      amountInr: amount,
      customerPhone: opts.customerPhone,
      customerName: opts.customerName,
    });
    const qr = await this.cashfree.createUpiQr(cred, order.paymentSessionId);

    return {
      sandbox: cred.sandbox,
      legalEntityId,
      orderId: order.orderId,
      cfOrderId: order.cfOrderId,
      paymentSessionId: order.paymentSessionId,
      amountInr: order.orderAmount,
      qrBase64: qr.qrBase64,
      qrUrl: qr.qrUrl,
      cfPaymentId: qr.cfPaymentId,
      paymentStatus: qr.paymentStatus,
      collectMode: 'upi_qrcode',
      customerHint: cred.sandbox
        ? 'Sandbox: customer scans with PhonePe/GPay camera (not tap on this screen). Test mode may open Cashfree simulator in browser — use Production PG for real UPI.'
        : 'Customer scans this QR with PhonePe / GPay / any UPI app. Do not tap the QR on the billing phone.',
    };
  }

  async getCashfreeOrderStatus(
    tenantId: string,
    orderId: string,
    legalEntityId?: string | null,
  ) {
    const settings = await this.requireSettings(tenantId);
    const cred = this.resolveCredentials(settings.financeConfig, legalEntityId);
    const order = await this.cashfree.fetchOrder(cred, orderId);
    const paid = order.orderStatus.toUpperCase() === 'PAID';
    return {
      orderId: order.orderId,
      orderStatus: order.orderStatus,
      orderAmount: order.orderAmount,
      paid,
    };
  }

  async verifyOrderPaid(
    tenantId: string,
    orderId: string,
    expectedAmountInr: number,
    legalEntityId?: string | null,
  ) {
    const status = await this.getCashfreeOrderStatus(tenantId, orderId, legalEntityId);
    if (!status.paid) {
      throw new BadRequestException(
        `Cashfree order is not paid yet (status: ${status.orderStatus || 'unknown'})`,
      );
    }
    const expected = Math.round(expectedAmountInr * 100) / 100;
    const got = Math.round(status.orderAmount * 100) / 100;
    if (Math.abs(got - expected) > 0.02) {
      throw new BadRequestException(`Cashfree order amount ₹${got} does not match bill ₹${expected}`);
    }
    return status;
  }

  async createRazorpayOrder(
    tenantId: string,
    opts: {
      retailBranchId: string;
      amountInr: number;
      customerName?: string;
      customerMobile?: string;
    },
  ) {
    const desk = await this.getDeskConfig(tenantId);
    if (desk.paymentGatewayEnabled === false) {
      throw new BadRequestException('Payment gateway is disabled for this company');
    }
    const legalEntityId = await this.legalEntityForRetailBranch(tenantId, opts.retailBranchId);
    const cred = await this.resolveRazorpayCredentials(tenantId, legalEntityId);
    const amountInr = Math.round(opts.amountInr * 100) / 100;
    const amountPaise = Math.round(amountInr * 100);
    if (!Number.isFinite(amountPaise) || amountPaise < 100) {
      throw new BadRequestException('Amount must be at least ₹1 (100 paise)');
    }

    const receipt = `mfg_${opts.retailBranchId.replace(/-/g, '').slice(0, 8)}_${Date.now()}`
      .slice(0, 40);

    let order;
    try {
      order = await this.razorpay.createOrder(cred, {
        amountPaise,
        currency: 'INR',
        receipt,
        notes: {
          tenantId,
          retailBranchId: opts.retailBranchId,
          customerName: (opts.customerName ?? '').slice(0, 80),
        },
      });
    } catch (e) {
      if (e instanceof UnauthorizedException || e instanceof BadRequestException) throw e;
      this.logger.error(`Razorpay create order failed: ${e instanceof Error ? e.message : String(e)}`);
      throw new BadRequestException('Failed to create Razorpay order');
    }

    const notes = {
      tenantId,
      retailBranchId: opts.retailBranchId,
      razorpayOrderId: order.id,
      ...(legalEntityId ? { legalEntityId } : {}),
    };

    let qrImageUrl: string | null = null;
    let qrUrl: string | null = null;
    let paymentLinkId: string | null = null;
    let qrId: string | null = null;
    let qrCollectMode: 'upi_qr' | 'payment_link' = 'payment_link';
    let qrUpiPayload: string | null = null;

    const upiQr = await this.razorpay.createUpiQr(cred, {
      amountPaise,
      name: 'Gumasta POS',
      description: receipt,
      notes,
    });
    if (upiQr?.id && upiQr.imageUrl) {
      qrId = upiQr.id;
      qrImageUrl = upiQr.imageUrl;
      qrUrl = upiQr.upiQr ?? null;
      qrUpiPayload = upiQr.upiQr ?? null;
      qrCollectMode = 'upi_qr';
    } else {
      this.logger.warn(
        'Razorpay UPI QR not available — enable QR Codes on the Razorpay account or check API keys. Falling back to payment link (scan may open browser).',
      );
      try {
        const link = await this.razorpay.createPaymentLink(cred, {
          amountPaise,
          description: `Branch UPI · ₹${amountInr.toFixed(2)}`,
          customerName: opts.customerName,
          customerMobile: opts.customerMobile,
          notes,
        });
        if (link?.shortUrl) {
          paymentLinkId = link.id;
          qrUrl = link.shortUrl;
          qrCollectMode = 'payment_link';
          try {
            qrImageUrl = await qrPngDataUrl(link.shortUrl, 512);
          } catch {
            qrImageUrl = null;
          }
        }
      } catch (e) {
        this.logger.warn(
          `Razorpay payment link failed: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    }

    if (!qrImageUrl && !qrUrl) {
      throw new BadRequestException(
        'Could not create Razorpay UPI QR. Enable QR Codes in Razorpay Dashboard → Products, then try again.',
      );
    }

    return {
      orderId: order.id,
      amount: order.amount,
      amountInr,
      currency: order.currency,
      keyId: cred.keyId,
      mode: cred.keyId.startsWith('rzp_live') ? 'live' : 'test',
      qrId,
      qrImageUrl,
      qrUrl,
      paymentLinkId,
      qrCollectMode,
      qrUpiPayload,
    };
  }

  async verifyRazorpayCheckout(
    tenantId: string,
    dto: {
      razorpayOrderId?: string;
      razorpayPaymentId?: string;
      razorpaySignature?: string;
    },
  ) {
    const orderId = dto.razorpayOrderId?.trim();
    const paymentId = dto.razorpayPaymentId?.trim();
    const signature = dto.razorpaySignature?.trim();
    if (!orderId || !paymentId || !signature) {
      throw new BadRequestException('razorpay_order_id, razorpay_payment_id and razorpay_signature are required');
    }
    const creds = await this.razorpayCredCandidates(tenantId);
    const cred = creds.find((c) =>
      this.razorpay.verifyCheckoutSignature(c.keySecret, orderId, paymentId, signature),
    );
    if (!cred) {
      throw new BadRequestException('Invalid payment signature');
    }
    await this.assertRazorpayPaymentMatches(tenantId, cred, {
      orderId,
      paymentId,
    });
    return { success: true, razorpayOrderId: orderId, razorpayPaymentId: paymentId };
  }

  async getRazorpayOrderStatus(
    tenantId: string,
    orderId: string,
    paymentLinkId?: string,
    qrId?: string,
  ) {
    return this.withRazorpayCred(tenantId, async (cred) => {
      const orderIdTrim = orderId.trim();

      const assertTenant = (notes?: Record<string, string>) => {
        if (notes?.tenantId && notes.tenantId !== tenantId) {
          throw new BadRequestException('Razorpay order does not belong to this company');
        }
      };

      /** UPI QR: QR status updates before order.status → check QR first when we have qrId. */
      const qrCodeId = qrId?.trim();
      if (qrCodeId) {
        const qr = await this.razorpay.fetchQrCode(cred, qrCodeId);
        if (qr.paymentsCountReceived > 0) {
          const paymentId = await this.razorpay.resolveQrPaymentId(cred, qrCodeId);
          const order = await this.razorpay.fetchOrder(cred, orderIdTrim);
          assertTenant(order.notes);
          return {
            orderId: order.id,
            orderStatus: 'paid',
            amountPaise: order.amount,
            paid: true,
            paymentId,
            qrId: qr.id,
            qrStatus: qr.status,
          };
        }
      }

      const linkId = paymentLinkId?.trim();
      if (linkId) {
        const link = await this.razorpay.fetchPaymentLink(cred, linkId);
        const paid = link.status.toLowerCase() === 'paid';
        let paymentId = link.paymentId ?? null;
        const order = await this.razorpay.fetchOrder(cred, orderIdTrim);
        assertTenant(order.notes);
        if (paid && !paymentId && link.orderId) {
          const linkPayments = await this.razorpay.listOrderPayments(cred, link.orderId);
          paymentId = linkPayments.find((p) => p.captured)?.id ?? linkPayments[0]?.id ?? null;
        }
        return {
          orderId: order.id,
          orderStatus: paid ? 'paid' : order.status,
          amountPaise: order.amount,
          paid,
          paymentId,
          paymentLinkId: link.id,
          paymentLinkStatus: link.status,
        };
      }

      const order = await this.razorpay.fetchOrder(cred, orderIdTrim);
      assertTenant(order.notes);

      if (order.status === 'paid') {
        const payments = await this.razorpay.listOrderPayments(cred, orderIdTrim);
        const captured = payments.find((p) => p.captured) ?? payments[0];
        return {
          orderId: order.id,
          orderStatus: order.status,
          amountPaise: order.amount,
          paid: true,
          paymentId: captured?.id ?? null,
        };
      }

      const payments = await this.razorpay.listOrderPayments(cred, orderIdTrim);
      const captured = payments.find((p) => p.captured);
      if (captured) {
        return {
          orderId: order.id,
          orderStatus: order.status,
          amountPaise: order.amount,
          paid: true,
          paymentId: captured.id,
        };
      }

      const resolvedQrId =
        qrCodeId ??
        (await this.razorpay.findQrCodeForOrder(cred, orderIdTrim).catch(() => null));
      if (resolvedQrId) {
        const qr = await this.razorpay.fetchQrCode(cred, resolvedQrId);
        if (qr.paymentsCountReceived > 0) {
          const paymentId = await this.razorpay.resolveQrPaymentId(cred, resolvedQrId);
          return {
            orderId: order.id,
            orderStatus: 'paid',
            amountPaise: order.amount,
            paid: true,
            paymentId,
            qrId: qr.id,
            qrStatus: qr.status,
          };
        }
      }

      return {
        orderId: order.id,
        orderStatus: order.status,
        amountPaise: order.amount,
        paid: false,
        paymentId: null,
      };
    });
  }

  async verifyRazorpayPaidForSale(
    tenantId: string,
    dto: {
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature?: string | null;
      expectedAmountInr: number;
    },
  ) {
    const creds = await this.razorpayCredCandidates(tenantId);
    if (!creds.length) {
      throw new ServiceUnavailableException(
        'Razorpay not configured. Add Key ID and secret under Manufacturing → Settings → Payment gateway.',
      );
    }
    const orderId = dto.razorpayOrderId.trim();
    const paymentId = dto.razorpayPaymentId.trim();
    const signature = dto.razorpaySignature?.trim();
    let cred = creds[0]!;
    if (signature) {
      const matched = creds.find((c) =>
        this.razorpay.verifyCheckoutSignature(c.keySecret, orderId, paymentId, signature),
      );
      if (!matched) {
        throw new BadRequestException('Invalid Razorpay payment signature');
      }
      cred = matched;
    }
    await this.assertRazorpayPaymentMatches(tenantId, cred, {
      orderId,
      paymentId,
      expectedAmountInr: dto.expectedAmountInr,
    });
  }

  private async assertRazorpayPaymentMatches(
    tenantId: string,
    cred: RazorpayCredentials,
    opts: { orderId: string; paymentId: string; expectedAmountInr?: number },
  ) {
    const replay = await this.prisma.manufactureSupplyBillPayment.findFirst({
      where: { tenantId, transactionRef: opts.paymentId },
      select: { id: true },
    });
    if (replay) {
      throw new BadRequestException('This Razorpay payment was already used on a bill');
    }
    const order = await this.razorpay.fetchOrder(cred, opts.orderId);
    if (order.notes?.tenantId && order.notes.tenantId !== tenantId) {
      throw new BadRequestException('Razorpay order does not belong to this company');
    }
    const payment = await this.razorpay.fetchPayment(cred, opts.paymentId);
    if (
      payment.orderId &&
      payment.orderId !== opts.orderId &&
      Math.abs(payment.amount - (opts.expectedAmountInr != null ? Math.round(opts.expectedAmountInr * 100) : payment.amount)) > 2
    ) {
      throw new BadRequestException('Razorpay payment does not belong to this order');
    }
    const paidStatus = payment.status.toLowerCase();
    if (!payment.captured && paidStatus !== 'authorized' && paidStatus !== 'captured') {
      throw new BadRequestException(`Razorpay payment is not captured (status: ${payment.status})`);
    }
    if (opts.expectedAmountInr != null) {
      const expectedPaise = Math.round(opts.expectedAmountInr * 100);
      if (Math.abs(payment.amount - expectedPaise) > 2) {
        throw new BadRequestException(
          `Razorpay amount ₹${(payment.amount / 100).toFixed(2)} does not match bill ₹${opts.expectedAmountInr}`,
        );
      }
    }
  }

  async testCashfreeUpiQr(
    tenantId: string,
    opts: { amountInr?: number; legalEntityId?: string },
  ) {
    const settings = await this.requireSettings(tenantId);
    const cfg = readPaymentCollectConfig(settings.financeConfig);
    const { cred, usedSandboxTestKeys } = this.resolveCredentialsForTestQr(
      settings.financeConfig,
      opts.legalEntityId,
    );
    if (!cred.sandbox && !usedSandboxTestKeys) {
      const hasSandboxTest =
        Boolean(cfg.cashfreeSandboxTest?.clientId?.trim()) &&
        Boolean(cfg.cashfreeSandboxTest?.clientSecret?.trim());
      if (!hasSandboxTest) {
        throw new BadRequestException(
          'Production Order Pay is not enabled on Cashfree yet. Scroll to “Sandbox keys (test QR only)”, paste Developers → Test API Keys (Client ID + secret), click Save sandbox test keys, then Generate test QR again.',
        );
      }
    }
    const amount = opts.amountInr ?? 1;
    const orderId = `mfg_test_${tenantId.slice(0, 8)}_${Date.now()}`;

    const order = await this.cashfree.createOrder(cred, {
      orderId,
      amountInr: amount,
      customerName: 'Gumasta test',
    });
    const qr = await this.cashfree.createUpiQr(cred, order.paymentSessionId);

    return {
      sandbox: cred.sandbox,
      usedSandboxTestKeys,
      orderId: order.orderId,
      cfOrderId: order.cfOrderId,
      paymentSessionId: order.paymentSessionId,
      amountInr: order.orderAmount,
      qrBase64: qr.qrBase64,
      qrUrl: qr.qrUrl,
      cfPaymentId: qr.cfPaymentId,
      paymentStatus: qr.paymentStatus,
      hint: usedSandboxTestKeys
        ? 'Used sandbox test keys (live production keys unchanged). Scan with any UPI app in Cashfree sandbox.'
        : cred.sandbox
          ? 'Scan with any UPI app in sandbox. Check payment status in Cashfree dashboard or PG Get Payments API.'
          : 'Production QR — customer scans with PhonePe / GPay.',
    };
  }

  /** Test keys from the form (or saved secret when secret omitted) — does not persist. */
  async probeCashfreeKeys(
    tenantId: string,
    input: {
      target: 'default' | 'sandboxTest';
      clientId?: string;
      clientSecret?: string;
      sandbox?: boolean;
      testUpiQr?: boolean;
      /** When default Environment is Production, probe can use unsaved sandbox test fields from the form. */
      sandboxTestClientId?: string;
      sandboxTestClientSecret?: string;
    },
  ) {
    const settings = await this.requireSettings(tenantId);
    const cfg = readPaymentCollectConfig(settings.financeConfig);

    const resolveSecret = (
      typed: string | undefined,
      saved: string | undefined,
      label: string,
    ) => {
      const s = typed?.trim() || saved?.trim() || '';
      if (!s) {
        throw new BadRequestException(`${label}: paste the secret (or save it first, then test without re-pasting).`);
      }
      return s;
    };

    let cred: CashfreePgCredentials;
    let usedSandboxTestKeys = false;
    if (input.target === 'sandboxTest') {
      const saved = cfg.cashfreeSandboxTest;
      const clientId = input.clientId?.trim() || saved?.clientId?.trim() || '';
      if (!clientId) throw new BadRequestException('Sandbox Client ID is required');
      cred = {
        sandbox: true,
        clientId,
        clientSecret: resolveSecret(input.clientSecret, saved?.clientSecret, 'Sandbox secret'),
      };
    } else {
      const saved = cfg.cashfree;
      const clientId = input.clientId?.trim() || saved?.clientId?.trim() || '';
      if (!clientId) throw new BadRequestException('Client ID is required');
      const envSandbox = input.sandbox ?? saved?.sandbox ?? true;
      const defaultSecret = resolveSecret(
        input.clientSecret,
        saved?.clientSecret,
        'Client secret',
      );

      if (!envSandbox) {
        const test = cfg.cashfreeSandboxTest;
        const testId =
          input.sandboxTestClientId?.trim() ||
          test?.clientId?.trim() ||
          '';
        if (testId) {
          cred = {
            sandbox: true,
            clientId: testId,
            clientSecret: resolveSecret(
              input.sandboxTestClientSecret,
              test?.clientSecret,
              'Sandbox test secret',
            ),
          };
          usedSandboxTestKeys = true;
        } else {
          cred = { sandbox: false, clientId, clientSecret: defaultSecret };
        }
      } else {
        cred = { sandbox: true, clientId, clientSecret: defaultSecret };
      }
    }

    try {
      const validated = await this.pingCashfreeCredentials(
        cred.sandbox ? { ...cred, sandbox: true } : cred,
      );
      let upiQrOk = false;
      let upiQrMessage: string | undefined;
      if (input.testUpiQr !== false) {
        try {
          await this.pingUpiQrFlow(validated);
          upiQrOk = true;
          upiQrMessage = 'UPI test QR works with these keys';
        } catch (qrErr) {
          upiQrOk = false;
          upiQrMessage =
            qrErr instanceof BadRequestException
              ? String(qrErr.message)
              : 'UPI QR test failed';
        }
      }
      return {
        ok: true,
        sandbox: validated.sandbox,
        clientIdPrefix: validated.clientId.slice(0, 8),
        usedSandboxTestKeys,
        message: usedSandboxTestKeys
          ? 'Cashfree accepted sandbox test keys (Production default unchanged — no live charge)'
          : validated.sandbox
            ? 'Cashfree accepted these keys (sandbox)'
            : 'Cashfree accepted these keys (production)',
        upiQrOk,
        upiQrMessage: usedSandboxTestKeys
          ? upiQrOk
            ? 'UPI test QR works with sandbox test keys'
            : upiQrMessage
          : upiQrMessage,
      };
    } catch (e) {
      const message = e instanceof BadRequestException ? String(e.message) : 'Cashfree test failed';
      return { ok: false, message };
    }
  }

  private webhookNotifyUrl(): string {
    const base = readCashfreeEnvFromProcess()?.publicBaseUrl ?? 'https://api.gumasta.amoghnya.in';
    return `${base}/webhooks/cashfree`;
  }

  /** Production POS path: Cashfree payment link (no S2S Order Pay). Uses cashfree-pg-compatible /links API. */
  async testCashfreePaymentLink(
    tenantId: string,
    opts: { amountInr?: number; legalEntityId?: string },
  ) {
    const settings = await this.requireSettings(tenantId);
    const { cred, usedSandboxTestKeys } = this.resolveCredentialsForTestQr(
      settings.financeConfig,
      opts.legalEntityId,
    );
    const amount = Math.round((opts.amountInr ?? 1) * 100) / 100;
    if (amount < 1) throw new BadRequestException('Amount must be at least ₹1');

    const linkId = `MFG_TEST_${tenantId.slice(0, 8)}_${Date.now()}`;
    const link = await this.linkClient.createPaymentLink(cred, {
      linkId,
      amountInr: amount,
      customerName: 'Gumasta test',
      notifyUrl: this.webhookNotifyUrl(),
      linkPurpose: 'Payment gateway settings test',
    });

    return {
      path: 'payment_link' as const,
      sandbox: cred.sandbox,
      usedSandboxTestKeys,
      amountInr: amount,
      linkId: link.linkId,
      linkUrl: link.linkUrl,
      linkQrBase64: link.linkQrBase64,
      notifyUrl: this.webhookNotifyUrl(),
      hint: usedSandboxTestKeys
        ? 'Sandbox test keys — scan QR or open link; webhook hits your API when paid.'
        : cred.sandbox
          ? 'Sandbox payment link — register webhook URL in Cashfree dashboard for auto-confirm tests.'
          : 'Production payment link — this is the path branch mobile uses when S2S QR is off.',
    };
  }

  /**
   * Calls production path (payment link), S2S QR path, and reports manual fallback — same logic as branch desk.
   */
  async testDeskCollectionPaths(
    tenantId: string,
    opts: { amountInr?: number; legalEntityId?: string },
  ) {
    const desk = await this.getDeskConfig(tenantId);
    const settings = await this.requireSettings(tenantId);
    const { cred, usedSandboxTestKeys } = this.resolveCredentialsForTestQr(
      settings.financeConfig,
      opts.legalEntityId,
    );

    let paymentLink: {
      ok: boolean;
      message: string;
      linkUrl?: string;
      linkQrBase64?: string | null;
      linkId?: string;
    };
    try {
      const t = await this.testCashfreePaymentLink(tenantId, opts);
      paymentLink = {
        ok: true,
        message: 'Payment link OK — use this on live production when Order Pay / S2S is blocked.',
        linkUrl: t.linkUrl,
        linkQrBase64: t.linkQrBase64,
        linkId: t.linkId,
      };
    } catch (e) {
      paymentLink = {
        ok: false,
        message: e instanceof BadRequestException ? String(e.message) : 'Payment link test failed',
      };
    }

    let dynamicQr: { ok: boolean; message: string };
    try {
      await this.pingUpiQrFlow(cred);
      dynamicQr = {
        ok: true,
        message: usedSandboxTestKeys
          ? 'S2S UPI QR works with sandbox test keys'
          : cred.sandbox
            ? 'S2S UPI QR works in sandbox'
            : 'S2S UPI QR works in production',
      };
    } catch (e) {
      dynamicQr = {
        ok: false,
        message:
          e instanceof BadRequestException
            ? String(e.message)
            : 'S2S UPI QR failed — expected on production until Cashfree enables Order Pay',
      };
    }

    const effectivePath: 'payment_link' | 'dynamic_qr' | 'manual_fallback' =
      desk.upiPaymentLinkEnabled && paymentLink.ok
        ? 'payment_link'
        : desk.upiDynamicQrEnabled && dynamicQr.ok
          ? 'dynamic_qr'
          : 'manual_fallback';

    return {
      desk,
      sandbox: cred.sandbox,
      usedSandboxTestKeys,
      paymentLink,
      dynamicQr,
      effectivePath,
      fallbackManual: {
        ok: true,
        message:
          'Manual UPI: staff uses “Paid via other UPI” or screenshot proof; payment stays pending until Sales approval.',
      },
    };
  }

  private mapPgHealth(s?: string): 'ok' | 'warn' | 'bad' | 'muted' {
    if (s === 'ok') return 'ok';
    if (s === 'bad') return 'bad';
    if (s === 'warn') return 'warn';
    return 'muted';
  }

  private formatWebhookLastHit(iso?: string): string | undefined {
    if (!iso) return undefined;
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return undefined;
    const min = Math.round((Date.now() - t) / 60_000);
    if (min < 1) return 'just now';
    if (min < 60) return `${min} min ago`;
    const h = Math.round(min / 60);
    if (h < 48) return `${h} h ago`;
    return new Date(t).toLocaleDateString('en-IN');
  }

  /** Settings page — PgSettings view (no secrets). */
  async getPgUiSettings(tenantId: string) {
    const settings = await this.requireSettings(tenantId);
    const cfg = readPaymentCollectConfig(settings.financeConfig);
    const cf = cfg.cashfree;
    const sb = cfg.cashfreeSandboxTest;
    const health = await this.cashfreeHealth(tenantId);
    const prodId = cf?.clientId?.trim() ?? '';
    const sbId = sb?.clientId?.trim() ?? '';
    const entities = await this.prisma.legalEntity.findMany({
      where: { tenantId, status: 'ACTIVE' },
      select: { id: true, legalName: true },
      orderBy: { legalName: 'asc' },
    });
    const leKeys = cfg.legalEntities ?? {};
    const gatewayOn = cfg.paymentGatewayEnabled !== false;
    const rzpDesk = this.pickRazorpayForDesk(cfg);
    let cashfreeConfigured = false;
    try {
      if (gatewayOn) {
        this.resolveCredentials(settings.financeConfig);
        cashfreeConfigured = true;
      }
    } catch {
      cashfreeConfigured = Boolean(prodId);
    }
    return {
      provider: this.pgUiProvider(cfg, Boolean(rzpDesk), cashfreeConfigured),
      activeEnv: cf && cf.sandbox === false ? ('production' as const) : ('sandbox' as const),
      oneAccountForAll: cfg.useOneCashfreeForAll !== false,
      paymentGatewayEnabled: gatewayOn,
      methods: {
        payment_link: gatewayOn && cfg.upiPaymentLinkEnabled !== false,
        dynamic_qr: gatewayOn && cfg.upiDynamicQrEnabled !== false,
        manual_upi: cfg.manualUpiEnabled !== false,
      },
      production: {
        clientId: prodId,
        secretStored: Boolean(cf?.clientSecret?.trim()),
        status: this.mapPgHealth(
          cfg.keyVerifyStatus?.production ??
            (health.ok ? 'ok' : cf?.clientSecret ? 'warn' : 'muted'),
        ),
      },
      sandbox: {
        clientId: sbId,
        secretStored: Boolean(sb?.clientSecret?.trim()),
        status: this.mapPgHealth(cfg.keyVerifyStatus?.sandbox ?? (sbId ? 'warn' : 'muted')),
      },
      webhookUrl: this.webhookNotifyUrl(),
      webhookLastHit: this.formatWebhookLastHit(cfg.webhookLastHitAt),
      s2sApproved: cfg.s2sApproved === true,
      companies: entities.map((e: { id: string; legalName: string }) => ({
        id: e.id,
        name: e.legalName,
        hasOwnKeys: Boolean(leKeys[e.id]?.clientId),
      })),
      razorpay: this.pgUiRazorpayView(cfg, entities),
    };
  }

  private pgUiProvider(
    cfg: ReturnType<typeof readPaymentCollectConfig>,
    razorpayConfigured: boolean,
    cashfreeConfigured: boolean,
  ): 'razorpay' | 'cashfree' | 'manual' {
    if (cfg.collectProvider) {
      return uiCollectProvider(cfg, razorpayConfigured, cashfreeConfigured);
    }
    if (cfg.paymentGatewayEnabled === false) return 'manual';
    return 'razorpay';
  }

  private razorpayWebhookUrl(): string {
    const base = readCashfreeEnvFromProcess()?.publicBaseUrl ?? 'https://api.gumasta.amoghnya.in';
    return `${base.replace(/\/$/, '')}/webhooks/razorpay`;
  }

  private pgUiRazorpayView(
    cfg: ReturnType<typeof readPaymentCollectConfig>,
    entities: Array<{ id: string; legalName: string }>,
  ) {
    const factory = cfg.razorpay;
    const env = readRazorpayEnvFromProcess();
    const desk = this.pickRazorpayForDesk(cfg);
    const rzpLe = cfg.razorpayLegalEntities ?? {};
    return {
      configured: Boolean(desk),
      keyId: factory?.keyId ?? '',
      secretStored: Boolean(factory?.keySecret?.trim()),
      webhookSecretStored: Boolean(factory?.webhookSecret?.trim()),
      mode: desk ? razorpayKeyMode(desk.keyId) : null,
      source: factory?.keySecret ? 'factory' : env ? 'env' : null,
      oneAccountForAll: cfg.useOneRazorpayForAll !== false,
      webhookUrl: this.razorpayWebhookUrl(),
      companies: entities.map((e) => ({
        id: e.id,
        name: e.legalName,
        hasOwnKeys: Boolean(rzpLe[e.id]?.keyId && rzpLe[e.id]?.keySecret),
        keyId: rzpLe[e.id]?.keyId ?? '',
      })),
    };
  }

  private assertRazorpayKeyId(keyId: string) {
    if (!keyId.startsWith('rzp_test_') && !keyId.startsWith('rzp_live_')) {
      throw new BadRequestException('Razorpay Key ID must start with rzp_test_ or rzp_live_');
    }
  }

  async putPgUiRazorpayKeys(
    tenantId: string,
    body: { keyId: string; keySecret?: string; webhookSecret?: string; companyId?: string },
  ) {
    const keyId = body.keyId?.trim() ?? '';
    if (!keyId) throw new BadRequestException('Razorpay Key ID is required');
    this.assertRazorpayKeyId(keyId);
    const settings = await this.requireSettings(tenantId);
    const cfg = readPaymentCollectConfig(settings.financeConfig);
    const companyId = body.companyId?.trim();
    const existing = companyId ? cfg.razorpayLegalEntities?.[companyId] : cfg.razorpay;
    const secret = body.keySecret?.trim() || existing?.keySecret || '';
    if (!secret) {
      throw new BadRequestException('Razorpay Key Secret is required the first time you save');
    }
    await this.razorpay.ping({ keyId, keySecret: secret });
    return this.updateSettings(tenantId, {
      collectProvider: 'RAZORPAY',
      paymentGatewayEnabled: true,
      ...(companyId
        ? {
            useOneRazorpayForAll: false,
            razorpayLegalEntityId: companyId,
            legalEntityRazorpay: {
              keyId,
              keySecret: body.keySecret?.trim() || undefined,
              webhookSecret: body.webhookSecret?.trim() || undefined,
            },
          }
        : {
            razorpay: {
              keyId,
              keySecret: body.keySecret?.trim() || undefined,
              webhookSecret: body.webhookSecret?.trim() || undefined,
            },
          }),
    });
  }

  async verifyPgUiRazorpayKeys(tenantId: string, companyId?: string) {
    const settings = await this.requireSettings(tenantId);
    const cfg = readPaymentCollectConfig(settings.financeConfig);
    const stored = companyId?.trim()
      ? cfg.razorpayLegalEntities?.[companyId.trim()]
      : resolveStoredRazorpay(cfg);
    const cred = stored?.keySecret
      ? { keyId: stored.keyId, keySecret: stored.keySecret }
      : readRazorpayEnvFromProcess();
    if (!cred) {
      return { ok: false, message: 'No Razorpay keys saved yet' };
    }
    try {
      const ping = await this.razorpay.ping(cred);
      const probe = await this.razorpay.probeUpiQr(cred, {
        amountPaise: 100,
        name: 'Gumasta check',
        description: 'UPI QR capability check',
        notes: { tenantId, probe: '1' },
      });
      if (probe.ok) {
        await this.razorpay.closeQrCode(cred, probe.id).catch(() => undefined);
      }
      const modeLabel = ping.mode === 'live' ? 'live' : 'test';
      if (probe.ok) {
        return {
          ok: true,
          upiQrReady: true,
          message: `Razorpay ${modeLabel} keys OK · UPI QR API works (same as branch counter)`,
          mode: ping.mode,
        };
      }
      return {
        ok: true,
        upiQrReady: false,
        message: `Keys valid (${modeLabel}) but UPI QR failed: ${probe.message}. Use the same Key ID as this Razorpay login, or contact Razorpay support.`,
        mode: ping.mode,
      };
    } catch (e) {
      return {
        ok: false,
        message: e instanceof Error ? e.message : 'Razorpay rejected these keys',
      };
    }
  }

  async patchPgUiSettings(
    tenantId: string,
    body: {
      activeEnv?: 'production' | 'sandbox';
      oneAccountForAll?: boolean;
      oneRazorpayForAll?: boolean;
      paymentGatewayEnabled?: boolean;
      provider?: 'razorpay' | 'cashfree' | 'manual';
      methods?: Partial<Record<'payment_link' | 'dynamic_qr' | 'manual_upi', boolean>>;
    },
  ) {
    const settings = await this.requireSettings(tenantId);
    const cfg = readPaymentCollectConfig(settings.financeConfig);
    const nextMethods = {
      payment_link:
        body.methods?.payment_link ?? (cfg.upiPaymentLinkEnabled !== false && cfg.paymentGatewayEnabled !== false),
      dynamic_qr:
        body.methods?.dynamic_qr ?? (cfg.upiDynamicQrEnabled !== false && cfg.paymentGatewayEnabled !== false),
      manual_upi: body.methods?.manual_upi ?? cfg.manualUpiEnabled !== false,
    };
    if (!nextMethods.payment_link && !nextMethods.dynamic_qr && !nextMethods.manual_upi) {
      throw new BadRequestException('Keep at least one payment method on');
    }
    const patch: Parameters<typeof mergePaymentCollectIntoFinanceConfig>[1] = {
      upiPaymentLinkEnabled: nextMethods.payment_link,
      upiDynamicQrEnabled: nextMethods.dynamic_qr,
      manualUpiEnabled: nextMethods.manual_upi,
    };
    if (body.oneAccountForAll !== undefined) {
      patch.useOneCashfreeForAll = body.oneAccountForAll;
    }
    if (body.oneRazorpayForAll !== undefined) {
      patch.useOneRazorpayForAll = body.oneRazorpayForAll;
    }
    if (body.paymentGatewayEnabled !== undefined) {
      patch.paymentGatewayEnabled = body.paymentGatewayEnabled;
    }
    if (body.provider) {
      const map: Record<'razorpay' | 'cashfree' | 'manual', CollectProvider> = {
        razorpay: 'RAZORPAY',
        cashfree: 'CASHFREE',
        manual: 'MANUAL',
      };
      patch.collectProvider = map[body.provider];
      patch.paymentGatewayEnabled = body.provider !== 'manual';
    }
    if (body.activeEnv !== undefined && cfg.cashfree?.clientId) {
      patch.cashfree = {
        sandbox: body.activeEnv === 'sandbox',
        clientId: cfg.cashfree.clientId,
      };
    }
    const merged = mergePaymentCollectIntoFinanceConfig(settings.financeConfig, patch);
    await this.prisma.manufactureSettings.update({
      where: { tenantId },
      data: { financeConfig: merged as Prisma.InputJsonValue },
    });
    return { ok: true as const };
  }

  async putPgUiKeys(
    tenantId: string,
    env: 'production' | 'sandbox',
    body: { clientId: string; clientSecret?: string; companyId?: string },
  ) {
    const settings = await this.requireSettings(tenantId);
    const cfg = readPaymentCollectConfig(settings.financeConfig);
    const clientId = body.clientId?.trim() ?? '';
    if (!clientId) throw new BadRequestException('Client ID is required');
    const prodId = cfg.cashfree?.clientId?.trim() ?? '';
    if (env === 'sandbox' && prodId && clientId === prodId) {
      throw new BadRequestException(
        'Sandbox ID matches production ID. Generate test keys in Cashfree Test mode.',
      );
    }
    if (body.companyId?.trim()) {
      return this.updateSettings(tenantId, {
        useOneCashfreeForAll: false,
        legalEntityId: body.companyId.trim(),
        legalEntityCashfree: {
          sandbox: env === 'sandbox',
          clientId,
          ...(body.clientSecret?.trim() ? { clientSecret: body.clientSecret.trim() } : {}),
        },
      });
    }
    if (env === 'sandbox') {
      return this.updateSettings(tenantId, {
        cashfreeSandboxTest: {
          clientId,
          ...(body.clientSecret?.trim() ? { clientSecret: body.clientSecret.trim() } : {}),
        },
      });
    }
    return this.updateSettings(tenantId, {
      cashfree: {
        sandbox: false,
        clientId,
        ...(body.clientSecret?.trim() ? { clientSecret: body.clientSecret.trim() } : {}),
      },
    });
  }

  private async verifyCashfreeKeys404(cred: CashfreePgCredentials): Promise<{ ok: boolean; message?: string }> {
    if (!cred.clientSecret?.trim()) {
      return { ok: false, message: 'Client secret not saved' };
    }
    const base = cred.sandbox ? 'https://sandbox.cashfree.com/pg' : 'https://api.cashfree.com/pg';
    const res = await fetch(`${base}/orders/verify_${Date.now()}`, {
      method: 'GET',
      headers: {
        'x-client-id': cred.clientId,
        'x-client-secret': cred.clientSecret,
        'x-api-version': '2023-08-01',
      },
    });
    if (res.status === 404) return { ok: true };
    if (res.status === 401) return { ok: false, message: 'authentication failed' };
    if (res.ok) return { ok: true };
    const body = await res.text();
    return { ok: false, message: body.slice(0, 200) || `Cashfree HTTP ${res.status}` };
  }

  async verifyPgUiKeys(tenantId: string, env: 'production' | 'sandbox') {
    const settings = await this.requireSettings(tenantId);
    const cfg = readPaymentCollectConfig(settings.financeConfig);
    const cred =
      env === 'sandbox'
        ? cfg.cashfreeSandboxTest
          ? { ...cfg.cashfreeSandboxTest, sandbox: true }
          : null
        : cfg.cashfree ?? null;
    if (!cred?.clientId?.trim()) throw new BadRequestException('Save Client ID first');
    const result = await this.verifyCashfreeKeys404(cred);
    const status = result.ok ? 'ok' : 'bad';
    const merged = mergePaymentCollectIntoFinanceConfig(settings.financeConfig, {
      keyVerifyStatus: {
        ...(cfg.keyVerifyStatus ?? {}),
        [env === 'production' ? 'production' : 'sandbox']: status,
      },
    });
    await this.prisma.manufactureSettings.update({
      where: { tenantId },
      data: { financeConfig: merged as Prisma.InputJsonValue },
    });
    return result;
  }

  async runPgUiTest(
    tenantId: string,
    input: {
      path: 'payment_link' | 'dynamic_qr' | 'webhook' | 'manual_upi';
      amount: number;
      company: string;
      keyset: 'sandbox' | 'live';
      confirmLive?: boolean;
    },
  ) {
    const amount = Math.round((input.amount || 1) * 100) / 100;
    if (input.keyset === 'live') {
      if (!input.confirmLive) {
        throw new BadRequestException('Confirm live test before charging real money');
      }
      if (amount > 10) throw new BadRequestException('Live test amount must be at most ₹10');
    }
    const legalEntityId =
      input.company && input.company !== 'factory' ? input.company : undefined;
    const settings = await this.requireSettings(tenantId);
    const cfg = readPaymentCollectConfig(settings.financeConfig);

    const titleMap = {
      payment_link: 'payment_link',
      dynamic_qr: 'dynamic_qr',
      webhook: 'webhook',
      manual_upi: 'manual_upi',
    } as const;

    if (input.path === 'manual_upi') {
      const ok = cfg.manualUpiEnabled !== false;
      return {
        title: titleMap.manual_upi,
        detail: ok
          ? 'Ready · pending bills go to Sales → Approvals'
          : 'Manual UPI is turned off in settings',
        ok,
      };
    }

    if (input.path === 'webhook') {
      return {
        title: titleMap.webhook,
        detail: `Register POST ${this.webhookNotifyUrl()} in Cashfree → Developers → Webhooks`,
        ok: true,
      };
    }

    if (input.path === 'payment_link') {
      try {
        const t = await this.testCashfreePaymentLink(tenantId, { amountInr: amount, legalEntityId });
        const qrRaw = t.linkQrBase64;
        const qr =
          qrRaw && !qrRaw.startsWith('data:') ? `data:image/png;base64,${qrRaw}` : qrRaw ?? undefined;
        const orders = { ...(cfg.pgTestOrders ?? {}), [t.linkId!]: { status: 'pending', keyset: input.keyset } };
        const merged = mergePaymentCollectIntoFinanceConfig(settings.financeConfig, { pgTestOrders: orders });
        await this.prisma.manufactureSettings.update({
          where: { tenantId },
          data: { financeConfig: merged as Prisma.InputJsonValue },
        });
        return {
          title: titleMap.payment_link,
          detail: t.linkId ?? 'link',
          ok: true,
          payLink: t.linkUrl,
          qr,
        };
      } catch (e) {
        return {
          title: titleMap.payment_link,
          detail: e instanceof BadRequestException ? String(e.message) : 'Payment link failed',
          ok: false,
        };
      }
    }

    try {
      const t = (await this.testCashfreeUpiQr(tenantId, {
        amountInr: amount,
        legalEntityId,
      })) as { orderId?: string; qrBase64?: string | null; hint?: string };
      const merged = mergePaymentCollectIntoFinanceConfig(settings.financeConfig, { s2sApproved: true });
      await this.prisma.manufactureSettings.update({
        where: { tenantId },
        data: { financeConfig: merged as Prisma.InputJsonValue },
      });
      const qrRaw = t.qrBase64;
      const qr =
        qrRaw && !qrRaw.startsWith('data:') ? `data:image/png;base64,${qrRaw}` : qrRaw ?? undefined;
      return {
        title: titleMap.dynamic_qr,
        detail: t.orderId ?? 'order',
        ok: true,
        qr,
      };
    } catch (e) {
      const msg =
        e instanceof BadRequestException
          ? String(e.message)
          : 'Order Pay not enabled for this merchant. Email care@cashfree.com';
      return { title: titleMap.dynamic_qr, detail: msg, ok: false };
    }
  }

  /** Payment gateway settings — ₹1 (or custom) UPI QR test, same API as branch POS. */
  async testRazorpayUpiQr(
    tenantId: string,
    opts: { amountInr?: number; companyId?: string; confirmLive?: boolean },
  ) {
    const amountInr = Math.round((opts.amountInr ?? 1) * 100) / 100;
    if (amountInr < 1) {
      throw new BadRequestException('Amount must be at least ₹1');
    }
    const legalEntityId = opts.companyId?.trim() || undefined;
    const cred = await this.resolveRazorpayCredentials(tenantId, legalEntityId);
    const live = cred.keyId.startsWith('rzp_live_');
    if (live) {
      if (!opts.confirmLive) {
        throw new BadRequestException('Confirm live test before charging real money');
      }
      if (amountInr > 10) {
        throw new BadRequestException('Live test amount must be at most ₹10');
      }
    }

    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { tenantId, status: 'ACTIVE' },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
    if (!branch) {
      throw new BadRequestException('Add at least one active retail branch to generate a test QR.');
    }

    const session = await this.createRazorpayOrder(tenantId, {
      retailBranchId: branch.id,
      amountInr,
      customerName: 'Payment gateway test',
    });

    let qrImageUrl = session.qrImageUrl;
    if (qrImageUrl && !qrImageUrl.startsWith('data:') && !qrImageUrl.startsWith('http')) {
      qrImageUrl = `data:image/png;base64,${qrImageUrl}`;
    }

    return {
      orderId: session.orderId,
      amountInr: session.amountInr,
      qrId: session.qrId,
      paymentLinkId: session.paymentLinkId,
      qrCollectMode: session.qrCollectMode,
      qrImageUrl,
      qrUrl: session.qrUrl,
      mode: session.mode,
      hint:
        session.qrCollectMode === 'upi_qr'
          ? 'Scan with GPay / PhonePe. Check Razorpay Dashboard → QR Codes after pay.'
          : 'This QR uses a payment link — scan may open browser. Enable UPI QR on Razorpay for direct app pay.',
    };
  }

  async getPgUiRazorpayTestStatus(
    tenantId: string,
    orderId: string,
    qrId?: string,
    paymentLinkId?: string,
  ) {
    const st = await this.getRazorpayOrderStatus(tenantId, orderId, paymentLinkId, qrId);
    return {
      paid: st.paid,
      paymentId: st.paymentId ?? null,
      orderStatus: st.orderStatus,
    };
  }

  async getPgUiTestStatus(tenantId: string, linkId: string) {
    const settings = await this.requireSettings(tenantId);
    const cfg = readPaymentCollectConfig(settings.financeConfig);
    const stored = cfg.pgTestOrders?.[linkId];
    if (stored?.status === 'paid') return { paid: true };
    const { cred } = this.resolveCredentialsForTestQr(settings.financeConfig);
    try {
      const link = await this.linkClient.fetchPaymentLink(cred, linkId);
      const paid = ['PAID', 'PARTIALLY_PAID'].includes(link.linkStatus.toUpperCase());
      if (paid && stored) {
        const merged = mergePaymentCollectIntoFinanceConfig(settings.financeConfig, {
          pgTestOrders: { ...cfg.pgTestOrders, [linkId]: { ...stored, status: 'paid' } },
          webhookLastHitAt: new Date().toISOString(),
        });
        await this.prisma.manufactureSettings.update({
          where: { tenantId },
          data: { financeConfig: merged as Prisma.InputJsonValue },
        });
      }
      return { paid };
    } catch {
      return { paid: false };
    }
  }
}
