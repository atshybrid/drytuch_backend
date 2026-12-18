import { BadRequestException, Logger } from '@nestjs/common';
import type { CashfreePgCredentials } from '../manufacturing/manufacturing-payment-collect-config.util';
import { cashfreePgBaseUrl } from './cashfree-env.util';

const LINK_API_VERSION = '2023-08-01';
const ORDER_API_VERSION = '2025-01-01';

function linkHeaders(cred: CashfreePgCredentials) {
  return {
    'Content-Type': 'application/json',
    'x-api-version': LINK_API_VERSION,
    'x-client-id': cred.clientId,
    'x-client-secret': cred.clientSecret,
  };
}

function orderHeaders(cred: CashfreePgCredentials) {
  return {
    'Content-Type': 'application/json',
    'x-api-version': ORDER_API_VERSION,
    'x-client-id': cred.clientId,
    'x-client-secret': cred.clientSecret,
  };
}

async function parseJson(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  try {
    return text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    return { message: text };
  }
}

export type CashfreePaymentLinkResult = {
  linkId: string;
  linkUrl: string;
  linkStatus: string;
  linkQrBase64: string | null;
  raw: Record<string, unknown>;
};

export class CashfreePgLinkClient {
  private readonly log = new Logger(CashfreePgLinkClient.name);

  async createPaymentLink(
    cred: CashfreePgCredentials,
    input: {
      linkId: string;
      amountInr: number;
      customerPhone?: string;
      customerName?: string;
      notifyUrl: string;
      linkPurpose?: string;
    },
  ): Promise<CashfreePaymentLinkResult> {
    const amount = Math.round(input.amountInr * 100) / 100;
    if (amount < 1) throw new BadRequestException('Link amount must be at least ₹1');

    const body = {
      link_id: input.linkId,
      link_amount: amount,
      link_currency: 'INR',
      link_purpose: input.linkPurpose ?? 'POS retail bill',
      customer_details: {
        customer_phone: input.customerPhone?.trim() || '9999999999',
        customer_name: input.customerName?.trim() || 'Customer',
      },
      link_meta: {
        notify_url: input.notifyUrl,
      },
    };

    const res = await fetch(`${cashfreePgBaseUrl(cred.sandbox)}/links`, {
      method: 'POST',
      headers: linkHeaders(cred),
      body: JSON.stringify(body),
    });
    const json = await parseJson(res);
    if (!res.ok) {
      this.log.warn(`Create payment link failed: ${JSON.stringify(json)}`);
      const msg =
        typeof json.message === 'string'
          ? json.message
          : typeof json.error_description === 'string'
            ? json.error_description
            : 'Cashfree payment link failed';
      throw new BadRequestException(msg);
    }
    const linkId = String(json.link_id ?? input.linkId);
    const linkUrl = String(json.link_url ?? json.linkUrl ?? '');
    const linkStatus = String(json.link_status ?? json.linkStatus ?? 'ACTIVE');
    const linkMeta =
      json.link_meta && typeof json.link_meta === 'object'
        ? (json.link_meta as Record<string, unknown>)
        : {};
    const linkQrBase64 =
      typeof json.link_qrcode === 'string'
        ? json.link_qrcode
        : typeof linkMeta.link_qrcode === 'string'
          ? linkMeta.link_qrcode
          : null;
    return { linkId, linkUrl, linkStatus, linkQrBase64, raw: json };
  }

  async fetchPaymentLink(cred: CashfreePgCredentials, linkId: string) {
    const res = await fetch(`${cashfreePgBaseUrl(cred.sandbox)}/links/${encodeURIComponent(linkId)}`, {
      method: 'GET',
      headers: linkHeaders(cred),
    });
    const json = await parseJson(res);
    if (!res.ok) {
      this.log.warn(`Fetch payment link failed: ${JSON.stringify(json)}`);
      throw new BadRequestException(
        typeof json.message === 'string' ? json.message : 'Cashfree link lookup failed',
      );
    }
    const status = String(json.link_status ?? json.linkStatus ?? '');
    const paid =
      typeof json.link_amount_paid === 'number'
        ? json.link_amount_paid
        : typeof json.link_amount_paid === 'string'
          ? Number(json.link_amount_paid)
          : 0;
    return { linkStatus: status, linkAmountPaid: paid, raw: json };
  }

  async fetchOrder(cred: CashfreePgCredentials, orderId: string) {
    const res = await fetch(`${cashfreePgBaseUrl(cred.sandbox)}/orders/${encodeURIComponent(orderId)}`, {
      method: 'GET',
      headers: orderHeaders(cred),
    });
    const json = await parseJson(res);
    if (!res.ok) {
      this.log.warn(`Fetch order failed: ${JSON.stringify(json)}`);
      throw new BadRequestException(
        typeof json.message === 'string' ? json.message : 'Cashfree order lookup failed',
      );
    }
    const orderStatus = String(json.order_status ?? json.orderStatus ?? '');
    const orderAmount =
      typeof json.order_amount === 'number'
        ? json.order_amount
        : typeof json.order_amount === 'string'
          ? Number(json.order_amount)
          : 0;
    return { orderStatus, orderAmount, raw: json };
  }
}
