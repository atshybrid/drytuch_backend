import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StorefrontTenantService } from './storefront-tenant.service';

type GoogleTokenInfo = {
  aud?: string;
  sub?: string;
  email?: string;
  email_verified?: string | boolean;
  name?: string;
  picture?: string;
  error_description?: string;
};

export type StoreCustomerPublic = {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  avatarUrl: string | null;
  hasPassword: boolean;
  authProvider: 'google' | 'password' | 'both';
};

@Injectable()
export class StoreCustomerAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: StorefrontTenantService,
    private readonly config: ConfigService,
    private readonly jwt: JwtService,
  ) {}

  private envClientIds(): string[] {
    const raw =
      this.config.get<string>('GOOGLE_CLIENT_ID') ||
      this.config.get<string>('NEXT_PUBLIC_GOOGLE_CLIENT_ID') ||
      '';
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  private async clientIdsForTenant(tenantId: string): Promise<string[]> {
    const settings = await this.prisma.storeSettings.findUnique({
      where: { tenantId },
      select: { googleClientId: true },
    });
    const fromStore = (settings?.googleClientId || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return [...new Set([...fromStore, ...this.envClientIds()])];
  }

  private normalizePhone(phone?: string | null): string | null {
    if (!phone?.trim()) return null;
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10) return null;
    return digits.slice(-10);
  }

  private toPublic(customer: {
    id: string;
    email: string;
    name: string | null;
    phone: string | null;
    avatarUrl: string | null;
    passwordHash: string | null;
    googleSub: string | null;
  }): StoreCustomerPublic {
    const hasPassword = Boolean(customer.passwordHash);
    const hasGoogle = Boolean(customer.googleSub);
    return {
      id: customer.id,
      email: customer.email,
      name: customer.name,
      phone: customer.phone,
      avatarUrl: customer.avatarUrl,
      hasPassword,
      authProvider: hasPassword && hasGoogle ? 'both' : hasGoogle ? 'google' : 'password',
    };
  }

  private signToken(customer: { id: string; email: string }, tenantId: string) {
    return this.jwt.sign(
      {
        sub: customer.id,
        email: customer.email,
        tenantId,
        typ: 'store_customer',
      },
      { expiresIn: '30d' },
    );
  }

  private sessionResponse(
    customer: {
      id: string;
      email: string;
      name: string | null;
      phone: string | null;
      avatarUrl: string | null;
      passwordHash: string | null;
      googleSub: string | null;
    },
    tenantId: string,
  ) {
    return {
      token: this.signToken(customer, tenantId),
      customer: this.toPublic(customer),
    };
  }

  async register(dto: {
    email: string;
    password: string;
    name?: string;
    phone?: string;
  }) {
    const tenantId = await this.tenant.getTenantId();
    const email = dto.email.trim().toLowerCase();
    const phone = this.normalizePhone(dto.phone);
    if (!email.includes('@')) {
      throw new BadRequestException('Valid email is required');
    }
    if (dto.password.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters');
    }

    const existingEmail = await this.prisma.storeCustomer.findFirst({
      where: { tenantId, email },
    });
    if (existingEmail?.passwordHash) {
      throw new ConflictException('Email already registered — sign in instead');
    }

    if (phone) {
      const existingPhone = await this.prisma.storeCustomer.findFirst({
        where: { tenantId, phone },
      });
      if (existingPhone && existingPhone.email !== email) {
        throw new ConflictException('Mobile number already linked to another account');
      }
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const customer = existingEmail
      ? await this.prisma.storeCustomer.update({
          where: { id: existingEmail.id },
          data: {
            passwordHash,
            name: dto.name?.trim() || existingEmail.name,
            phone: phone ?? existingEmail.phone,
            lastLoginAt: new Date(),
          },
        })
      : await this.prisma.storeCustomer.create({
          data: {
            tenantId,
            email,
            passwordHash,
            name: dto.name?.trim() || null,
            phone,
            lastLoginAt: new Date(),
          },
        });

    return this.sessionResponse(customer, tenantId);
  }

  async loginWithPassword(dto: { email?: string; phone?: string; password: string }) {
    const tenantId = await this.tenant.getTenantId();
    const email = dto.email?.trim().toLowerCase();
    const phone = this.normalizePhone(dto.phone);
    if (!email && !phone) {
      throw new BadRequestException('Email or mobile number is required');
    }
    if (!dto.password) {
      throw new BadRequestException('Password is required');
    }

    const customer = await this.prisma.storeCustomer.findFirst({
      where: {
        tenantId,
        ...(email ? { email } : { phone: phone! }),
      },
    });
    if (!customer?.passwordHash) {
      throw new UnauthorizedException('Invalid email/mobile or password');
    }

    const ok = await bcrypt.compare(dto.password, customer.passwordHash);
    if (!ok) {
      throw new UnauthorizedException('Invalid email/mobile or password');
    }

    const updated = await this.prisma.storeCustomer.update({
      where: { id: customer.id },
      data: { lastLoginAt: new Date() },
    });

    return this.sessionResponse(updated, tenantId);
  }

  async loginWithGoogle(idToken: string) {
    const tenantId = await this.tenant.getTenantId();
    const allowed = await this.clientIdsForTenant(tenantId);
    if (!allowed.length) {
      throw new ServiceUnavailableException(
        'Google login not configured. Add Google Client ID in Admin → Settings.',
      );
    }

    const info = await this.verifyGoogleIdToken(idToken);
    if (!info.sub || !info.email) {
      throw new UnauthorizedException('Invalid Google token');
    }
    if (!info.aud || !allowed.includes(info.aud)) {
      throw new UnauthorizedException('Google token audience mismatch');
    }
    const verified =
      info.email_verified === true || info.email_verified === 'true';
    if (!verified) {
      throw new UnauthorizedException('Google email not verified');
    }

    const email = info.email.toLowerCase();

    let customer = await this.prisma.storeCustomer.findFirst({
      where: {
        tenantId,
        OR: [{ googleSub: info.sub }, { email }],
      },
    });

    if (customer) {
      customer = await this.prisma.storeCustomer.update({
        where: { id: customer.id },
        data: {
          googleSub: info.sub,
          email,
          name: info.name ?? customer.name,
          avatarUrl: info.picture ?? customer.avatarUrl,
          lastLoginAt: new Date(),
        },
      });
    } else {
      customer = await this.prisma.storeCustomer.create({
        data: {
          tenantId,
          email,
          googleSub: info.sub,
          name: info.name ?? null,
          avatarUrl: info.picture ?? null,
          lastLoginAt: new Date(),
        },
      });
    }

    return this.sessionResponse(customer, tenantId);
  }

  async getProfile(customerId: string) {
    const tenantId = await this.tenant.getTenantId();
    const customer = await this.prisma.storeCustomer.findFirst({
      where: { id: customerId, tenantId },
    });
    if (!customer) throw new UnauthorizedException('Customer not found');
    return { customer: this.toPublic(customer) };
  }

  async updateProfile(
    customerId: string,
    dto: { name?: string; phone?: string },
  ) {
    const tenantId = await this.tenant.getTenantId();
    const phone = dto.phone !== undefined ? this.normalizePhone(dto.phone) : undefined;
    if (dto.phone !== undefined && !phone) {
      throw new BadRequestException('Enter a valid 10-digit mobile number');
    }
    if (phone) {
      const clash = await this.prisma.storeCustomer.findFirst({
        where: { tenantId, phone, NOT: { id: customerId } },
      });
      if (clash) {
        throw new ConflictException('Mobile number already used by another account');
      }
    }

    const customer = await this.prisma.storeCustomer.update({
      where: { id: customerId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() || null } : {}),
        ...(phone !== undefined ? { phone } : {}),
      },
    });
    return { customer: this.toPublic(customer) };
  }

  async setPassword(customerId: string, password: string) {
    if (password.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters');
    }
    const tenantId = await this.tenant.getTenantId();
    const customer = await this.prisma.storeCustomer.findFirst({
      where: { id: customerId, tenantId },
    });
    if (!customer) throw new UnauthorizedException('Customer not found');

    const passwordHash = await bcrypt.hash(password, 12);
    const updated = await this.prisma.storeCustomer.update({
      where: { id: customerId },
      data: { passwordHash },
    });
    return { customer: this.toPublic(updated) };
  }

  private async verifyGoogleIdToken(idToken: string): Promise<GoogleTokenInfo> {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
    );
    const data = (await res.json()) as GoogleTokenInfo;
    if (!res.ok || data.error_description) {
      throw new UnauthorizedException(
        data.error_description || 'Google token verification failed',
      );
    }
    return data;
  }
}
