import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class GenerateCafeVoiceAliasesDto {
  @ApiPropertyOptional({ description: 'Single item; omit to refresh whole active menu' })
  @IsOptional()
  @IsUUID()
  menuItemId?: string;

  @ApiPropertyOptional({ description: 'Replace existing AI_GENERATED aliases for targeted items' })
  @IsOptional()
  @IsBoolean()
  regenerate?: boolean;

  @ApiPropertyOptional({ description: 'Max menu items per LLM request (batched)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(40)
  batchSize?: number;
}
