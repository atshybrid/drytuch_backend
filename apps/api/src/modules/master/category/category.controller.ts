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
import {
  CreateCategoryDto,
  UpdateCategoryDto,
  CategoryQueryDto,
  CreateCategoryAttributeFieldDto,
  UpdateCategoryAttributeFieldDto,
} from './dto/category.dto';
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
      'Tenant users see **only their industry** tree. Platform can pass `industryCode`.',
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
  @ApiOperation({ summary: 'List categories (paginated)' })
  findAll(@Query() query: CategoryQueryDto, @GetUser() user: AuthenticatedUser) {
    return this.categoryService.findAll(query, user);
  }

  @Get(':id/attribute-fields')
  @RequirePermissions('master.category.read')
  @ApiOperation({
    summary: 'Category extra fields schema (walks parents)',
    description:
      'Dynamic form fields for item create (e.g. Agri: germination%, technicalName, NPK).',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  findAttributeFields(@Param('id', ParseUUIDPipe) id: string) {
    return this.categoryService.findAttributeFields(id);
  }

  @Get(':id/attribute-fields/own')
  @RequirePermissions('master.category.read')
  @ApiOperation({ summary: 'Attribute fields on this category only' })
  listOwnAttributeFields(@Param('id', ParseUUIDPipe) id: string) {
    return this.categoryService.listOwnAttributeFields(id);
  }

  @Post(':id/attribute-fields')
  @RequirePermissions('master.category.update')
  @ApiOperation({
    summary: 'Add billing / item attribute field',
    description: 'e.g. technicalName for Agri pesticides — used on tenant products / billing.',
  })
  createAttributeField(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCategoryAttributeFieldDto,
  ) {
    return this.categoryService.createAttributeField(id, dto);
  }

  @Put('attribute-fields/:fieldId')
  @RequirePermissions('master.category.update')
  @ApiOperation({ summary: 'Update category attribute field' })
  updateAttributeField(
    @Param('fieldId', ParseUUIDPipe) fieldId: string,
    @Body() dto: UpdateCategoryAttributeFieldDto,
  ) {
    return this.categoryService.updateAttributeField(fieldId, dto);
  }

  @Delete('attribute-fields/:fieldId')
  @RequirePermissions('master.category.delete')
  @ApiOperation({ summary: 'Deactivate category attribute field' })
  removeAttributeField(@Param('fieldId', ParseUUIDPipe) fieldId: string) {
    return this.categoryService.removeAttributeField(fieldId);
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
