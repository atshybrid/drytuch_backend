import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { RequirePermissions } from '../../common/decorators/auth.decorator';
import {
  ProvisionWorkspaceDto,
  UpdateWorkspacePlatformDto,
  WorkspacePlatformService,
} from './workspace-platform.service';

class ProvisionWorkspaceBody implements ProvisionWorkspaceDto {
  @ApiPropertyOptional({ example: 'housefirst' })
  @IsOptional()
  @Matches(/^[a-z0-9-]+$/)
  slug?: string;

  @ApiProperty({ example: '9876543210' })
  @IsString()
  @Matches(/^[6-9][0-9]{9}$/)
  adminMobile!: string;

  @ApiProperty({ example: '2468', minLength: 4, maxLength: 6 })
  @IsString()
  @MinLength(4)
  @MaxLength(6)
  adminMpin!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  adminFirstName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  adminLastName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  adminEmail?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  seedStarterUnits?: boolean;

  @ApiPropertyOptional({ example: 'housefirst.in' })
  @IsOptional()
  @IsString()
  customDomain?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tagline?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  primaryColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  accentColor?: string;
}

class UpdateWorkspacePlatformBody implements UpdateWorkspacePlatformDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  propertyName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[a-z0-9-]+$/)
  slug?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customDomain?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tagline?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  primaryColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  accentColor?: string;
}

@ApiTags('Platform — Workspace Rent')
@ApiBearerAuth()
@Controller('api/platform/workspaces')
export class WorkspacePlatformController {
  constructor(private readonly platform: WorkspacePlatformService) {}

  @Get()
  @RequirePermissions('tenant.read')
  @ApiOperation({ summary: 'List all provisioned workspaces (SuperAdmin)' })
  list() {
    return this.platform.listWorkspaces();
  }

  @Get(':tenantId')
  @RequirePermissions('tenant.read')
  @ApiOperation({ summary: 'Get workspace provisioning status & stats' })
  get(@Param('tenantId', ParseUUIDPipe) tenantId: string) {
    return this.platform.getWorkspace(tenantId);
  }

  @Post(':tenantId/provision')
  @RequirePermissions('tenant.update')
  @ApiOperation({
    summary: 'Provision workspace — admin user, settings, optional starter units',
  })
  provision(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() dto: ProvisionWorkspaceBody,
  ) {
    return this.platform.provisionWorkspace(tenantId, dto);
  }

  @Put(':tenantId')
  @RequirePermissions('tenant.update')
  @ApiOperation({ summary: 'Update workspace slug, domain, branding' })
  update(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() dto: UpdateWorkspacePlatformBody,
  ) {
    return this.platform.updateWorkspace(tenantId, dto);
  }
}
