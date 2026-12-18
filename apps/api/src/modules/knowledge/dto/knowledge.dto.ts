import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { KnowledgeTrainingExampleStatus } from '@prisma/client';

class TrainingMessageDto {
  @IsString()
  role!: string;

  @IsString()
  content!: string;
}

export class KnowledgeSearchDto {
  @ApiProperty()
  @IsString()
  @MaxLength(2000)
  q!: string;

  @ApiPropertyOptional({ default: 6 })
  @IsOptional()
  @IsInt()
  @Min(1)
  limit?: number;
}

export class KnowledgeTenantDocumentDto {
  @ApiProperty()
  @IsString()
  @MaxLength(255)
  title!: string;

  @ApiProperty({ description: 'Markdown or plain text SOP body' })
  @IsString()
  @MaxLength(100_000)
  body!: string;

  @ApiPropertyOptional({ default: 'en' })
  @IsOptional()
  @IsString()
  lang?: string;
}

export class KnowledgeRecordTrainingDto {
  @ApiProperty({ type: [TrainingMessageDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TrainingMessageDto)
  messages!: TrainingMessageDto[];

  @ApiPropertyOptional()
  @IsOptional()
  sourceSessionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  qualityScore?: number;
}

export class KnowledgeTrainingPatchDto {
  @ApiPropertyOptional({ enum: KnowledgeTrainingExampleStatus })
  @IsOptional()
  @IsEnum(KnowledgeTrainingExampleStatus)
  status?: KnowledgeTrainingExampleStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  anonymized?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  qualityScore?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}
