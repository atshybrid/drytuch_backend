import { createHmac } from 'crypto';

/**
 * Central secret handling. No hardcoded fallback secrets anywhere:
 * a missing required secret stops the API at startup instead of silently
 * signing tokens with a string that is visible in the source code.
 */

/** Only secrets the API actually uses (refresh tokens are opaque DB rows, not JWTs). */
const REQUIRED_SECRETS = ['JWT_ACCESS_SECRET'] as const;
const MIN_SECRET_LENGTH = 32;

function envValue(name: string): string {
  return (process.env[name] ?? '').trim();
}

/** Call once at bootstrap (after env is loaded). Throws if a required secret is missing. */
export function assertRequiredSecrets(logger: { warn: (msg: string) => void }): void {
  const missing = REQUIRED_SECRETS.filter((name) => !envValue(name));
  if (missing.length) {
    throw new Error(
      `Missing required secret(s): ${missing.join(', ')}. Set them in .env (server: /opt/gumasta/.env).`,
    );
  }
  for (const name of REQUIRED_SECRETS) {
    const v = envValue(name);
    if (v.length < MIN_SECRET_LENGTH || v.startsWith('change-me')) {
      logger.warn(
        `${name} looks weak (shorter than ${MIN_SECRET_LENGTH} chars or a placeholder). Rotate it to a random value.`,
      );
    }
  }
}

/**
 * Purpose-specific key derived from JWT_ACCESS_SECRET (HMAC), so features like
 * print links or ID-card QR codes never share the raw JWT key and need no extra env.
 * The first set env in `overrideEnvs` wins (e.g. a real JWT_SECRET already used in production,
 * so existing links/QR codes keep working).
 */
export function derivedSecret(purpose: string, overrideEnvs: string[] = []): string {
  for (const name of overrideEnvs) {
    const v = envValue(name);
    if (v) return v;
  }
  const master = envValue('JWT_ACCESS_SECRET');
  if (!master) {
    throw new Error(`JWT_ACCESS_SECRET is not set — cannot derive the "${purpose}" signing key`);
  }
  return createHmac('sha256', master).update(`gumasta:${purpose}`).digest('hex');
}

/**
 * Hardcoded secrets used before this change. Signatures made with them can be forged by anyone
 * who has the source, so they are only accepted for VERIFYING old links/QR codes, and only while
 * ACCEPT_LEGACY_SIGNATURES=true (temporary, during a reprint / resend window).
 */
export const LEGACY_SIGNING_SECRETS = {
  workspacePrint: 'workspace-print-secret',
  idCard: 'gumasta-dev-id-card',
} as const;

export function legacySignaturesAccepted(): boolean {
  return envValue('ACCEPT_LEGACY_SIGNATURES').toLowerCase() === 'true';
}
