import {
  Injectable,
  UnauthorizedException,
  ConflictException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { UserType } from '@gumasta/database';
import { AuthenticatedUser, TokenPair } from '@gumasta/types';
import { mapToAuthenticatedUser } from './mappers/auth-user.mapper';
import { AuthRepository } from './repositories/auth.repository';
import { LoginDto, MobileLoginDto, RegisterUserDto, SetMpinDto } from './dto/auth.dto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { assertManufacturingWorkforceMayLogin } from '../../common/workforce/manufacturing-workforce-login.util';
import { assertAccountActive } from './account-status.util';
import {
  AmbiguousMobileLoginError,
  MobileLoginScope,
  resolveUserForMobileLogin,
} from './mobile-login.scope';

@Injectable()
export class AuthService {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async login(dto: LoginDto, ipAddress?: string, userAgent?: string) {
    const user = await this.authRepository.findUserByEmail(dto.email);
    return this.authenticateWithPassword(user, dto.password, ipAddress, userAgent);
  }

  async loginWithMobile(
    dto: MobileLoginDto,
    ipAddress?: string,
    userAgent?: string,
    scope?: MobileLoginScope,
  ) {
    const users = await this.authRepository.findUsersByMobile(dto.mobile);
    const loginScope: MobileLoginScope = {
      industryCode: scope?.industryCode ?? dto.industryCode,
      tenantId: scope?.tenantId ?? dto.tenantId,
    };
    let user: (typeof users)[number] | null;
    try {
      user = resolveUserForMobileLogin(users, loginScope);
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
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }
    if (!user.mpinHash) {
      throw new UnauthorizedException('MPIN not set for this mobile number');
    }
    return this.authenticateWithMpin(user, dto.mpin, ipAddress, userAgent);
  }

  private async authenticateWithPassword(
    user: Awaited<ReturnType<AuthRepository['findUserByEmail']>>,
    password: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

    if (!isPasswordValid) {
      await this.authRepository.createLoginLog({
        userId: user.id,
        tenantId: user.tenantId ?? undefined,
        ipAddress,
        userAgent,
        success: false,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    return this.completeLogin(user, ipAddress, userAgent);
  }

  private async authenticateWithMpin(
    user: NonNullable<Awaited<ReturnType<AuthRepository['findUserByMobile']>>>,
    mpin: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    if (!user.mpinHash) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isMpinValid = await bcrypt.compare(mpin, user.mpinHash);

    if (!isMpinValid) {
      await this.authRepository.createLoginLog({
        userId: user.id,
        tenantId: user.tenantId ?? undefined,
        ipAddress,
        userAgent,
        success: false,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    return this.completeLogin(user, ipAddress, userAgent);
  }

  private async completeLogin(
    user: NonNullable<Awaited<ReturnType<AuthRepository['findUserByEmail']>>>,
    ipAddress?: string,
    userAgent?: string,
  ) {
    assertAccountActive(user);
    await assertManufacturingWorkforceMayLogin(this.prisma, {
      id: user.id,
      tenantId: user.tenantId,
    });

    const permissions = this.authRepository.extractPermissions(user.userRoles);
    const legalScope = await this.resolveLegalEntityScope(user);
    const roleCodes = this.authRepository.extractRoles(user.userRoles).map((r) => r.code);
    const tokens = await this.generateTokens(user, permissions, legalScope, roleCodes);

    await this.authRepository.updateLastLogin(user.id);
    await this.authRepository.createLoginLog({
      userId: user.id,
      tenantId: user.tenantId ?? undefined,
      ipAddress,
      userAgent,
      success: true,
    });

    const base = this.sanitizeUser(user, permissions, legalScope);
    const storefront = await this.resolveStorefrontContext(user.tenantId);

    return {
      user: { ...base, ...storefront },
      tokens,
    };
  }

  /** Ecommerce store host hints for post-login redirect (slug / custom domain). */
  private async resolveStorefrontContext(tenantId: string | null) {
    if (!tenantId) return {};
    const settings = await this.prisma.storeSettings.findUnique({
      where: { tenantId },
      select: { storeSlug: true, customDomain: true, storeName: true },
    });
    if (!settings) return {};
    return {
      storeSlug: settings.storeSlug,
      customDomain: settings.customDomain,
      storeName: settings.storeName,
    };
  }

  async refreshToken(refreshToken: string) {
    const stored = await this.authRepository.findRefreshToken(refreshToken);

    if (!stored || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const user = await this.authRepository.findUserById(stored.userId);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    assertAccountActive(user);

    await assertManufacturingWorkforceMayLogin(this.prisma, {
      id: user.id,
      tenantId: user.tenantId,
    });

    await this.authRepository.revokeRefreshToken(refreshToken);

    const permissions = this.authRepository.extractPermissions(user.userRoles);
    const legalScope = await this.resolveLegalEntityScope(user);
    const roleCodes = this.authRepository.extractRoles(user.userRoles).map((r) => r.code);
    return this.generateTokens(user, permissions, legalScope, roleCodes);
  }

  async logout(refreshToken: string) {
    await this.authRepository.revokeRefreshToken(refreshToken);
    return { message: 'Logged out successfully' };
  }

  async register(dto: RegisterUserDto, createdBy?: string) {
    const existing = await this.authRepository.findUserByEmail(dto.email);
    if (existing) {
      throw new ConflictException('Email already registered');
    }

    if (dto.tenantId) {
      const existingMobile = await this.authRepository.findUserByMobile(dto.mobile, dto.tenantId);
      if (existingMobile) {
        throw new ConflictException('Mobile number already registered for this tenant');
      }
    } else {
      const platformUsers = (await this.authRepository.findUsersByMobile(dto.mobile)).filter(
        (u) => !u.tenantId,
      );
      if (platformUsers.length) {
        throw new ConflictException('Mobile number already registered');
      }
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const mpinHash = await bcrypt.hash(dto.mpin, 12);

    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash,
        mpinHash,
        firstName: dto.firstName,
        lastName: dto.lastName,
        mobile: dto.mobile,
        tenantId: dto.tenantId,
        businessUnitId: dto.businessUnitId,
        branchId: dto.branchId,
        userType: dto.tenantId ? UserType.TENANT : UserType.PLATFORM,
        createdBy,
      },
    });

    if (dto.roleId) {
      await this.prisma.userRole.create({
        data: { userId: user.id, roleId: dto.roleId, createdBy },
      });
    }

    const fullUser = await this.authRepository.findUserById(user.id);
    const permissions = this.authRepository.extractPermissions(fullUser!.userRoles);

    return this.sanitizeUser(fullUser!, permissions);
  }

  async setMpin(userId: string, dto: SetMpinDto) {
    const user = await this.authRepository.findUserById(userId);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (user.mpinHash && dto.currentMpin) {
      const valid = await bcrypt.compare(dto.currentMpin, user.mpinHash);
      if (!valid) {
        throw new UnauthorizedException('Current MPIN is incorrect');
      }
    } else if (user.mpinHash && !dto.currentMpin && !user.mpinMustChange) {
      throw new ConflictException('currentMpin is required to change MPIN');
    }

    const mpinHash = await bcrypt.hash(dto.mpin, 12);
    await this.prisma.user.update({
      where: { id: userId },
      data: { mpinHash, mpinMustChange: false, updatedBy: userId },
    });

    return { message: 'MPIN updated successfully' };
  }

  async verifyMpin(userId: string, mpin: string) {
    const user = await this.authRepository.findUserById(userId);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    if (!user.mpinHash) {
      throw new UnauthorizedException('MPIN not set for this account');
    }
    const valid = await bcrypt.compare(mpin, user.mpinHash);
    if (!valid) {
      throw new UnauthorizedException('Incorrect MPIN');
    }
    return { message: 'MPIN verified' };
  }

  async getProfile(userId: string) {
    const user = await this.authRepository.findUserById(userId);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    const permissions = this.authRepository.extractPermissions(user.userRoles);
    const legalScope = await this.resolveLegalEntityScope(user);
    const base = this.sanitizeUser(user, permissions, legalScope);
    const storefront = await this.resolveStorefrontContext(user.tenantId);
    return { ...base, ...storefront };
  }

  async updateMobilePreferences(userId: string, preferredLanguage: 'te' | 'hi' | 'en') {
    await this.prisma.user.update({
      where: { id: userId },
      data: { preferredLanguage, updatedBy: userId },
    });
    return this.getProfile(userId);
  }

  private async resolveLegalEntityScope(
    user: { branch?: { legalEntityId?: string | null } | null },
  ): Promise<{ legalEntityId?: string; legalEntityScopeLocked: boolean }> {
    const legalEntityId = user.branch?.legalEntityId ?? undefined;
    if (!legalEntityId) {
      return { legalEntityScopeLocked: false };
    }
    const entity = await this.prisma.legalEntity.findFirst({
      where: { id: legalEntityId },
      select: { isPrimary: true },
    });
    return {
      legalEntityId,
      legalEntityScopeLocked: entity ? !entity.isPrimary : false,
    };
  }

  private async generateTokens(
    user: {
      id: string;
      email: string;
      userType: UserType;
      tenantId: string | null;
      businessUnitId: string | null;
      branchId: string | null;
      branch?: { legalEntityId?: string | null } | null;
    },
    permissions: string[],
    legalScope?: { legalEntityId?: string; legalEntityScopeLocked: boolean },
    roleCodes: string[] = [],
  ): Promise<TokenPair> {
    const scope = legalScope ?? {
      legalEntityId: user.branch?.legalEntityId ?? undefined,
      legalEntityScopeLocked: false,
    };
    const payload = {
      sub: user.id,
      email: user.email,
      userType: user.userType,
      tenantId: user.tenantId ?? undefined,
      businessUnitId: user.businessUnitId ?? undefined,
      branchId: user.branchId ?? undefined,
      legalEntityId: scope.legalEntityId,
      legalEntityScopeLocked: scope.legalEntityScopeLocked,
      permissions,
      roleCodes,
    };

    const accessExpiresIn =
      this.configService.get<string>('JWT_ACCESS_EXPIRES_IN') || '8h';
    const accessToken = this.jwtService.sign(payload, {
      expiresIn: accessExpiresIn,
    });
    const refreshToken = uuidv4();

    const refreshExpiresIn =
      this.configService.get<string>('JWT_REFRESH_EXPIRES_IN') || '7d';
    const expiresAt = this.calculateExpiry(refreshExpiresIn);

    await this.authRepository.createRefreshToken(user.id, refreshToken, expiresAt);

    return {
      accessToken,
      refreshToken,
      expiresIn: this.durationToSeconds(accessExpiresIn),
    };
  }

  private durationToSeconds(duration: string): number {
    const match = duration.match(/^(\d+)([dhms])$/);
    if (!match) return 8 * 60 * 60;
    const value = parseInt(match[1], 10);
    const unit = match[2];
    const multipliers: Record<string, number> = {
      d: 24 * 60 * 60,
      h: 60 * 60,
      m: 60,
      s: 1,
    };
    return value * (multipliers[unit] ?? multipliers.h);
  }

  private calculateExpiry(duration: string): Date {
    return new Date(Date.now() + this.durationToSeconds(duration) * 1000);
  }

  private sanitizeUser(
    user: {
      id: string;
      email: string;
      firstName: string;
      lastName: string;
      userType: UserType;
      tenantId: string | null;
      businessUnitId: string | null;
      branchId: string | null;
      mobile: string | null;
      mpinMustChange?: boolean;
      preferredLanguage?: string | null;
      status: string;
      lastLoginAt: Date | null;
      userRoles: Array<{ role: { id: string; code: string; name: string } }>;
      tenant?: {
        id: string;
        businessName: string;
        status: string;
        industry: { id: string; code: string; name: string };
      } | null;
      businessUnit?: { id: string; name: string; code: string } | null;
      branch?: { id: string; name: string; code: string; legalEntityId?: string | null } | null;
    },
    permissions: string[],
    legalScope?: { legalEntityId?: string; legalEntityScopeLocked: boolean },
  ): AuthenticatedUser & {
    mobile?: string;
    status: string;
    lastLoginAt?: Date;
    mpinMustChange?: boolean;
    preferredLanguage?: 'te' | 'hi' | 'en' | null;
  } {
    const roles = this.authRepository.extractRoles(user.userRoles);
    const lang = user.preferredLanguage;
    const preferredLanguage =
      lang === 'te' || lang === 'hi' || lang === 'en' ? lang : null;

    return {
      ...mapToAuthenticatedUser(user, permissions, roles, {
        legalEntityScopeLocked: legalScope?.legalEntityScopeLocked,
      }),
      mobile: user.mobile ?? undefined,
      status: user.status,
      lastLoginAt: user.lastLoginAt ?? undefined,
      mpinMustChange: Boolean(user.mpinMustChange),
      preferredLanguage,
    };
  }
}
