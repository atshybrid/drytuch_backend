import { ConflictException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthRepository } from './repositories/auth.repository';
import { PrismaService } from '../../common/prisma/prisma.service';
import { WhatsAppService } from '../whatsapp/whatsapp.service';
import { normalizeWhatsAppPhone } from '../salon/salon-billing.util';
import {
  AmbiguousMobileLoginError,
  mapMobileAccountHints,
  resolveUserForMobileLogin,
} from './mobile-login.scope';

type OtpEntry = { otp: string; expiresAt: number; attempts: number; verified?: boolean };

@Injectable()
export class MobileOtpService {
  private readonly logger = new Logger(MobileOtpService.name);
  private readonly store = new Map<string, OtpEntry>();
  private readonly OTP_TTL_MS = 5 * 60 * 1000;
  private readonly MAX_ATTEMPTS = 5;

  constructor(
    private readonly authRepository: AuthRepository,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsAppService,
  ) {}

  private normalizeMobile(mobile: string): string {
    return mobile.replace(/\D/g, '').slice(-10);
  }

  private issueOtp(mobile: string): string {
    const otp = String(Math.floor(1000 + Math.random() * 9000));
    this.store.set(mobile, { otp, expiresAt: Date.now() + this.OTP_TTL_MS, attempts: 0 });
    if (this.config.get('NODE_ENV') !== 'production') {
      this.logger.log(`OTP for ${mobile}: ${otp} (dev only)`);
    }
    return otp;
  }

  private async deliverOtp(mobile: string, otp: string, purpose: string) {
    const otpEnabled = this.config.get<string>('WHATSAPP_OTP_ENABLED');
    if (otpEnabled === 'false' || otpEnabled === '0') {
      return { ok: false, reason: 'whatsapp_otp_disabled' as const };
    }

    const creds = this.whatsapp.globalCreds();
    if (!creds) {
      return { ok: false, reason: 'whatsapp_not_configured' as const };
    }

    const templateName =
      this.config.get<string>('WHATSAPP_OTP_TEMPLATE_NAME')?.trim() ||
      this.config.get<string>('WHATSAPP_TEMPLATE_NAME')?.trim() ||
      'kaburlu_app_otp';
    const templateLang =
      this.config.get<string>('WHATSAPP_OTP_TEMPLATE_LANG')?.trim() || 'en_US';
    const ttlMinutes = this.config.get<string>('WHATSAPP_OTP_TTL_MINUTES')?.trim();
    const ttlText =
      this.config.get<string>('WHATSAPP_OTP_TTL_TEXT')?.trim() ||
      (ttlMinutes ? `${ttlMinutes} minutes` : '10 minutes');
    const supportRaw =
      this.config.get<string>('WHATSAPP_SUPPORT_MOBILE')?.trim() || '9392010248';
    const supportMobile = supportRaw.replace(/\D/g, '').slice(-10);

    try {
      const to = normalizeWhatsAppPhone(mobile);
      const sent = await this.whatsapp.sendAuthOtpTemplate(creds, to, {
        templateName,
        language: templateLang,
        otp,
        purpose,
        ttlText,
        supportMobile,
        // WHATSAPP_OTP_TEMPLATE_MODE=body4 for Kaburlu-style templates (e.g. kaburlu_app_otp); default auth.
        mode:
          this.config.get<string>('WHATSAPP_OTP_TEMPLATE_MODE')?.trim().toLowerCase() === 'body4'
            ? 'body4'
            : 'auth',
      });
      return { ok: true, messageId: sent.messageId };
    } catch (e) {
      this.logger.warn(`WhatsApp OTP send failed for ${mobile}: ${String(e)}`);
      return { ok: false, reason: 'send_failed' as const, error: String(e) };
    }
  }

  private getOtpEntry(mobile: string): OtpEntry {
    const entry = this.store.get(mobile);
    if (!entry || entry.expiresAt < Date.now()) {
      this.store.delete(mobile);
      throw new UnauthorizedException('This OTP has expired. Request a new code.');
    }
    return entry;
  }

  private verifyOtpCode(mobile: string, otp: string, consume = true): void {
    const entry = this.getOtpEntry(mobile);
    if (entry.attempts >= this.MAX_ATTEMPTS) {
      this.store.delete(mobile);
      throw new UnauthorizedException('Too many attempts. Request a new OTP.');
    }
    entry.attempts += 1;
    if (entry.otp !== otp.trim()) {
      throw new UnauthorizedException('The OTP is incorrect. Try again.');
    }
    if (consume) this.store.delete(mobile);
    else entry.verified = true;
  }

  private assertVerifiedOtp(mobile: string, otp: string): void {
    const entry = this.getOtpEntry(mobile);
    if (!entry.verified || entry.otp !== otp.trim()) {
      throw new UnauthorizedException('OTP verification required. Request a new code.');
    }
    this.store.delete(mobile);
  }

  private async resolveScopedUser(
    mobile: string,
    industryCode?: string,
    tenantId?: string,
  ) {
    const users = await this.authRepository.findUsersByMobile(mobile);
    try {
      return resolveUserForMobileLogin(users, { industryCode, tenantId });
    } catch (e) {
      if (e instanceof AmbiguousMobileLoginError) {
        throw new ConflictException({
          code: 'MOBILE_AMBIGUOUS',
          message: e.message,
          accounts: e.accounts,
        });
      }
      throw e;
    }
  }

  async checkMobile(mobileRaw: string, industryCode?: string, tenantId?: string) {
    const mobile = this.normalizeMobile(mobileRaw);
    const users = await this.authRepository.findUsersByMobile(mobile);
    const accounts = mapMobileAccountHints(users);
    const scoped = industryCode || tenantId
      ? await this.resolveScopedUser(mobile, industryCode, tenantId).catch(() => null)
      : users.length === 1
        ? users[0]
        : null;
    const registered = Boolean(scoped) || accounts.length > 0;
    const hasMpin = scoped
      ? Boolean(scoped.mpinHash)
      : users.some((u) => Boolean(u.mpinHash));
    return {
      registered,
      hasMpin,
      maskedMobile: registered ? `+91 ******${mobile.slice(-4)}` : null,
      accounts,
      /** Pick when more than one tenant/account and caller did not scope by tenantId (industry alone is not enough). */
      requiresIndustryPick: accounts.length > 1 && !tenantId,
    };
  }

  async requestOtp(
    mobileRaw: string,
    purpose = 'login',
    industryCode?: string,
    tenantId?: string,
  ) {
    const mobile = this.normalizeMobile(mobileRaw);
    const user = await this.resolveScopedUser(mobile, industryCode, tenantId);
    if (!user) {
      throw new UnauthorizedException('Mobile number not registered. Contact your administrator.');
    }
    const otp = this.issueOtp(mobile);
    const whatsapp = await this.deliverOtp(mobile, otp, purpose);
    return {
      message: whatsapp.ok ? 'OTP sent on WhatsApp' : 'OTP sent',
      maskedMobile: `+91 ******${mobile.slice(-4)}`,
      expiresInSeconds: Math.floor(this.OTP_TTL_MS / 1000),
      isRegistered: true,
      whatsapp,
    };
  }

  async verifyOtp(mobileRaw: string, otp: string, industryCode?: string, tenantId?: string) {
    const mobile = this.normalizeMobile(mobileRaw);
    this.verifyOtpCode(mobile, otp, false);
    const user = await this.resolveScopedUser(mobile, industryCode, tenantId);
    if (!user) {
      this.store.delete(mobile);
      throw new UnauthorizedException('Mobile number not registered.');
    }
    const setupToken = this.jwtService.sign(
      { sub: user.id, mobile, purpose: 'mpin_setup' },
      { expiresIn: '10m' },
    );
    return {
      verified: true,
      hasMpin: Boolean(user.mpinHash),
      mpinMustChange: Boolean(user.mpinMustChange),
      setupToken,
      maskedMobile: `+91 ******${mobile.slice(-4)}`,
    };
  }

  async setupMpinWithOtp(
    mobileRaw: string,
    otp: string,
    mpin: string,
    industryCode?: string,
    tenantId?: string,
  ) {
    const mobile = this.normalizeMobile(mobileRaw);
    this.assertVerifiedOtp(mobile, otp);
    const user = await this.resolveScopedUser(mobile, industryCode, tenantId);
    if (!user) throw new UnauthorizedException('User not found');
    const mpinHash = await bcrypt.hash(mpin, 12);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { mpinHash, mpinMustChange: false, updatedBy: user.id },
    });
    return { message: 'MPIN set successfully' };
  }

  async resetMpinWithOtp(mobileRaw: string, otp: string, mpin: string) {
    return this.setupMpinWithOtp(mobileRaw, otp, mpin);
  }
}
