/** AMR Agro homepage — flip a section to `false` to hide it on the landing page. */
export const AMR_HOME_SECTIONS = {
  journey: false,
  recipes: false,
  reviews: true,
  comingSoon: false,
  certifications: true,
  instagram: false,
} as const;

export type AmrHomeSectionKey = keyof typeof AMR_HOME_SECTIONS;

export function amrSectionEnabled(key: AmrHomeSectionKey): boolean {
  return AMR_HOME_SECTIONS[key];
}
