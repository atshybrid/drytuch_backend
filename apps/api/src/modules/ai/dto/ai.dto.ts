import { IsEnum, IsOptional, IsString, IsUUID, IsNumber, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AssistantAskDto {
  @ApiProperty({
    example: 'ఈరోజు business ఎంత? ఎవరికి due ఉంది?',
    description: 'Question in Telugu, Hindi, or English',
  })
  @IsString()
  question!: string;

  @ApiPropertyOptional({ enum: ['te', 'en', 'hi', 'auto'], default: 'auto' })
  @IsOptional()
  @IsEnum(['te', 'en', 'hi', 'auto'])
  language?: 'te' | 'en' | 'hi' | 'auto';
}

export class ResolveProductDto {
  @ApiProperty({ example: 'tea powder', description: 'Spoken or typed product phrase' })
  @IsString()
  query!: string;

  @ApiPropertyOptional({ example: 8 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  limit?: number;
}

export class LearnAliasDto {
  @ApiProperty({ description: 'Tenant product id (not variant)' })
  @IsUUID()
  productId!: string;

  @ApiProperty({ example: 'tep powder', description: 'What the user said — saved for next voice match' })
  @IsString()
  alias!: string;

  @ApiPropertyOptional({ description: 'Optional variant id for audit' })
  @IsOptional()
  @IsUUID()
  variantId?: string;
}

export class SmartParseDto {
  @ApiProperty({
    example: 'రాము కిరాణా ki rendu kilo tep powder rendu kilo sugar',
    description: 'User-edited or raw transcript — Gemini corrects using shop catalog',
  })
  @IsString()
  transcript!: string;

  @ApiPropertyOptional({ enum: ['te', 'en', 'hi', 'auto'], default: 'te' })
  @IsOptional()
  @IsEnum(['te', 'en', 'hi', 'auto'])
  language?: 'te' | 'en' | 'hi' | 'auto';
}
