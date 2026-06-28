import { Controller, Get, Post, Body, Query } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '../../../common/decorators/auth.decorator';
import { ContactFormDto, ShippingCalculateQueryDto } from '../dto/storefront.dto';
import { calculateShippingFee } from '../utils/storefront.utils';
import { FREE_SHIPPING_MIN, SHIPPING_FEE } from '../storefront.constants';

@ApiTags('DryTuch Store')
@Public()
@Controller('api')
export class StoreUtilityController {
  @Get('health')
  @ApiOperation({ summary: 'Storefront health check' })
  health() {
    return { status: 'ok', service: 'drytuch-store', timestamp: new Date().toISOString() };
  }

  @Get('shipping/calculate')
  @ApiOperation({ summary: 'Calculate shipping fee (₹499+ free)' })
  shipping(@Query() query: ShippingCalculateQueryDto) {
    const subtotal = Number(query.subtotal);
    const shippingFee = calculateShippingFee(subtotal);
    return {
      pincode: query.pincode ?? null,
      subtotal,
      shippingFee,
      total: subtotal + shippingFee,
      freeShippingMin: FREE_SHIPPING_MIN,
      flatFee: SHIPPING_FEE,
    };
  }

  @Post('contact')
  @ApiOperation({ summary: 'Contact form submit' })
  contact(@Body() dto: ContactFormDto) {
    return {
      message: 'Thank you — we will contact you soon',
      received: { name: dto.name, email: dto.email },
    };
  }
}
