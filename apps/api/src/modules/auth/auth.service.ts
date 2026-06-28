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

  async loginWithMobile(dto: MobileLoginDto, ipAddress?: string, userAgent?: string) {
    const user = await this.authRepository.findUserByMobile(dto.mobile);
    if (!user?.mpinHash) {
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
    const permissions = this.authRepository.extractPermissions(user.userRoles);
    const tokens = await this.generateTokens(user, permissions);

    await this.authRepository.updateLastLogin(user.id);
    await this.authRepository.createLoginLog({
      userId: user.id,
      tenantId: user.tenantId ?? undefined,
      ipAddress,
      userAgent,
      success: true,
    });

    return {
      user: this.sanitizeUser(user, permissions),
      tokens,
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

    await this.authRepository.revokeRefreshToken(refreshToken);

    const permissions = this.authRepository.extractPermissions(user.userRoles);
    return this.generateTokens(user, permissions);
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

    const existingMobile = await this.authRepository.findUserByMobile(dto.mobile);
    if (existingMobile) {
      throw new ConflictException('Mobile number already registered');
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
    } else if (user.mpinHash && !dto.currentMpin) {
      throw new ConflictException('currentMpin is required to change MPIN');
    }

    const mpinHash = await bcrypt.hash(dto.mpin, 12);
    await this.prisma.user.update({
      where: { id: userId },
      data: { mpinHash, updatedBy: userId },
    });

    return { message: 'MPIN updated successfully' };
  }

  async getProfile(userId: string) {
    const user = await this.authRepository.findUserById(userId);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    const permissions = this.authRepository.extractPermissions(user.userRoles);
    return this.sanitizeUser(user, permissions);
  }

  private async generateTokens(
    user: {
      id: string;
      email: string;
      userType: UserType;
      tenantId: string | null;
      businessUnitId: string | null;
      branchId: string | null;
    },
    permissions: string[],
  ): Promise<TokenPair> {
    const payload = {
      sub: user.id,
      email: user.email,
      userType: user.userType,
      tenantId: user.tenantId ?? undefined,
      businessUnitId: user.businessUnitId ?? undefined,
      branchId: user.branchId ?? undefined,
      permissions,
    };

    const accessToken = this.jwtService.sign(payload);
    const refreshToken = uuidv4();

    const refreshExpiresIn = this.configService.get<string>('JWT_REFRESH_EXPIRES_IN', '7d');
    const expiresAt = this.calculateExpiry(refreshExpiresIn);

    await this.authRepository.createRefreshToken(user.id, refreshToken, expiresAt);

    return {
      accessToken,
      refreshToken,
      expiresIn: 900,
    };
  }

  private calculateExpiry(duration: string): Date {
    const match = duration.match(/^(\d+)([dhms])$/);
    if (!match) return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const value = parseInt(match[1], 10);
    const unit = match[2];
    const multipliers: Record<string, number> = {
      d: 24 * 60 * 60 * 1000,
      h: 60 * 60 * 1000,
      m: 60 * 1000,
      s: 1000,
    };

    return new Date(Date.now() + value * (multipliers[unit] ?? multipliers.d));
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
      branch?: { id: string; name: string; code: string } | null;
    },
    permissions: string[],
  ): AuthenticatedUser & { mobile?: string; status: string; lastLoginAt?: Date } {
    const roles = this.authRepository.extractRoles(user.userRoles);

    return {
      ...mapToAuthenticatedUser(user, permissions, roles),
      mobile: user.mobile ?? undefined,
      status: user.status,
      lastLoginAt: user.lastLoginAt ?? undefined,
    };
  }
}
