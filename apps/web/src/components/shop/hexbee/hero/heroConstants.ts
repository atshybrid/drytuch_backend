export const STEP = 2.2;
export const TRAVEL = 0.7;
export const LAST = 1.5;
export const HOLD = 2.3;
export const TT = STEP * 3 + LAST + HOLD;

export type HeroStoryKey = 'honey' | 'ghee' | 'oil';

export type HeroMediaSlot = {
  video?: string;
  poster?: string;
  img?: string;
  lottie?: string;
};

export const HERO_MEDIA: Record<HeroStoryKey, HeroMediaSlot[]> = {
  honey: [{}, {}, {}, {}],
  ghee: [{}, {}, {}, {}],
  oil: [{}, {}, {}, {}],
};
