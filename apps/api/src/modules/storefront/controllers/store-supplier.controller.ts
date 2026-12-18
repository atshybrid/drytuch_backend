import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { Public } from '../../../common/decorators/auth.decorator';
import { StoreSupplierService, SupplierJwtPayload } from '../services/store-supplier.service';
import { StoreSupplierGuard } from '../guards/store-supplier.guard';

class SupplierLoginDto {
  mobile!: string;
  mpin!: string;
}

@ApiTags('Store Supplier Portal')
@Controller('supplier')
export class StoreSupplierPortalController {
  constructor(private readonly suppliers: StoreSupplierService) {}

  @Public()
  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Dropship supplier login (mobile + PIN)' })
  login(@Body() dto: SupplierLoginDto) {
    return this.suppliers.login(dto.mobile, dto.mpin);
  }

  @Public()
  @UseGuards(StoreSupplierGuard)
  @Get('orders')
  @ApiOperation({ summary: 'Paid orders containing this supplier dropship products' })
  orders(@Req() req: Request & { supplierAuth: SupplierJwtPayload }) {
    const { supplierId, tenantId } = req.supplierAuth;
    return this.suppliers.listOrdersForSupplier(supplierId, tenantId);
  }

  @Public()
  @UseGuards(StoreSupplierGuard)
  @Get('me')
  me(@Req() req: Request & { supplierAuth: SupplierJwtPayload }) {
    return { supplier: req.supplierAuth };
  }
}
