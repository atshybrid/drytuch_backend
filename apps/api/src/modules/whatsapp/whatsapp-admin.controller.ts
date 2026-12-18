import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsArray, IsOptional, IsString, Matches } from 'class-validator';
import { RequirePermissions } from '../../common/decorators/auth.decorator';
import { WhatsAppAdminService } from './whatsapp-admin.service';

class EnsureTemplatesBody {
  @ApiProperty({ example: 'ECOMMERCE', description: 'Industry code or ALL' })
  @IsString()
  industry!: string;
}

class TestTemplateBody {
  @ApiProperty({ example: '9502337775' })
  @IsString()
  @Matches(/^[6-9][0-9]{9}$/)
  to!: string;

  @ApiProperty({ example: 'hello_test' })
  @IsString()
  templateName!: string;

  @ApiProperty({ example: 'en' })
  @IsString()
  language!: string;

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  bodyParams?: string[];
}

@ApiTags('Platform — WhatsApp')
@ApiBearerAuth()
@Controller('api/platform/whatsapp')
export class WhatsAppAdminController {
  constructor(private readonly admin: WhatsAppAdminService) {}

  @Get('status')
  @RequirePermissions('tenant.read')
  @ApiOperation({ summary: 'Global WhatsApp config + webhook URL (Gumasta WABA)' })
  status() {
    return this.admin.status();
  }

  @Get('industries')
  @RequirePermissions('tenant.read')
  @ApiOperation({ summary: 'Industry codes for template bundles' })
  industries() {
    return this.admin.industries();
  }

  @Get('templates')
  @RequirePermissions('tenant.read')
  @ApiOperation({ summary: 'List required templates vs Meta approval status' })
  templates(@Query('industry') industry?: string) {
    return this.admin.templates(industry ?? 'ALL');
  }

  @Post('templates/ensure')
  @RequirePermissions('tenant.update')
  @ApiOperation({
    summary: 'Create missing Meta templates for an industry (PENDING until Meta approves)',
  })
  ensure(@Body() body: EnsureTemplatesBody) {
    return this.admin.ensure(body.industry);
  }

  @Post('templates/test')
  @RequirePermissions('tenant.update')
  @ApiOperation({ summary: 'Send one approved template to a test mobile (utility templates)' })
  test(@Body() body: TestTemplateBody) {
    return this.admin.testTemplate(body);
  }
}
