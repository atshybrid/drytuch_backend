/** White wash over login wallpaper (0 = vivid photo, 100 = very soft). */
export const DEFAULT_MFG_LOGIN_BG_FADE = 55;

export function clampMfgLoginBgFade(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return DEFAULT_MFG_LOGIN_BG_FADE;
  return Math.min(100, Math.max(0, Math.round(n)));
}

export function mfgLoginBackgroundImageStyle(
  bgSrc: string,
  fadePercent?: number | null,
): {
  backgroundImage: string;
  backgroundSize: 'cover';
  backgroundPosition: 'center' | 'center top';
  backgroundAttachment?: 'fixed';
} {
  const fade = clampMfgLoginBgFade(fadePercent ?? DEFAULT_MFG_LOGIN_BG_FADE);
  const t = (fade / 100) * 0.92;
  const b = (fade / 100) * 0.96;
  return {
    backgroundImage: `linear-gradient(rgba(255,255,255,${t}), rgba(255,255,255,${b})), url(${bgSrc})`,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  };
}
