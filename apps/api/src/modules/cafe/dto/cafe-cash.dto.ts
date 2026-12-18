import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class OpenCafeCounterDto {
  @ApiPropertyOptional({ example: '2026-03-19' })
  @IsOptional()
  @IsString()
  businessDate?: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  openingCash!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CloseCafeCounterDto {
  @ApiProperty()
  @IsNumber()
  @Min(0)
  actualCash!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  explanation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  idempotencyKey?: string;

  @ApiPropertyOptional({ description: 'Why the prior shift is being closed late' })
  @IsOptional()
  @IsString()
  lateCloseReason?: string;
}

export class UpsertCafeCashSessionDto {
  @ApiProperty({ example: '2026-03-19' })
  @IsString()
  businessDate!: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  openingCash!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class SubmitCafeCashHandoverDto {
  @ApiProperty({ example: '2026-03-19' })
  @IsString()
  businessDate!: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  actualCash!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  explanation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}

export class ReceiveCafeCashHandoverDto {
  @ApiProperty({ description: 'Physical cash counted by manager' })
  @IsNumber()
  @Min(0)
  receivedCash!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  managerNotes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}

export class ReviewCafeCashHandoverDto {
  @ApiProperty()
  @IsString()
  reason!: string;
}

export class CreateCafeBankDepositDto {
  @ApiProperty()
  @IsNumber()
  @Min(0.01)
  amount!: number;

  @ApiProperty({ description: 'Bank account master id (required)' })
  @IsString()
  bankAccountId!: string;

  @ApiPropertyOptional({ description: 'Deprecated — derived from bank account' })
  @IsOptional()
  @IsString()
  bankName?: string;

  @ApiProperty()
  @IsString()
  depositDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  referenceNo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  slipUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}

export class CreateCafeExpenseDto {
  @ApiProperty()
  @IsString()
  category!: string;

  @ApiProperty()
  @IsNumber()
  @Min(0.01)
  amount!: number;

  @ApiProperty({ example: 'CASH' })
  @IsString()
  paymentMethod!: string;

  @ApiProperty()
  @IsString()
  expenseDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  vendor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  receiptUrl?: string;

  @ApiPropertyOptional({ description: 'Required when payment is UPI, BANK, or CARD' })
  @IsOptional()
  @IsString()
  bankAccountId?: string;
}
