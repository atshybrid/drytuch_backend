import { ApiError } from '@/lib/api/client';
import { manufacturingApi } from '@/lib/api/manufacturing';
import type { Env, PgSettings, TestResult } from './types';

export async function fetchPgSettings(): Promise<PgSettings> {
  const raw = (await manufacturingApi.getPgUiSettings()) as unknown as PgSettings;
  if (!raw.razorpay) {
    raw.razorpay = {
      configured: false,
      keyId: '',
      secretStored: false,
      webhookSecretStored: false,
      mode: null,
      source: null,
      oneAccountForAll: true,
      webhookUrl: 'https://api.gumasta.amoghnya.in/webhooks/razorpay',
      companies: (raw.companies ?? []).map((c) => ({
        id: c.id,
        name: c.name,
        hasOwnKeys: false,
        keyId: '',
      })),
    };
  }
  if (!raw.provider) {
    raw.provider = raw.paymentGatewayEnabled === false ? 'manual' : 'razorpay';
  }
  return raw;
}

export async function patchPgSettings(
  partial: Partial<
    Pick<PgSettings, 'provider' | 'activeEnv' | 'oneAccountForAll' | 'paymentGatewayEnabled' | 'methods'>
  > & { oneRazorpayForAll?: boolean },
): Promise<void> {
  await manufacturingApi.patchPgUiSettings(partial);
}

export async function putPgRazorpayKeys(body: {
  keyId: string;
  keySecret?: string;
  webhookSecret?: string;
  companyId?: string;
}): Promise<void> {
  try {
    await manufacturingApi.putPgUiRazorpayKeys(body);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(400, e instanceof Error ? e.message : 'Save failed');
  }
}

export async function verifyPgRazorpayKeys(companyId?: string): Promise<{
  ok: boolean;
  message?: string;
  mode?: 'test' | 'live';
}> {
  return manufacturingApi.verifyPgUiRazorpayKeys(companyId ? { companyId } : {});
}

export async function putPgKeys(
  env: Env,
  body: { clientId: string; clientSecret?: string; companyId?: string },
): Promise<void> {
  try {
    await manufacturingApi.putPgUiKeys(env, body);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(400, e instanceof Error ? e.message : 'Save failed');
  }
}

export async function verifyPgKeys(env: Env): Promise<{ ok: boolean; message?: string }> {
  return manufacturingApi.verifyPgUiKeys(env);
}

export async function runPgTest(body: {
  path: 'payment_link' | 'dynamic_qr' | 'webhook' | 'manual_upi';
  amount: number;
  company: string;
  keyset: 'sandbox' | 'live';
  confirmLive?: boolean;
}): Promise<Omit<TestResult, 'ms'>> {
  return manufacturingApi.runPgUiTest(body) as Promise<Omit<TestResult, 'ms'>>;
}

export async function fetchPgTestStatus(link: string): Promise<{ paid: boolean }> {
  return manufacturingApi.getPgUiTestStatus(link);
}

export async function runPgRazorpayTestQr(body: {
  amountInr?: number;
  companyId?: string;
  confirmLive?: boolean;
}) {
  return manufacturingApi.runPgUiRazorpayTestQr(body);
}

export async function fetchPgRazorpayTestStatus(
  orderId: string,
  opts?: { qrId?: string; paymentLinkId?: string },
) {
  return manufacturingApi.getPgUiRazorpayTestStatus(orderId, opts);
}
