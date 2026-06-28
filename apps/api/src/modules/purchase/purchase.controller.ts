import { Controller, Post, Body } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiCreatedResponse } from '@nestjs/swagger';
import { PurchaseService } from './purchase.service';
import { CreatePurchaseDto } from './dto/create-purchase.dto';
import { RequirePermissions } from '../../common/decorators/auth.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { GetTenantContext } from '../../common/decorators/tenant-context.decorator';
import { AuthenticatedUser, TenantContext } from '@gumasta/types';
import { ApiCommonErrors, ApiTenantAuth } from '../../common/decorators/swagger.decorator';

@ApiTags('Purchases')
@ApiTenantAuth()
@ApiCommonErrors()
@Controller('purchases')
export class PurchaseController {
  constructor(private readonly purchaseService: PurchaseService) {}

  @Post()
  @RequirePermissions('purchase.order.create')
  @ApiOperation({
    summary: 'Save purchase invoice (AI scan / manual)',
    description:
      'Confirms OCR or manual purchase draft. Posts stock IN for lines with tenantProductVariantId. Unmatched lines are saved without stock movement.',
  })
  @ApiCreatedResponse({
    schema: {
      example: {
        purchaseId: 'uuid',
        purchaseNo: 'PI-20260628-0001',
        grandTotal: 4200,
        stockPosted: true,
        unmatchedLines: 0,
      },
    },
  })
  createPurchase(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreatePurchaseDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.purchaseService.createPurchase(ctx, dto, user.id);
  }
}
