import { Type } from 'class-transformer';
import { IsArray, IsIn, IsOptional, IsString, ValidateNested } from 'class-validator';

class MfgAgentChatMessageDto {
  @IsIn(['user', 'assistant'])
  role!: 'user' | 'assistant';

  @IsString()
  content!: string;
}

class MfgAgentSessionDto {
  @IsOptional()
  @IsIn(['period', 'metric', 'scope', 'cash_exam', 'branch_sales_pay'])
  pendingSlot?: 'period' | 'metric' | 'scope' | 'cash_exam' | 'branch_sales_pay';

  @IsOptional()
  @IsString()
  draftQuestion?: string;

  @IsOptional()
  cashExam?: Record<string, unknown>;

  @IsOptional()
  branchPaymentSales?: Record<string, unknown>;
}

export class MfgAgentAskDto {
  @IsOptional()
  @IsString()
  question?: string;

  @IsOptional()
  @IsString()
  from?: string;

  @IsOptional()
  @IsString()
  to?: string;

  @IsOptional()
  @IsString()
  legalEntityId?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MfgAgentChatMessageDto)
  messages?: MfgAgentChatMessageDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => MfgAgentSessionDto)
  session?: MfgAgentSessionDto;

  @IsOptional()
  @IsIn(['te', 'en', 'hi', 'auto'])
  language?: 'te' | 'en' | 'hi' | 'auto';
}
