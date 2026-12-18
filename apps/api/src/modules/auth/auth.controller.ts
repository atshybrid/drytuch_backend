import { Controller, Post, Body, Get, Patch, Req, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthService } from './auth.service';
import {
  CheckMobileDto,
  LoginDto,
  MobileLoginDto,
  OtpMpinDto,
  RefreshTokenDto,
  RegisterUserDto,
  RequestMobileOtpDto,
  SetMpinDto,
  UpdateMobilePreferencesDto,
  VerifyMobileOtpDto,
  VerifyMpinDto,
} from './dto/auth.dto';
import { MobileOtpService } from './mobile-otp.service';
import { Public, RequirePermissions } from '../../common/decorators/auth.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { AuthenticatedUser } from '@gumasta/types';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly mobileOtp: MobileOtpService,
  ) {}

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

  @Patch('mobile/preferences')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Save mobile app language preference' })
  async updateMobilePreferences(
    @GetUser() user: AuthenticatedUser,
    @Body() dto: UpdateMobilePreferencesDto,
  ) {
    const profile = await this.authService.updateMobilePreferences(user.id, dto.preferredLanguage);
    return { message: 'Preferences saved', data: profile };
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

  @Post('mpin/verify')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify MPIN for current user (step-up before sensitive actions)' })
  async verifyMpin(@Body() dto: VerifyMpinDto, @GetUser() user: AuthenticatedUser) {
    const result = await this.authService.verifyMpin(user.id, dto.mpin);
    return { message: result.message };
  }

  @Public()
  @Post('mobile/check')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check if mobile number is registered (login pre-check)' })
  async checkMobile(@Body() dto: CheckMobileDto) {
    const data = await this.mobileOtp.checkMobile(dto.mobile, dto.industryCode, dto.tenantId);
    return { message: 'Mobile check complete', data };
  }

  @Public()
  @Post('mobile/otp/request')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request OTP for mobile app verification (WhatsApp)' })
  async requestMobileOtp(@Body() dto: RequestMobileOtpDto) {
    const data = await this.mobileOtp.requestOtp(dto.mobile);
    return { message: data.message, data };
  }

  @Public()
  @Post('mobile/otp/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify mobile OTP' })
  async verifyMobileOtp(@Body() dto: VerifyMobileOtpDto) {
    const data = await this.mobileOtp.verifyOtp(dto.mobile, dto.otp);
    return { message: 'OTP verified', data };
  }

  @Public()
  @Post('mobile/mpin/setup')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set MPIN after OTP verification (first-time / reset)' })
  async setupMpinWithOtp(@Body() dto: OtpMpinDto) {
    const result = await this.mobileOtp.setupMpinWithOtp(dto.mobile, dto.otp, dto.mpin);
    return { message: result.message };
  }

  @Public()
  @Post('mobile/mpin/reset')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset MPIN with OTP (forgot MPIN)' })
  async resetMpinWithOtp(@Body() dto: OtpMpinDto) {
    const result = await this.mobileOtp.resetMpinWithOtp(dto.mobile, dto.otp, dto.mpin);
    return { message: result.message };
  }
}
