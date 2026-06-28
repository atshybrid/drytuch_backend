import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiParam,
  ApiOkResponse,
} from '@nestjs/swagger';
import { CategoryService } from './category.service';
import { CreateCategoryDto, UpdateCategoryDto, CategoryQueryDto } from './dto/category.dto';
import { RequirePermissions } from '../../../common/decorators/auth.decorator';
import { GetUser } from '../../../common/decorators/user.decorator';
import { AuthenticatedUser } from '@gumasta/types';
import { ApiCommonErrors } from '../../../common/decorators/swagger.decorator';

@ApiTags('Categories')
@ApiBearerAuth()
@ApiCommonErrors()
@Controller('master/categories')
export class CategoryController {
  constructor(private readonly categoryService: CategoryService) {}

  @Post()
  @RequirePermissions('master.category.create')
  @ApiOperation({
    summary: 'Create industry category',
    description:
      'Tenant users: industry auto-set from tenant. Platform: pass `industryId`. **Permission:** `master.category.create`',
  })
  create(@Body() dto: CreateCategoryDto, @GetUser() user: AuthenticatedUser) {
    return this.categoryService.create(dto, user);
  }

  @Get('tree')
  @RequirePermissions('master.category.read')
  @ApiOperation({
    summary: 'Category tree',
    description:
      'Tenant users see **only their industry** tree (e.g. Distributor → FMCG → Salt). Platform can pass `industryCode`.',
  })
  @ApiOkResponse({
    description: 'Nested tree with children',
    schema: {
      example: [
        {
          id: 'uuid',
          code: 'FMCG',
          name: 'FMCG',
          industry: { code: 'DISTRIBUTOR', name: 'Distributor' },
          children: [{ code: 'SALT', name: 'Salt', children: [] }],
        },
      ],
    },
  })
  findTree(
    @Query('search') search: string | undefined,
    @Query('industryCode') industryCode: string | undefined,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.categoryService.findTree(search, industryCode, user);
  }

  @Get()
  @RequirePermissions('master.category.read')
  @ApiOperation({
    summary: 'List categories (paginated)',
    description: 'Auto-filtered by tenant industry. Query `industryCode` for platform admin.',
  })
  findAll(@Query() query: CategoryQueryDto, @GetUser() user: AuthenticatedUser) {
    return this.categoryService.findAll(query, user);
  }

  @Get(':id/attribute-fields')
  @RequirePermissions('master.category.read')
  @ApiOperation({
    summary: 'Category extra fields schema',
    description:
      'Returns dynamic form fields for item create (e.g. Agri: germination%, technicalName, NPK). Walks up parent categories.',
  })
  @ApiParam({ name: 'id', format: 'uuid', description: 'Category ID (leaf or parent)' })
  findAttributeFields(@Param('id', ParseUUIDPipe) id: string) {
    return this.categoryService.findAttributeFields(id);
  }

  @Get(':id')
  @RequirePermissions('master.category.read')
  @ApiOperation({ summary: 'Get category by ID' })
  @ApiParam({ name: 'id', format: 'uuid' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.categoryService.findOne(id);
  }

  @Put(':id')
  @RequirePermissions('master.category.update')
  @ApiOperation({ summary: 'Update category' })
  @ApiParam({ name: 'id', format: 'uuid' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCategoryDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.categoryService.update(id, dto, user.id);
  }

  @Delete(':id')
  @RequirePermissions('master.category.delete')
  @ApiOperation({ summary: 'Soft delete category' })
  @ApiParam({ name: 'id', format: 'uuid' })
  remove(@Param('id', ParseUUIDPipe) id: string, @GetUser() user: AuthenticatedUser) {
    return this.categoryService.remove(id, user.id);
  }
}
