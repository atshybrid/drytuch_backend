/** Clean Material-inspired auth palette */
export const authTheme = {
  navy: '#0f172a',
  text: '#1e293b',
  muted: '#64748b',
  primary: '#2563eb',
  primaryLight: '#3b82f6',
  primaryDark: '#1d4ed8',
  bg: '#ffffff',
  canvas: '#f8fafc',
  surface: '#f8fafc',
  surfaceElevated: '#ffffff',
  border: '#e2e8f0',
  borderFocus: '#2563eb',
  error: '#dc2626',
  errorBg: '#fef2f2',
  success: '#16a34a',
  dotEmpty: '#cbd5e1',
  dotFilled: '#2563eb',
  pinpadBg: '#f1f5f9',
  pinpadKey: '#ffffff',
  pinpadKeyPressed: '#e2e8f0',
  pinpadText: '#0f172a',
  pinpadMuted: '#94a3b8',
  gradientTop: '#ffffff',
  gradientMid: '#f8fafc',
  gradientBottom: '#f8fafc',
  radius: { sm: 10, md: 14, lg: 20, xl: 24 },
  shadow: {
    color: '#0f172a',
    opacity: 0.06,
    radius: 16,
    offsetY: 4,
    elevation: 2,
  },
};

export const MPIN_LENGTH = 4;
export const OTP_LENGTH = 4;

export const WEAK_MPINS = new Set(['0000', '1111', '1234', '4321', '1212', '000000', '123456']);
