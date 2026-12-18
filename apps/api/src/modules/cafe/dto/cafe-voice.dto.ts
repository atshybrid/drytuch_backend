import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, Min, MinLength } from 'class-validator';

export enum CafeVoiceCommandAction {
  ADD_ITEM = 'ADD_ITEM',
  REMOVE_ITEM = 'REMOVE_ITEM',
  UPDATE_QUANTITY = 'UPDATE_QUANTITY',
  CLEAR_ITEM = 'CLEAR_ITEM',
  CLEAR_CART = 'CLEAR_CART',
  UNDO = 'UNDO',
}

export class CafeVoiceCommandDto {
  @ApiProperty()
  @IsUUID()
  sessionId!: string;

  @ApiProperty({ description: 'Client-generated idempotency key per utterance/command' })
  @IsString()
  @MinLength(8)
  commandId!: string;

  @ApiProperty({ enum: CafeVoiceCommandAction })
  @IsEnum(CafeVoiceCommandAction)
  action!: CafeVoiceCommandAction;

  @ApiPropertyOptional({ description: 'Spoken item name when menuItemId is not yet resolved' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  spokenName?: string;

  @ApiPropertyOptional({ description: 'Must be validated server-side against tenant menu' })
  @IsOptional()
  @IsUUID()
  menuItemId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(99)
  quantity?: number;

  @ApiPropertyOptional({ description: 'Required after voice confirm for remove/clear' })
  @IsOptional()
  confirmDestructive?: boolean;
}
