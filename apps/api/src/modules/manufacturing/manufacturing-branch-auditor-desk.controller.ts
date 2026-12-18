import { Body, Controller, Get, Param, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { GetTenantContext } from '../../common/decorators/tenant-context.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { RequireAnyPermissions } from '../../common/decorators/auth.decorator';
import { ApiCommonErrors, ApiTenantAuth } from '../../common/decorators/swagger.decorator';
import { AuthenticatedUser, TenantContext } from '@gumasta/types';
import { ManufacturingBranchAuditorDeskService } from './manufacturing-branch-auditor-desk.service';
import { ManufacturingBranchAuditService } from './manufacturing-branch-audit.service';
import { ManufacturingUploadService } from './manufacturing-upload.service';

@ApiTags('Manufacturing Branch auditor desk')
@ApiTenantAuth()
@ApiCommonErrors()
@Controller('manufacturing/branch-auditor-desk')
export class ManufacturingBranchAuditorDeskController {
  constructor(
    private readonly desk: ManufacturingBranchAuditorDeskService,
    private readonly audits: ManufacturingBranchAuditService,
    private readonly uploads: ManufacturingUploadService,
  ) {}

  @Get('me')
  @RequireAnyPermissions('manufacture.branch.audit', 'manufacture.manage')
  @ApiOperation({ summary: 'Auditor context — branches, visits, open audits' })
  me(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.desk.getMyContext(ctx.tenantId, user.id);
  }

  @Get('my-audits')
  @RequireAnyPermissions('manufacture.branch.audit', 'manufacture.manage')
  myAudits(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.desk.myAudits(ctx.tenantId, user.id);
  }

  @Post('branches/:branchId/visit')
  @RequireAnyPermissions('manufacture.branch.audit', 'manufacture.manage')
  visit(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('branchId') branchId: string,
    @Body() body: { latitude?: number; longitude?: number; notes?: string },
  ) {
    return this.desk.recordVisit(ctx.tenantId, user.id, branchId, body);
  }

  @Post('branches/:branchId/audits')
  @RequireAnyPermissions('manufacture.branch.audit', 'manufacture.manage')
  startAudit(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('branchId') branchId: string,
    @Body() body: { notes?: string; latitude?: number; longitude?: number },
  ) {
    return this.desk.startAudit(ctx.tenantId, user.id, branchId, body.notes, {
      latitude: body.latitude,
      longitude: body.longitude,
    });
  }

  @Get('branches/:branchId/staff')
  @RequireAnyPermissions('manufacture.branch.audit', 'manufacture.manage')
  branchStaff(@GetTenantContext() ctx: TenantContext, @Param('branchId') branchId: string) {
    return this.desk.listBranchStaff(ctx.tenantId, branchId);
  }

  @Get('travel-claims')
  @RequireAnyPermissions('manufacture.branch.audit.travel', 'manufacture.branch.audit', 'manufacture.manage')
  travelClaims(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.desk.listTravelClaims(ctx.tenantId, user.id);
  }

  @Post('travel-claims')
  @RequireAnyPermissions('manufacture.branch.audit.travel', 'manufacture.branch.audit', 'manufacture.manage')
  saveTravelClaim(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body()
    body: {
      id?: string;
      retailBranchId?: string;
      claimDate?: string;
      taAmount?: number;
      daAmount?: number;
      distanceKm?: number;
      notes?: string;
      proofUrl?: string;
      submit?: boolean;
    },
  ) {
    return this.desk.upsertTravelClaim(ctx.tenantId, user.id, body);
  }

  @Get('approvals')
  @RequireAnyPermissions(
    'manufacture.branch.audit.approve.accounts',
    'manufacture.branch.audit.approve.owner',
    'manufacture.manage',
  )
  approvals(@GetTenantContext() ctx: TenantContext, @Query('stage') stage?: string) {
    const s = stage === 'owner' ? 'owner' : 'accounts';
    return this.audits.listPendingApprovals(ctx.tenantId, s);
  }

  @Get('travel-claims/pending')
  @RequireAnyPermissions(
    'manufacture.branch.audit.approve.accounts',
    'manufacture.expense.approve',
    'manufacture.manage',
  )
  pendingTravel(@GetTenantContext() ctx: TenantContext) {
    return this.desk.listPendingTravelClaims(ctx.tenantId);
  }

  @Post('travel-claims/:id/approve')
  @RequireAnyPermissions(
    'manufacture.branch.audit.approve.accounts',
    'manufacture.expense.approve',
    'manufacture.manage',
  )
  approveTravel(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.desk.approveTravelClaim(ctx.tenantId, id, user.id);
  }

  @Post('travel-claims/:id/reject')
  @RequireAnyPermissions(
    'manufacture.branch.audit.approve.accounts',
    'manufacture.expense.approve',
    'manufacture.manage',
  )
  rejectTravel(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { reason?: string },
  ) {
    return this.desk.rejectTravelClaim(ctx.tenantId, id, user.id, body.reason);
  }

  @Post('travel-claims/proof-upload')
  @RequireAnyPermissions('manufacture.branch.audit.travel', 'manufacture.branch.audit', 'manufacture.manage')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024 } }))
  async uploadTravelProof(@GetTenantContext() ctx: TenantContext, @UploadedFile() file: Express.Multer.File) {
    const doc = await this.uploads.saveBranchDocument(file, ctx.tenantId);
    return { proofUrl: doc.url };
  }
}
