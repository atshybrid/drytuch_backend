import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { JwtPayload, AuthenticatedUser } from '@gumasta/types';
import { AuthRepository } from '../repositories/auth.repository';
import { mapToAuthenticatedUser } from '../mappers/auth-user.mapper';
import { assertAccountActive } from '../account-status.util';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly authRepository: AuthRepository,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_ACCESS_SECRET'),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    const user = await this.authRepository.findUserById(payload.sub);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    assertAccountActive(user);

    const permissions = this.authRepository.extractPermissions(user.userRoles);
    const roles = this.authRepository.extractRoles(user.userRoles);

    return mapToAuthenticatedUser(user, permissions, roles);
  }
}
