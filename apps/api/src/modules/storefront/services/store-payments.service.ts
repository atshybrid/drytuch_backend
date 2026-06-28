import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'crypto';
import { RazorpayCreateDto, RazorpayVerifyDto } from '../dto/storefront.dto';
import { StoreOrdersService } from './store-orders.service';

@Injectable()
export class StorePaymentsService {
  constructor(
    private readonly config: ConfigService,
    private readonly orders: StoreOrdersService,
  ) {}

  private getRazorpayConfig() {
    const keyId = this.config.get<string>('RAZORPAY_KEY_ID', '');
    const keySecret = this.config.get<string>('RAZORPAY_KEY_SECRET', '');
    if (!keyId || !keySecret) {
      throw new ServiceUnavailableException(
        'Razorpay not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env',
      );
    }
    return { keyId, keySecret };
  }

  async createRazorpayOrder(dto: RazorpayCreateDto) {
    const { keyId, keySecret } = this.getRazorpayConfig();
    const order = await this.orders.findById(dto.orderId);

    if (order.paymentStatus === 'PAID') {
      throw new BadRequestException('Order already paid');
    }

    const amountPaise = Math.round(Number(order.total) * 100);

    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization:
          'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64'),
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: order.orderNumber,
        notes: { storeOrderId: order.id },
      }),
    });

    const body = (await res.json()) as { id?: string; error?: { description?: string } };
    if (!res.ok || !body.id) {
      throw new BadRequestException(
        body.error?.description ?? 'Failed to create Razorpay order',
      );
    }

    await this.orders.attachRazorpayOrderId(dto.orderId, body.id);

    return {
      razorpayOrderId: body.id,
      amount: amountPaise,
      currency: 'INR',
      orderNumber: order.orderNumber,
      keyId,
    };
  }

  async verifyPayment(dto: RazorpayVerifyDto) {
    const { keySecret } = this.getRazorpayConfig();
    const storeOrder = await this.orders.findById(dto.orderId);

    if (storeOrder.razorpayOrderId && storeOrder.razorpayOrderId !== dto.razorpayOrderId) {
      throw new BadRequestException('Razorpay order mismatch');
    }

    const expected = createHmac('sha256', keySecret)
      .update(`${dto.razorpayOrderId}|${dto.razorpayPaymentId}`)
      .digest('hex');

    const a = Buffer.from(expected);
    const b = Buffer.from(dto.razorpaySignature);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      await this.orders.markPaymentFailed(dto.orderId);
      throw new BadRequestException('Invalid payment signature');
    }

    const paid = await this.orders.markPaid(
      dto.orderId,
      dto.razorpayOrderId,
      dto.razorpayPaymentId,
      dto.razorpaySignature,
    );

    return {
      orderNumber: paid.orderNumber,
      paymentStatus: paid.paymentStatus,
    };
  }

  verifyWebhookSignature(rawBody: string, signature: string): boolean {
    const secret = this.config.get<string>('RAZORPAY_WEBHOOK_SECRET', '');
    if (!secret) return false;

    const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
    const a = Buffer.from(expected);
    const b = Buffer.from(signature);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  async handleWebhookEvent(event: string, payload: Record<string, unknown>) {
    const payment = payload.payment as { entity?: Record<string, unknown> } | undefined;
    const entity = payment?.entity ?? (payload.order as { entity?: Record<string, unknown> })?.entity;
    if (!entity) return;

    const razorpayOrderId = entity.order_id as string | undefined;
    if (!razorpayOrderId) return;

    try {
      const order = await this.orders.findByRazorpayOrderId(razorpayOrderId);

      if (event === 'payment.captured' && order.paymentStatus !== 'PAID') {
        await this.orders.markPaid(
          order.id,
          razorpayOrderId,
          String(entity.id ?? ''),
          'webhook',
        );
      } else if (event === 'payment.failed') {
        await this.orders.markPaymentFailed(order.id);
      } else if (event === 'refund.created') {
        await this.orders.markRefunded(order.id);
      }
    } catch {
      // order not found — ignore
    }
  }
}
