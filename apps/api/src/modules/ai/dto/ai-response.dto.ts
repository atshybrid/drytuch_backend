import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AiCapabilitiesResponseDto {
  @ApiProperty()
  paddleOcr!: boolean;

  @ApiProperty()
  whisper!: boolean;

  @ApiProperty()
  gemini!: boolean;

  @ApiProperty({ example: 'http://localhost:8000' })
  aiServiceUrl!: string;
}

export class OcrRawLineDto {
  @ApiProperty({ example: 'Tata Salt 1kg    10    22.00    220.00' })
  text!: string;

  @ApiProperty({
    example: true,
    description: 'Heuristic: line has product text + qty/rate numbers (not header/footer)',
  })
  isLikelyItemLine!: boolean;
}

export class OcrRawTextResponseDto {
  @ApiProperty({ description: 'Full OCR text joined by newlines' })
  text!: string;

  @ApiProperty({ type: [OcrRawLineDto] })
  lines!: OcrRawLineDto[];

  @ApiProperty({ example: 'paddleocr' })
  engine!: string;

  @ApiProperty({ example: 12 })
  lineCount!: number;
}

export class PurchaseLineDraftDto {
  @ApiProperty()
  productName!: string;

  @ApiProperty()
  qty!: number;

  @ApiPropertyOptional()
  rate?: number | null;

  @ApiPropertyOptional()
  matchedVariantId?: string | null;

  @ApiPropertyOptional()
  matchedProductName?: string | null;

  @ApiPropertyOptional()
  matchConfidence?: number;
}

export class PurchaseDraftResponseDto {
  @ApiPropertyOptional()
  vendorName?: string | null;

  @ApiPropertyOptional()
  invoiceNo?: string | null;

  @ApiPropertyOptional({ example: '2026-04-01' })
  invoiceDate?: string | null;

  @ApiProperty({ type: [PurchaseLineDraftDto] })
  lines!: PurchaseLineDraftDto[];

  @ApiPropertyOptional()
  grandTotal?: number | null;

  @ApiProperty({ example: 0.85 })
  confidence!: number;

  @ApiPropertyOptional()
  matchedVendorId?: string | null;

  @ApiPropertyOptional({ example: 'paddleocr' })
  ocrEngine?: string;
}

export class SalesLineDraftDto {
  @ApiProperty()
  productName!: string;

  @ApiProperty()
  qty!: number;

  @ApiPropertyOptional()
  sellingPrice?: number | null;

  @ApiPropertyOptional()
  matchedVariantId?: string | null;
}

export class SalesDraftResponseDto {
  @ApiPropertyOptional()
  customerName?: string | null;

  @ApiProperty({ type: [SalesLineDraftDto] })
  lines!: SalesLineDraftDto[];

  @ApiPropertyOptional()
  transcript?: string | null;

  @ApiProperty({ example: 0.82 })
  confidence!: number;
}

export class AssistantAnswerResponseDto {
  @ApiProperty({ example: 'మీ బిజినెస్ లో ₹45,200 dues ఉన్నాయి...' })
  answer!: string;

  @ApiProperty({ enum: ['te', 'hi', 'en'] })
  language!: string;

  @ApiProperty({ type: [String], example: ['View dues list'] })
  suggestedActions!: string[];

  @ApiProperty({ example: 0.9 })
  confidence!: number;
}
