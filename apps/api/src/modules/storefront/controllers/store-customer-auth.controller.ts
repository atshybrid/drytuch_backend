import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsEmail,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Public } from '../../../common/decorators/auth.decorator';
import { StoreCustomerAuthService } from '../services/store-customer-auth.service';
import { StoreOrdersService } from '../services/store-orders.service';
import {
  StoreCustomerGuard,
  type StoreCustomerJwtPayload,
} from '../guards/store-customer.guard';

class GoogleLoginDto {
  @ApiProperty({ description: 'Google ID token from GIS' })
  @IsString()
  @MinLength(20)
  idToken!: string;
}

class RegisterDto {
  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  password!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;
}

class PasswordLoginDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  password!: string;
}

class UpdateProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;
}

class SetPasswordDto {
  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  password!: string;
}

@ApiTags('Ecommerce Storefront')
@Controller('api/auth')
export class StoreCustomerAuthController {
  constructor(
    private readonly customers: StoreCustomerAuthService,
    private readonly orders: StoreOrdersService,
  ) {}

  @Post('register')
  @Public()
  @ApiOperation({ summary: 'Create shop customer account with email + password' })
  register(@Body() dto: RegisterDto) {
    return this.customers.register(dto);
  }

  @Post('login')
  @Public()
  @ApiOperation({ summary: 'Shop customer login with email or mobile + password' })
  login(@Body() dto: PasswordLoginDto) {
    return this.customers.loginWithPassword(dto);
  }

  @Post('google')
  @Public()
  @ApiOperation({ summary: 'Shop customer login with Google (Gmail)' })
  google(@Body() dto: GoogleLoginDto) {
    return this.customers.loginWithGoogle(dto.idToken);
  }

  @Get('me')
  @Public()
  @UseGuards(StoreCustomerGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Signed-in shop customer profile' })
  me(@Req() req: { storeCustomer: StoreCustomerJwtPayload }) {
    return this.customers.getProfile(req.storeCustomer.sub);
  }

  @Patch('me')
  @Public()
  @UseGuards(StoreCustomerGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update shop customer profile' })
  updateMe(
    @Req() req: { storeCustomer: StoreCustomerJwtPayload },
    @Body() dto: UpdateProfileDto,
  ) {
    return this.customers.updateProfile(req.storeCustomer.sub, dto);
  }

  @Post('password')
  @Public()
  @UseGuards(StoreCustomerGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Set or change account password' })
  setPassword(
    @Req() req: { storeCustomer: StoreCustomerJwtPayload },
    @Body() dto: SetPasswordDto,
  ) {
    return this.customers.setPassword(req.storeCustomer.sub, dto.password);
  }

  @Get('orders')
  @Public()
  @UseGuards(StoreCustomerGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List orders for signed-in shop customer' })
  myOrders(
    @Req() req: { storeCustomer: StoreCustomerJwtPayload },
    @Query('limit') limit?: string,
  ) {
    const parsed = limit ? Number(limit) : 20;
    return this.orders.listForCustomerEmail(req.storeCustomer.email, parsed);
  }
}
