import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class CafeVoiceTranscribeDto {
  @ApiProperty()
  @IsString()
  @MinLength(100)
  audioBase64!: string;

  @ApiPropertyOptional({ example: 'audio/mp4' })
  @IsOptional()
  @IsString()
  mimeType?: string;

  @ApiPropertyOptional({ description: 'Short menu hint for STT (not full catalog)' })
  @IsOptional()
  @IsString()
  menuHint?: string;
}

export class CafeVoiceIntentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  transcript?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  audioBase64?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mimeType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  menuHint?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  hasPendingCandidates?: boolean;
}

/** One round-trip: STT → intent → cart command (counter speed). */
export class CafeVoiceUtteranceDto {
  @ApiProperty()
  @IsUUID()
  sessionId!: string;

  @ApiProperty({ description: 'Client idempotency key per spoken utterance' })
  @IsString()
  @MinLength(8)
  commandId!: string;

  @ApiPropertyOptional({ description: 'Skip Whisper when transcript already known' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  transcript?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(100)
  audioBase64?: string;

  @ApiPropertyOptional({ example: 'audio/mp4' })
  @IsOptional()
  @IsString()
  mimeType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  menuHint?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  hasPendingCandidates?: boolean;
}
