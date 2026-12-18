import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { extractEwayBillNo } from './eway-bill-payload.util';

export type EwayBillAuthResult = {
  authToken: string;
  expiresAt: Date;
  raw: Record<string, unknown>;
};

export type EwayBillGenerateResult = {
  ewayBillNo: string;
  validUpto?: string | null;
  raw: Record<string, unknown>;
};

export type EwayBillClientContext = {
  gstin: string;
  email: string;
  username: string;
  password: string;
};

@Injectable()
export class EwayBillClient {
  private readonly logger = new Logger(EwayBillClient.name);

  constructor(private readonly config: ConfigService) {}

  isGloballyEnabled(): boolean {
    return this.config.get<string>('EWAYBILL_ENABLED') !== 'false';
  }

  isMockMode(): boolean {
    if (this.config.get<string>('EWAYBILL_MOCK') === 'true') return true;
    return !this.config.get<string>('EWAYBILL_CLIENT_ID');
  }

  isConfigured(): boolean {
    return this.isMockMode() || Boolean(
      this.config.get('EWAYBILL_CLIENT_ID') &&
      this.config.get('EWAYBILL_CLIENT_SECRET'),
    );
  }

  async authenticate(ctx: EwayBillClientContext): Promise<EwayBillAuthResult> {
    if (this.isMockMode()) {
      const expiresAt = new Date(Date.now() + 6 * 60 * 60 * 1000);
      return {
        authToken: `mock-eway-${ctx.gstin}`,
        expiresAt,
        raw: { status_cd: '1', mock: true },
      };
    }

    const params = new URLSearchParams({
      email: ctx.email,
      username: ctx.username,
      password: ctx.password,
    });
    const url = `${this.baseUrl()}/ewaybillapi/v1.03/authenticate?${params}`;
    const json = await this.request('GET', url, ctx.gstin);
    this.assertSuccess(json, 'E-way bill authentication failed');

    const authToken = this.extractAuthToken(json) ?? this.stagingAuthFallback(json);
    if (!authToken) throw new Error('E-way bill auth response missing token');

    const expiresAt = new Date(Date.now() + 6 * 60 * 60 * 1000);
    return { authToken, expiresAt, raw: json };
  }

  async generateEwayBill(
    ctx: EwayBillClientContext,
    authToken: string,
    payload: Record<string, unknown>,
  ): Promise<EwayBillGenerateResult> {
    if (this.isMockMode()) {
      const suffix = String(Date.now()).slice(-8);
      return {
        ewayBillNo: `99${suffix.padStart(10, '0')}`.slice(0, 12),
        validUpto: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        raw: { status_cd: '1', mock: true },
      };
    }

    const params = new URLSearchParams({ email: ctx.email });
    const url = `${this.baseUrl()}/ewaybillapi/v1.03/ewayapi/genewaybill?${params}`;
    const json = await this.request('POST', url, ctx.gstin, payload, authToken);
    this.assertSuccess(json, 'E-way bill generation failed');

    const ewayBillNo = extractEwayBillNo(json);
    if (!ewayBillNo) {
      throw new Error('E-way bill generated but number not found in response');
    }

    let validUpto: string | null = null;
    const data = json.data;
    if (typeof data === 'string') {
      try {
        const parsed = JSON.parse(data) as Record<string, unknown>;
        validUpto = String(parsed.validUpto ?? parsed.validTill ?? '') || null;
      } catch {
        validUpto = null;
      }
    }

    return { ewayBillNo, validUpto, raw: json };
  }

  baseUrl(): string {
    const configured = this.config.get<string>('EWAYBILL_BASE_URL');
    if (configured) return configured.replace(/\/$/, '');
    return 'https://staging.perione.in';
  }

  isStagingHost(): boolean {
    return /staging\.perione\.in/i.test(this.baseUrl());
  }

  private buildHeaders(gstin: string, authToken?: string): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ip_address: this.config.get<string>('EWAYBILL_IP_ADDRESS') ?? '127.0.0.1',
      client_id: this.config.get<string>('EWAYBILL_CLIENT_ID') ?? '',
      client_secret: this.config.get<string>('EWAYBILL_CLIENT_SECRET') ?? '',
      gstin,
    };
    if (authToken) headers.authtoken = authToken;
    return headers;
  }

  private async request(
    method: 'GET' | 'POST',
    url: string,
    gstin: string,
    body?: Record<string, unknown>,
    authToken?: string,
  ): Promise<Record<string, unknown>> {
    this.logger.log(`E-way bill ${method} ${url.replace(/password=[^&]+/, 'password=***')}`);

    const res = await fetch(url, {
      method,
      headers: this.buildHeaders(gstin, authToken),
      body: body ? JSON.stringify(body) : undefined,
    });

    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      throw new Error(`E-way bill API returned invalid JSON (${res.status})`);
    }

    if (!res.ok) {
      const msg = this.errorMessage(json) || text.slice(0, 200) || `HTTP ${res.status}`;
      throw new Error(msg);
    }

    return json;
  }

  private assertSuccess(json: Record<string, unknown>, fallback: string) {
    const status = String(json.status_cd ?? json.status ?? '');
    if (status === '1' || status === 'Success') return;
    throw new Error(this.errorMessage(json) || fallback);
  }

  errorMessage(json: Record<string, unknown>): string {
    const err = json.error;
    if (err && typeof err === 'object') {
      const o = err as Record<string, unknown>;
      const codes = this.extractErrorCodes(o);
      const base = this.decodeNicErrorText(String(o.message ?? o.desc ?? o.error_cd ?? '').trim());
      if (codes) {
        const hints = this.formatNicErrorCodes(codes);
        return base ? `${base} — ${hints}` : hints;
      }
      return base;
    }
    return this.decodeNicErrorText(String(json.status_desc ?? json.message ?? '').trim());
  }

  private nicErrorCodeHints(): Record<string, string> {
    return {
      '100': 'Invalid JSON payload',
      '101': 'Invalid auth token — re-authenticate',
      '102': 'Invalid GSTIN',
      '103': 'Invalid username or password',
      '104': 'Invalid e-way bill number',
      '105': 'Invalid document number',
      '106': 'Invalid document date',
      '107': 'Invalid supply type',
      '108': 'Invalid login credentials (GSTIN mismatch in sandbox)',
      '109': 'Invalid vehicle number',
      '110': 'Invalid transporter ID',
      '111': 'Invalid PIN code',
      '112': 'Invalid HSN for one or more line items',
      '113': 'Invalid quantity',
      '114': 'Invalid taxable value',
      '115': 'Invalid CGST/SGST/IGST amounts',
      '116': 'Duplicate document number',
      '117': 'E-way bill already cancelled',
      '118': 'NIC rate limit — try again after 5 minutes',
      '119': 'Invalid transport mode',
      '120': 'Invalid distance',
      '216': 'Invalid HSN code',
      '217': 'Invalid UQC (unit quantity code)',
      '218': 'Invalid product name',
      '283': 'HSN must be at least 6 digits',
      '702': 'Transport distance too high for PIN codes',
    };
  }

  private formatNicErrorCodes(codes: string): string {
    const map = this.nicErrorCodeHints();
    return codes
      .split(',')
      .map((c) => {
        const code = c.trim();
        return map[code] ? `${code}: ${map[code]}` : code;
      })
      .join('; ');
  }

  private decodeNicErrorText(raw: string): string {
    if (!raw) return '';
    try {
      if (/^[A-Za-z0-9+/]+=*$/.test(raw) && raw.length >= 8) {
        const decoded = Buffer.from(raw, 'base64').toString('utf8');
        if (decoded.includes('errorCodes')) {
          const parsed = JSON.parse(decoded) as Record<string, unknown>;
          const codes = String(parsed.errorCodes ?? '').replace(/,+$/, '');
          const hint = this.formatNicErrorCodes(codes);
          return hint || decoded;
        }
      }
    } catch {
      // keep raw
    }
    return raw;
  }

  private extractErrorCodes(err: Record<string, unknown>): string | null {
    const nested = err.errorCodes;
    if (nested && typeof nested === 'object') {
      const codes = String((nested as Record<string, unknown>).errorCodes ?? '').trim();
      if (codes) return codes.replace(/,+$/, '');
    }
    const raw = String(err.message ?? '');
    const match = raw.match(/errorCodes["']?\s*:\s*"?([0-9,]+)/i);
    return match?.[1]?.replace(/,+$/, '') ?? null;
  }

  private stagingAuthFallback(json: Record<string, unknown>): string | null {
    const status = String(json.status_cd ?? '');
    if (status === '1' && this.isStagingHost()) return 'perione-staging-session';
    return null;
  }

  private extractAuthToken(json: Record<string, unknown>): string | null {
    const direct = json.authtoken ?? json.authToken;
    if (typeof direct === 'string' && direct.trim()) return direct.trim();

    const data = json.data;
    if (typeof data === 'string' && data.trim()) {
      try {
        const parsed = JSON.parse(data) as Record<string, unknown>;
        const token = parsed.authtoken ?? parsed.authToken;
        if (typeof token === 'string' && token.trim()) return token.trim();
      } catch {
        if (!/^\{/.test(data)) return data.trim();
      }
    } else if (data && typeof data === 'object') {
      const o = data as Record<string, unknown>;
      const token = o.authtoken ?? o.authToken;
      if (typeof token === 'string' && token.trim()) return token.trim();
    }

    return null;
  }
}
