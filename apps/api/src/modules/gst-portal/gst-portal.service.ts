import { derivedSecret } from '../../common/config/secrets.util';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ManufacturingAccountingService } from '../manufacturing/manufacturing-accounting.service';
import { GstPortalClient } from './gst-portal.client';
import {
  isSessionActive,
  mergeGstPortalStore,
  openSessionSecrets,
  readGstPortalStore,
  sealSessionSecrets,
} from './gst-portal-session.util';

@Injectable()
export class GstPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly client: GstPortalClient,
    private readonly config: ConfigService,
    private readonly accounting: ManufacturingAccountingService,
  ) {}

  async getStatus(tenantId: string) {
    const settings = await this.requireSettings(tenantId);
    const store = readGstPortalStore(settings.financeConfig);
    const session = store.session;
    const active = isSessionActive(session);
    const pending = store.pending;
    const pendingValid =
      pending &&
      Date.now() - new Date(pending.requestedAt).getTime() < 10 * 60 * 1000;

    return {
      configured: this.client.isConfigured(),
      mockMode: this.client.isMockMode(),
      gstin: settings.gstin,
      connected: active,
      username: active ? session?.username : null,
      expiresAt: active ? session?.expiresAt : null,
      otpPending: Boolean(pendingValid),
      otpUsername: pendingValid ? pending?.username : null,
      message: this.client.isMockMode()
        ? 'Mock mode — use any 6-digit OTP (e.g. 123456) for testing'
        : this.client.isConfigured()
          ? 'Enter GST portal username to receive OTP on registered mobile/email'
          : 'GSP credentials not configured — set GST_GSP_* in server .env',
    };
  }

  async requestOtp(tenantId: string, username: string) {
    if (!this.client.isConfigured()) {
      throw new ServiceUnavailableException('GST portal (GSP) is not configured on this server');
    }

    const settings = await this.requireSettings(tenantId);
    const cleanUsername = username.trim();
    if (!cleanUsername) throw new BadRequestException('GST portal username is required');

    const { txn, appKeyB64, mock } = await this.client.requestOtp(
      cleanUsername,
      settings.gstin ?? undefined,
    );

    const financeConfig = mergeGstPortalStore(settings.financeConfig, {
      pending: {
        username: cleanUsername,
        appKeyB64,
        txn,
        requestedAt: new Date().toISOString(),
        mock,
      },
      session: null,
    });

    await this.prisma.manufactureSettings.update({
      where: { tenantId },
      data: { financeConfig },
    });

    return {
      otpSent: true,
      username: cleanUsername,
      gstin: settings.gstin,
      mockMode: this.client.isMockMode(),
      hint: this.client.isMockMode()
        ? 'Mock mode: enter OTP 123456'
        : 'OTP sent to primary signatory mobile/email registered on GST portal',
      expiresInSeconds: 600,
    };
  }

  async verifyOtp(tenantId: string, otp: string) {
    const settings = await this.requireSettings(tenantId);
    const store = readGstPortalStore(settings.financeConfig);
    const pending = store.pending;

    if (!pending) {
      throw new BadRequestException('No OTP request in progress — request OTP first');
    }

    const ageMs = Date.now() - new Date(pending.requestedAt).getTime();
    if (ageMs > 10 * 60 * 1000) {
      throw new BadRequestException('OTP session expired — request a new OTP');
    }

    const auth = await this.client.verifyOtp(
      pending.username,
      otp,
      pending.appKeyB64,
      pending.txn,
      settings.gstin ?? undefined,
    );

    const sessionSecret = this.sessionSecret();
    const sealed = sealSessionSecrets(
      {
        username: pending.username,
        gstin: settings.gstin ?? undefined,
        appKeyB64: auth.appKeyB64,
        expiresAt: auth.expiresAt.toISOString(),
        connectedAt: new Date().toISOString(),
        mock: pending.mock,
        authToken: auth.authToken,
        sek: auth.sek,
      },
      sessionSecret,
    );

    const financeConfig = mergeGstPortalStore(settings.financeConfig, {
      pending: null,
      session: sealed,
    });

    await this.prisma.manufactureSettings.update({
      where: { tenantId },
      data: { financeConfig },
    });

    return {
      connected: true,
      username: pending.username,
      gstin: settings.gstin,
      expiresAt: auth.expiresAt.toISOString(),
      mockMode: pending.mock === true,
    };
  }

  async logout(tenantId: string) {
    const settings = await this.requireSettings(tenantId);
    const financeConfig = mergeGstPortalStore(settings.financeConfig, {
      pending: null,
      session: null,
    });
    await this.prisma.manufactureSettings.update({
      where: { tenantId },
      data: { financeConfig },
    });
    return { disconnected: true };
  }

  async saveGstr1Draft(tenantId: string, from?: string, to?: string, retPeriod?: string) {
    const settings = await this.requireSettings(tenantId);
    const store = readGstPortalStore(settings.financeConfig);
    if (!isSessionActive(store.session)) {
      throw new BadRequestException('GST portal session expired — login with OTP again');
    }

    const gstr1 = await this.accounting.gstr1Summary(tenantId, from, to);
    const period = retPeriod ?? this.inferRetPeriod(gstr1.period?.from as string | undefined);

    if (store.session?.mock) {
      return {
        saved: true,
        mockMode: true,
        retPeriod: period,
        invoiceCount: gstr1.summary.invoiceCount,
        message:
          'Mock save — GSTR-1 payload prepared. Configure live GSP credentials to push to GSTN.',
        payloadPreview: {
          gstin: settings.gstin,
          ret_period: period,
          b2b_count: gstr1.b2bCount,
          b2c_count: gstr1.b2cCount,
          taxable: gstr1.summary.taxable,
          total_tax: gstr1.summary.totalTax,
        },
      };
    }

    // Live GSP return-save requires encrypted payload with sek — hook for next phase.
    const secrets = openSessionSecrets(store.session!, this.sessionSecret());
    return {
      saved: false,
      retPeriod: period,
      invoiceCount: gstr1.summary.invoiceCount,
      message:
        'Portal session active. GSTR-1 return-save API wiring is next — use CSV export meanwhile or contact support for GSP return-push enablement.',
      sessionValidUntil: store.session?.expiresAt,
      hasAuthToken: Boolean(secrets.authToken),
    };
  }

  private inferRetPeriod(from?: string): string {
    if (!from) {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      return `${y}-${m}`;
    }
    const [y, m] = from.split('-');
    return `${y}-${m}`;
  }

  private sessionSecret(): string {
    // Empty GST_PORTAL_SESSION_SECRET no longer means an empty key; falls back to the required JWT_ACCESS_SECRET.
    return (
      this.config.get<string>('GST_PORTAL_SESSION_SECRET')?.trim() ||
      this.config.get<string>('JWT_ACCESS_SECRET')?.trim() ||
      derivedSecret('gst-portal-session')
    );
  }

  private async requireSettings(tenantId: string) {
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    if (!settings) throw new NotFoundException('Manufacturing settings not found');
    return settings;
  }
}
