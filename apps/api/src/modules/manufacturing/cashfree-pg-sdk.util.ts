import { CFEnvironment, Cashfree } from 'cashfree-pg';
import type { CashfreePgCredentials } from './manufacturing-payment-collect-config.util';

/** One Cashfree PG SDK client per credential set (tenant / legal entity). */
export function createCashfreePgSdk(cred: CashfreePgCredentials): Cashfree {
  return new Cashfree(
    cred.sandbox ? CFEnvironment.SANDBOX : CFEnvironment.PRODUCTION,
    cred.clientId.trim(),
    cred.clientSecret.trim(),
  );
}

export function verifyCashfreeWebhookWithSdk(
  cred: CashfreePgCredentials,
  signature: string,
  rawBody: string,
  timestamp: string,
): void {
  const sdk = createCashfreePgSdk(cred);
  sdk.PGVerifyWebhookSignature(signature, rawBody, timestamp);
}
