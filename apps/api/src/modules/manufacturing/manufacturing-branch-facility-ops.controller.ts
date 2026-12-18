import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import type { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ManufactureBranchOpsKind } from '@gumasta/database';
import { AuthenticatedUser, TenantContext } from '@gumasta/types';
import { GetTenantContext } from '../../common/decorators/tenant-context.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { RequireAnyPermissions } from '../../common/decorators/auth.decorator';
import { ApiCommonErrors, ApiTenantAuth } from '../../common/decorators/swagger.decorator';
import { ManufacturingBranchFacilityOpsService } from './manufacturing-branch-facility-ops.service';
import { ManufacturingUploadService } from './manufacturing-upload.service';
import {
  CreateBranchOpsCatalogItemDto,
  CreateBranchOpsLogDto,
  UpdateBranchOpsCatalogItemDto,
} from './dto/manufacturing-branch-facility-ops.dto';

@ApiTags('Manufacturing Branch Operations')
@ApiTenantAuth()
@ApiCommonErrors()
@Controller('manufacturing/branch-ops')
export class ManufacturingBranchFacilityOpsController {
  constructor(
    private readonly ops: ManufacturingBranchFacilityOpsService,
    private readonly uploads: ManufacturingUploadService,
  ) {}

  @Get('catalog')
  @RequireAnyPermissions('manufacture.manage')
  @ApiOperation({ summary: 'Admin — list all branch ops catalog items' })
  listCatalogAdmin(@GetTenantContext() ctx: TenantContext) {
    return this.ops.listCatalogAdmin(ctx.tenantId);
  }

  @Post('catalog')
  @RequireAnyPermissions('manufacture.manage')
  @ApiOperation({ summary: 'Admin — create tools / hygiene catalog item' })
  createCatalog(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateBranchOpsCatalogItemDto,
  ) {
    return this.ops.createCatalogItem(ctx.tenantId, user.id, dto);
  }

  @Patch('catalog/:id')
  @RequireAnyPermissions('manufacture.manage')
  updateCatalog(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBranchOpsCatalogItemDto,
  ) {
    return this.ops.updateCatalogItem(ctx.tenantId, id, dto);
  }

  @Get('compliance-overview')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.reports')
  @ApiOperation({
    summary: 'HQ — per-branch fleet km, tools/hygiene pending, documents & premises gaps',
  })
  complianceOverview(@GetTenantContext() ctx: TenantContext) {
    return this.ops.complianceOverview(ctx.tenantId);
  }

  @Get('desk')
  @RequireAnyPermissions('manufacture.branch.manage', 'manufacture.manage', 'manufacture.branch.sales')
  @ApiOperation({ summary: 'Branch desk — items with due/overdue status' })
  branchDesk(
    @GetTenantContext() ctx: TenantContext,
    @Query('retailBranchId') retailBranchId: string,
    @Query('kind') kind?: ManufactureBranchOpsKind,
  ) {
    return this.ops.branchDesk(ctx.tenantId, retailBranchId, kind);
  }

  @Get('logs')
  @RequireAnyPermissions('manufacture.branch.manage', 'manufacture.manage', 'manufacture.branch.sales')
  listLogs(
    @GetTenantContext() ctx: TenantContext,
    @Query('retailBranchId') retailBranchId: string,
    @Query('catalogItemId') catalogItemId?: string,
    @Query('kind') kind?: ManufactureBranchOpsKind,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
  ) {
    return this.ops.listLogs(ctx.tenantId, {
      retailBranchId,
      catalogItemId,
      kind,
      from,
      to,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('report-logs')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.reports')
  @ApiOperation({ summary: 'HQ — tools & hygiene logs with photos (all outlets or one branch)' })
  listReportLogs(
    @GetTenantContext() ctx: TenantContext,
    @Query('retailBranchId') retailBranchId?: string,
    @Query('catalogItemId') catalogItemId?: string,
    @Query('kind') kind?: ManufactureBranchOpsKind,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
  ) {
    return this.ops.listReportLogs(ctx.tenantId, {
      retailBranchId,
      catalogItemId,
      kind,
      from,
      to,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('compliance-report')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.reports')
  @ApiOperation({
    summary: 'Owner report — branch odometer + tools/hygiene submission matrix with photos',
  })
  complianceOwnerReport(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('retailBranchId') retailBranchId?: string,
  ) {
    if (!from?.trim()) throw new BadRequestException('from query param is required');
    return this.ops.complianceOwnerReport(ctx.tenantId, {
      from: from.trim(),
      to: to?.trim() || from.trim(),
      retailBranchId,
    });
  }

  @Get('compliance-report/export')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.reports')
  @ApiOperation({ summary: 'CSV export — summary, odometer, ops logs, or combined' })
  async exportComplianceOwnerReport(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('retailBranchId') retailBranchId?: string,
    @Query('section') section?: 'all' | 'odometer' | 'ops-logs' | 'ops-schedule' | 'summary',
    @Res({ passthrough: true }) res?: Response,
  ) {
    if (!from?.trim()) throw new BadRequestException('from query param is required');
    const report = await this.ops.complianceOwnerReport(ctx.tenantId, {
      from: from.trim(),
      to: to?.trim() || from.trim(),
      retailBranchId,
    });
    const { csv, filename } = this.ops.complianceOwnerReportCsv(report, section ?? 'all');
    res?.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res?.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return csv;
  }

  @Post('logs/photos')
  @RequireAnyPermissions('manufacture.branch.manage', 'manufacture.manage', 'manufacture.branch.sales')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload photo proof for branch ops log (tools / hygiene)' })
  uploadLogPhoto(
    @GetTenantContext() ctx: TenantContext,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.uploads.saveExpenseReceipt(file, ctx.tenantId);
  }

  @Post('logs')
  @RequireAnyPermissions('manufacture.branch.manage', 'manufacture.manage', 'manufacture.branch.sales')
  @ApiOperation({ summary: 'Record maintenance or hygiene work with photos' })
  createLog(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateBranchOpsLogDto,
  ) {
    return this.ops.createLog(ctx.tenantId, user.id, dto);
  }
}
