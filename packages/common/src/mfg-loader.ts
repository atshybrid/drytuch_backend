/** Default manufacturing tenant sub-industry when unset (see API branch config). */
export const DEFAULT_MFG_SUB_INDUSTRY = 'honey';

/** Winnie / honey branded loader applies for honey (and default) sub-industry. */
export function usesHoneyMfgLoader(subIndustry?: string | null): boolean {
  const key = (subIndustry?.trim() || DEFAULT_MFG_SUB_INDUSTRY).toLowerCase();
  return key === 'honey';
}
