export type Env = 'production' | 'sandbox';
export type Health = 'ok' | 'warn' | 'bad' | 'muted';
export type Method = 'payment_link' | 'dynamic_qr' | 'manual_upi';

export interface KeyState {
  clientId: string;
  secretStored: boolean;
  status: Health;
}

export interface RazorpayCompanyKey {
  id: string;
  name: string;
  hasOwnKeys: boolean;
  keyId: string;
}

export interface RazorpayPgState {
  configured: boolean;
  keyId: string;
  secretStored: boolean;
  webhookSecretStored: boolean;
  mode: 'test' | 'live' | null;
  source: 'factory' | 'env' | null;
  oneAccountForAll: boolean;
  webhookUrl: string;
  companies: RazorpayCompanyKey[];
}

export type Provider = 'razorpay' | 'cashfree' | 'manual';

export interface PgSettings {
  provider: Provider;
  activeEnv: Env;
  oneAccountForAll: boolean;
  paymentGatewayEnabled: boolean;
  methods: Record<Method, boolean>;
  production: KeyState;
  sandbox: KeyState;
  webhookUrl: string;
  webhookLastHit?: string;
  s2sApproved: boolean;
  companies: { id: string; name: string; hasOwnKeys: boolean }[];
  razorpay?: RazorpayPgState;
}

export interface TestResult {
  title: string;
  detail: string;
  ok: boolean;
  ms: number;
  payLink?: string;
  qr?: string;
}

export type TestResultRow = TestResult | { title: string; running: true };
