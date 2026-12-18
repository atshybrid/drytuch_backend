import { createHmac, timingSafeEqual } from 'crypto';

export function signEmployeeIdCardVerify(
  tenantId: string,
  employeeId: string,
  secret: string,
): string {
  return createHmac('sha256', secret).update(`${tenantId}:${employeeId}`).digest('hex').slice(0, 32);
}

export function verifyEmployeeIdCardToken(
  tenantId: string,
  employeeId: string,
  token: string | undefined,
  secret: string,
): boolean {
  if (!token?.trim()) return false;
  const expected = signEmployeeIdCardVerify(tenantId, employeeId, secret);
  const a = Buffer.from(token.trim());
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function buildEmployeeIdCardVerifyPath(employeeId: string, verifyToken: string) {
  return `/manufacturing/public/employee/${employeeId}?v=${encodeURIComponent(verifyToken)}`;
}

export function buildEmployeeIdCardVerifyUrl(webOrigin: string, employeeId: string, verifyToken: string) {
  const base = webOrigin.replace(/\/$/, '');
  return `${base}${buildEmployeeIdCardVerifyPath(employeeId, verifyToken)}`;
}
