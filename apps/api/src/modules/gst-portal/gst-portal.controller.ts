import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../common/decorators/auth.decorator';
import { GetTenantContext } from '../../common/decorators/tenant-context.decorator';
import type { TenantContext } from '@gumasta/types';
import { GstPortalOtpRequestDto, GstPortalOtpVerifyDto, GstPortalGstr1SaveDto } from './dto/gst-portal.dto';
import { GstPortalService } from './gst-portal.service';

@ApiTags('GST Portal')
@Controller('manufacturing/gst/portal')
export class GstPortalController {
  constructor(private readonly portal: GstPortalService) {}

  @Get('status')
  @RequirePermissions('manufacture.read')
  @ApiOperation({ summary: 'GST portal connection status' })
  status(@GetTenantContext() ctx: TenantContext) {
    return this.portal.getStatus(ctx.tenantId);
  }

  @Post('otp/request')
  @RequirePermissions('manufacture.ledger')
  @ApiOperation({ summary: 'Request OTP on GST portal registered mobile/email' })
  requestOtp(@GetTenantContext() ctx: TenantContext, @Body() dto: GstPortalOtpRequestDto) {
    return this.portal.requestOtp(ctx.tenantId, dto.username);
  }

  @Post('otp/verify')
  @RequirePermissions('manufacture.ledger')
  @ApiOperation({ summary: 'Verify OTP and establish GST portal session' })
  verifyOtp(@GetTenantContext() ctx: TenantContext, @Body() dto: GstPortalOtpVerifyDto) {
    return this.portal.verifyOtp(ctx.tenantId, dto.otp);
  }

  @Post('logout')
  @RequirePermissions('manufacture.ledger')
  @ApiOperation({ summary: 'Disconnect GST portal session' })
  logout(@GetTenantContext() ctx: TenantContext) {
    return this.portal.logout(ctx.tenantId);
  }

  @Post('gstr1/save')
  @RequirePermissions('manufacture.ledger')
  @ApiOperation({ summary: 'Save GSTR-1 draft to GST portal (requires active session)' })
  saveGstr1(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: GstPortalGstr1SaveDto,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.portal.saveGstr1Draft(
      ctx.tenantId,
      dto.from ?? from,
      dto.to ?? to,
      dto.retPeriod,
    );
  }
}
