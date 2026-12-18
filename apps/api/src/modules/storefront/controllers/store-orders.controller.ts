import { Body, Controller, Get, Post, Query, HttpCode, HttpStatus, Req } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '../../../common/decorators/auth.decorator';
import { CreateStoreOrderDto, TrackOrderQueryDto } from '../dto/storefront.dto';
import { StoreOrdersService } from '../services/store-orders.service';

function orderRequestMeta(req: Request) {
  const forwarded = req.headers['x-forwarded-for'];
  const clientIp =
    (typeof forwarded === 'string' ? forwarded.split(',')[0]?.trim() : undefined) ||
    req.ip ||
    undefined;
  const userAgent = req.headers['user-agent'];
  return {
    clientIp,
    userAgent: userAgent?.slice(0, 500),
  };
}

@ApiTags('Ecommerce Storefront')
@Public()
@Controller('api/orders')
export class StoreOrdersController {
  constructor(private readonly orders: StoreOrdersService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create customer order (before payment)' })
  create(@Body() dto: CreateStoreOrderDto, @Req() req: Request) {
    return this.orders.create(dto, orderRequestMeta(req));
  }

  @Get()
  @ApiOperation({ summary: 'Track order by orderNumber + email' })
  track(@Query() query: TrackOrderQueryDto) {
    return this.orders.track(query);
  }
}
