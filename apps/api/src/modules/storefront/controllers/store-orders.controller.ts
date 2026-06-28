import { Body, Controller, Get, Post, Query, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '../../../common/decorators/auth.decorator';
import { CreateStoreOrderDto, TrackOrderQueryDto } from '../dto/storefront.dto';
import { StoreOrdersService } from '../services/store-orders.service';

@ApiTags('DryTuch Store')
@Public()
@Controller('api/orders')
export class StoreOrdersController {
  constructor(private readonly orders: StoreOrdersService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create customer order (before payment)' })
  create(@Body() dto: CreateStoreOrderDto) {
    return this.orders.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Track order by orderNumber + email' })
  track(@Query() query: TrackOrderQueryDto) {
    return this.orders.track(query);
  }
}
