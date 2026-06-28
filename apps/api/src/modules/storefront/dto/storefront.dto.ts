import {
  IsString,
  IsEmail,
  IsArray,
  ValidateNested,
  IsInt,
  Min,
  IsOptional,
  IsBoolean,
  IsNumber,
  IsEnum,
  IsUUID,
  Matches,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StoreOrderStatus } from '@gumasta/database';

export class ProductListQueryDto {
  @ApiPropertyOptional({ example: 'dry-fruits' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ example: 'true' })
  @IsOptional()
  @IsString()
  featured?: string;

  @ApiPropertyOptional({ example: 'almond' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;
}

export class OrderItemDto {
  @ApiProperty()
  @IsUUID()
  productId!: string;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
  quantity!: number;
}

export class CreateStoreOrderDto {
  @ApiProperty({ example: 'Ravi Kumar' })
  @IsString()
  customerName!: string;

  @ApiProperty({ example: 'ravi@email.com' })
  @IsEmail()
  customerEmail!: string;

  @ApiProperty({ example: '9876543210' })
  @Matches(/^[6-9]\d{9}$/)
  customerPhone!: string;

  @ApiProperty()
  @IsString()
  shippingAddress!: string;

  @ApiProperty({ example: 'Hyderabad' })
  @IsString()
  shippingCity!: string;

  @ApiProperty({ example: 'Telangana' })
  @IsString()
  shippingState!: string;

  @ApiProperty({ example: '500034' })
  @Matches(/^\d{6}$/)
  shippingPincode!: string;

  @ApiProperty({ type: [OrderItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items!: OrderItemDto[];
}

export class TrackOrderQueryDto {
  @ApiProperty({ example: 'DT-M5X2K-AB3C' })
  @IsString()
  orderNumber!: string;

  @ApiProperty({ example: 'ravi@email.com' })
  @IsEmail()
  email!: string;
}

export class RazorpayCreateDto {
  @ApiProperty()
  @IsUUID()
  orderId!: string;
}

export class RazorpayVerifyDto {
  @ApiProperty()
  @IsUUID()
  orderId!: string;

  @ApiProperty()
  @IsString()
  razorpayOrderId!: string;

  @ApiProperty()
  @IsString()
  razorpayPaymentId!: string;

  @ApiProperty()
  @IsString()
  razorpaySignature!: string;
}

export class ShippingCalculateQueryDto {
  @ApiPropertyOptional({ example: '500034' })
  @IsOptional()
  @IsString()
  pincode?: string;

  @ApiProperty({ example: 300 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  subtotal!: number;
}

export class ContactFormDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  message!: string;
}

export class AdminLoginDto {
  @ApiProperty({ example: '9100100005' })
  @Matches(/^[6-9]\d{9}$/)
  mobile!: string;

  @ApiProperty({ example: '1005' })
  @Matches(/^\d{4,6}$/)
  mpin!: string;
}

export class AdminProductDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty()
  @IsUUID()
  categoryId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  price!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  compareAt?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  weight?: number;

  @ApiPropertyOptional({ example: 'g' })
  @IsOptional()
  @IsString()
  unit?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  stock?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  image?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class AdminCategoryDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  image?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  sortOrder?: number;
}

export class AdminOrderStatusDto {
  @ApiProperty({ enum: StoreOrderStatus })
  @IsEnum(StoreOrderStatus)
  status!: StoreOrderStatus;
}
