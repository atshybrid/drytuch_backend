import { Controller, Get, Post, Delete, Body, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiHeader } from '@nestjs/swagger';
import { TagService } from './tag.service';
import { CreateTagDto } from './dto/tag.dto';
import { RequirePermissions } from '../../../common/decorators/auth.decorator';
import { GetUser } from '../../../common/decorators/user.decorator';
import { GetTenantContext } from '../../../common/decorators/tenant-context.decorator';
import { AuthenticatedUser, TenantContext } from '@gumasta/types';

@ApiTags('Business Partners')
@ApiBearerAuth()
@ApiHeader({ name: 'x-tenant-id', required: false })
@Controller('partner-tags')
export class TagController {
  constructor(private readonly tagService: TagService) {}

  @Post()
  @RequirePermissions('partner.update')
  @ApiOperation({ summary: 'Create partner tag' })
  create(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateTagDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.tagService.create(ctx, dto, user.id);
  }

  @Get()
  @RequirePermissions('partner.read')
  @ApiOperation({ summary: 'List partner tags' })
  findAll(@GetTenantContext() ctx: TenantContext) {
    return this.tagService.findAll(ctx);
  }

  @Delete(':id')
  @RequirePermissions('partner.update')
  @ApiOperation({ summary: 'Delete partner tag' })
  remove(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.tagService.remove(ctx, id);
  }
}
