import {
  Body,
  Controller,
  Headers,
  Post,
  Req,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { Public } from '../../../common/decorators/auth.decorator';
import { RazorpayCreateDto, RazorpayVerifyDto } from '../dto/storefront.dto';
import { StorePaymentsService } from '../services/store-payments.service';

@ApiTags('DryTuch Store')
@Public()
@Controller('api/payments/razorpay')
export class StorePaymentsController {
  constructor(private readonly payments: StorePaymentsService) {}

  @Post('create')
  @ApiOperation({ summary: 'Create Razorpay order for checkout' })
  create(@Body() dto: RazorpayCreateDto) {
    return this.payments.createRazorpayOrder(dto);
  }

  @Post('verify')
  @ApiOperation({ summary: 'Verify Razorpay payment signature after checkout' })
  verify(@Body() dto: RazorpayVerifyDto) {
    return this.payments.verifyPayment(dto);
  }

  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Razorpay webhook (payment.captured / failed / refund)' })
  async webhook(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('x-razorpay-signature') signature: string,
    @Body() body: { event?: string; payload?: Record<string, unknown> },
  ) {
    const raw =
      req.rawBody?.toString('utf8') ??
      (typeof req.body === 'string' ? req.body : JSON.stringify(req.body));

    if (!signature || !this.payments.verifyWebhookSignature(raw, signature)) {
      throw new BadRequestException('Invalid webhook signature');
    }

    const event = body.event ?? '';
    const payload = body.payload ?? {};
    await this.payments.handleWebhookEvent(event, payload);

    return { received: true };
  }
}
