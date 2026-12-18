import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  aes256EcbEncrypt,
  appKeyFromBase64,
  encryptWithGstPublicKey,
  generateAppKey,
  generateTxnId,
} from './gst-portal-crypto.util';

export type GstPortalAuthResult = {
  authToken: string;
  sek: string;
  appKeyB64: string;
  expiresAt: Date;
  txn: string;
};

@Injectable()
export class GstPortalClient {
  private readonly logger = new Logger(GstPortalClient.name);

  constructor(private readonly config: ConfigService) {}

  isMockMode(): boolean {
    if (this.config.get<string>('GST_GSP_MOCK') === 'true') return true;
    if (this.config.get<string>('GST_GSP_ENABLED') === 'false') return true;
    return !this.config.get<string>('GST_GSP_CLIENT_ID');
  }

  isConfigured(): boolean {
    return this.isMockMode() || Boolean(
      this.config.get('GST_GSP_CLIENT_ID') &&
      this.config.get('GST_GSP_CLIENT_SECRET') &&
      this.getPublicKeyPem(),
    );
  }

  async requestOtp(username: string, gstin?: string): Promise<{ txn: string; appKeyB64: string; mock?: boolean }> {
    if (this.isMockMode()) {
      const appKey = generateAppKey();
      return {
        txn: generateTxnId(),
        appKeyB64: appKey.toString('base64'),
        mock: true,
      };
    }

    const appKey = generateAppKey();
    const appKeyEncrypted = encryptWithGstPublicKey(appKey, this.getPublicKeyPem());
    const txn = generateTxnId();
    const stateCd = this.resolveStateCode(gstin);

    const res = await this.postAuthenticate(
      {
        action: 'OTPREQUEST',
        username: username.trim(),
        app_key: appKeyEncrypted,
      },
      { txn, gstin, stateCd },
    );

    if (res.status_cd !== '1' && res.status_cd !== 1) {
      const err = res.error as { message?: string } | undefined;
      throw new Error(err?.message ?? String(res.status_desc ?? 'GST OTP request failed'));
    }

    return { txn, appKeyB64: appKey.toString('base64') };
  }

  async verifyOtp(
    username: string,
    otp: string,
    appKeyB64: string,
    txn: string,
    gstin?: string,
  ): Promise<GstPortalAuthResult> {
    if (this.isMockMode()) {
      const clean = otp.replace(/\D/g, '');
      if (clean.length < 4) throw new Error('Invalid OTP');
      const expiresAt = new Date(Date.now() + 6 * 60 * 60 * 1000);
      return {
        authToken: `mock-auth-${txn}`,
        sek: appKeyB64,
        appKeyB64,
        expiresAt,
        txn,
      };
    }

    const appKey = appKeyFromBase64(appKeyB64);
    const appKeyEncrypted = encryptWithGstPublicKey(appKey, this.getPublicKeyPem());
    const otpEncrypted = aes256EcbEncrypt(otp.trim(), appKey);
    const stateCd = this.resolveStateCode(gstin);

    const res = await this.postAuthenticate(
      {
        action: 'AUTHTOKEN',
        username: username.trim(),
        app_key: appKeyEncrypted,
        otp: otpEncrypted,
      },
      { txn, gstin, stateCd },
    );

    if (res.status_cd !== '1' && res.status_cd !== 1) {
      const err = res.error as { message?: string } | undefined;
      throw new Error(err?.message ?? String(res.status_desc ?? 'GST OTP verification failed'));
    }

    const authToken = String(res.auth_token ?? '');
    const sek = String(res.sek ?? '');
    if (!authToken || !sek) throw new Error('GST auth response missing token');

    const expiryHours = Number(this.config.get('GST_GSP_SESSION_HOURS') ?? 5.75);
    const expiresAt = new Date(Date.now() + expiryHours * 60 * 60 * 1000);

    return { authToken, sek, appKeyB64, expiresAt, txn };
  }

  private async postAuthenticate(
    body: Record<string, string>,
    ctx: { txn: string; gstin?: string; stateCd: string },
  ): Promise<Record<string, unknown>> {
    const baseUrl = (this.config.get<string>('GST_GSP_BASE_URL') ?? '').replace(/\/$/, '');
    const authPath = this.config.get<string>('GST_GSP_AUTH_PATH') ?? '/taxpayerapi/v1.0/authenticate';
    const url = `${baseUrl}${authPath}`;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      clientid: this.config.get<string>('GST_GSP_CLIENT_ID') ?? '',
      'client-secret': this.config.get<string>('GST_GSP_CLIENT_SECRET') ?? '',
      'state-cd': ctx.stateCd,
      'ip-usr': this.config.get<string>('GST_GSP_IP_USR') ?? '127.0.0.1',
      txn: ctx.txn,
    };
    if (ctx.gstin) headers.gstin = ctx.gstin;

    this.logger.log(`GST portal auth ${body.action} for ${body.username}`);

    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });

    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      throw new Error(`GST portal returned invalid JSON (${res.status})`);
    }

    if (!res.ok) {
      const msg = (json.error as { message?: string } | undefined)?.message
        ?? (json.message as string | undefined)
        ?? text.slice(0, 200);
      throw new Error(msg || `GST portal HTTP ${res.status}`);
    }

    return json;
  }

  private resolveStateCode(gstin?: string): string {
    const fromGstin = gstin?.trim().slice(0, 2);
    if (fromGstin && /^\d{2}$/.test(fromGstin)) return fromGstin;
    return this.config.get<string>('GST_GSP_STATE_CODE') ?? '36';
  }

  private getPublicKeyPem(): string {
    const inline = this.config.get<string>('GST_GSP_PUBLIC_KEY');
    if (inline?.includes('BEGIN')) return inline.replace(/\\n/g, '\n');

    const path = this.config.get<string>('GST_GSP_PUBLIC_KEY_PATH');
    if (path) {
      return readFileSync(resolve(path), 'utf8');
    }

    throw new Error('GST_GSP_PUBLIC_KEY or GST_GSP_PUBLIC_KEY_PATH is required for live GSP mode');
  }
}
