import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { Public } from '../../../common/decorators/auth.decorator';
import { RazorpayCreateDto, RazorpayVerifyDto } from '../dto/storefront.dto';
import { StorePaymentsService } from '../services/store-payments.service';

@ApiTags('Ecommerce Storefront')
@Public()
@Controller('api/payments')
export class StorePaymentsController {
  constructor(private readonly payments: StorePaymentsService) {}

  @Post('create')
  @ApiOperation({ summary: 'Create checkout session (Razorpay or Cashfree from store settings)' })
  createSession(@Body() dto: RazorpayCreateDto) {
    return this.payments.createPaymentSession(dto);
  }

  @Get('status/:orderId')
  @ApiOperation({ summary: 'Poll Cashfree payment status (after hosted checkout)' })
  paymentStatus(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.payments.syncCashfreePayment(orderId);
  }
}

@ApiTags('Ecommerce Storefront')
@Public()
@Controller('api/payments/razorpay')
export class StoreRazorpayPaymentsController {
  constructor(private readonly payments: StorePaymentsService) {}

  @Post('create')
  @ApiOperation({ summary: 'Create Razorpay order for checkout (legacy path)' })
  create(@Body() dto: RazorpayCreateDto) {
    return this.payments.createPaymentSession(dto);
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

    if (!signature || !(await this.payments.verifyWebhookSignature(raw, signature))) {
      throw new BadRequestException('Invalid webhook signature');
    }

    const event = body.event ?? '';
    const payload = body.payload ?? {};
    await this.payments.handleWebhookEvent(event, payload);

    return { received: true };
  }
}

@ApiTags('Ecommerce Storefront')
@Public()
@Controller('api/payments/cashfree')
export class StoreCashfreePaymentsController {
  constructor(private readonly payments: StorePaymentsService) {}

  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cashfree PG webhook for ecommerce store orders' })
  async webhook(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('x-webhook-signature') signature: string | undefined,
    @Headers('x-webhook-timestamp') timestamp: string | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    const raw =
      req.rawBody?.toString('utf8') ??
      (typeof req.body === 'string' ? req.body : JSON.stringify(body));

    const payload = await this.payments.verifyCashfreeWebhook(raw, timestamp, signature);
    await this.payments.handleCashfreeWebhookPayload(payload);

    return { received: true };
  }
}
