import { Controller, Post, Body, Get, Req, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthService } from './auth.service';
import { LoginDto, MobileLoginDto, RefreshTokenDto, RegisterUserDto, SetMpinDto } from './dto/auth.dto';
import { Public, RequirePermissions } from '../../common/decorators/auth.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { AuthenticatedUser } from '@gumasta/types';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login with email + password (web / admin)' })
  async login(@Body() dto: LoginDto, @Req() req: Request) {
    const result = await this.authService.login(
      dto,
      req.ip,
      req.headers['user-agent'],
    );
    return { message: 'Login successful', data: result };
  }

  @Public()
  @Post('login/mobile')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Mobile + MPIN login',
    description:
      'Tenant field app login. Demo Distributor: mobile `9100100001`, MPIN `1001`. Returns accessToken, permissions, tenantId, industry.',
  })
  async loginMobile(@Body() dto: MobileLoginDto, @Req() req: Request) {
    const result = await this.authService.loginWithMobile(
      dto,
      req.ip,
      req.headers['user-agent'],
    );
    return { message: 'Login successful', data: result };
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh access token' })
  async refresh(@Body() dto: RefreshTokenDto) {
    const tokens = await this.authService.refreshToken(dto.refreshToken);
    return { message: 'Token refreshed', data: tokens };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'User logout' })
  async logout(@Body() dto: RefreshTokenDto) {
    const result = await this.authService.logout(dto.refreshToken);
    return { message: result.message };
  }

  @Get('profile')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current user profile' })
  async profile(@GetUser() user: AuthenticatedUser) {
    const profile = await this.authService.getProfile(user.id);
    return { message: 'Profile retrieved', data: profile };
  }

  @Post('register')
  @ApiBearerAuth()
  @RequirePermissions('identity.user.create')
  @ApiOperation({ summary: 'Create staff user (email + password + mobile + MPIN)' })
  async register(@Body() dto: RegisterUserDto, @GetUser() user: AuthenticatedUser) {
    const newUser = await this.authService.register(dto, user.id);
    return { message: 'User registered successfully', data: newUser };
  }

  @Post('mpin')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Set or change MPIN for current user' })
  async setMpin(@Body() dto: SetMpinDto, @GetUser() user: AuthenticatedUser) {
    const result = await this.authService.setMpin(user.id, dto);
    return { message: result.message };
  }
}
