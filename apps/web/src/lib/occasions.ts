/** Seasonal gift pages for flower / gift stores. Dates are month (1-12) and day in India time. */
export type Occasion = {
  slug: string;
  name: string;
  month: number;
  day: number;
  /** Show a home-page banner from this many days before the date. */
  bannerDays: number;
  title: string;
  metaTitle: string;
  metaDescription: string;
  lead: string;
  /** Product name / tag words that suit this occasion, most suitable first. */
  match: string[];
  notePlaceholder: string;
  noteIdeas: string[];
};

export const OCCASIONS: Occasion[] = [
  {
    slug: 'valentines-day',
    name: 'Valentine’s Day',
    month: 2,
    day: 14,
    bannerDays: 40,
    title: 'Roses that outlast Valentine’s Day.',
    metaTitle: 'Valentine’s Day Flowers That Never Wilt – Handmade Rose Bouquets',
    metaDescription:
      'Handmade pipe cleaner rose bouquets for Valentine’s Day. Red and pink roses that never wilt, with a free gift message. Same-day in Hyderabad, delivered across India.',
    lead:
      'Fresh roses are gone by the 20th. These red and pink roses are bent by hand from soft pipe cleaner, so they are still on their desk next Valentine’s.',
    match: ['rose', 'red', 'heart', 'pink', 'love', 'tulip', 'bouquet'],
    notePlaceholder: 'Happy Valentine’s. These will last as long as we do.',
    noteIdeas: [
      'Happy Valentine’s. These will last as long as we do.',
      'For the one who makes every day feel like the 14th.',
      'Some flowers fade. Not these, and not us.',
    ],
  },
];

export function occasionBySlug(slug: string) {
  return OCCASIONS.find((o) => o.slug === slug) ?? null;
}

/** Today's date in India as y/m/d. */
function istToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const [y, m, d] = parts.split('-').map(Number);
  return { y, m, d };
}

/** Next occurrence of the occasion (this year, or next year once it has passed) and days until it. */
export function nextOccurrence(o: Occasion, now = new Date()) {
  const t = istToday(now);
  const todayUtc = Date.UTC(t.y, t.m - 1, t.d);
  let year = t.y;
  if (Date.UTC(year, o.month - 1, o.day) < todayUtc) year += 1;
  const dateUtc = Date.UTC(year, o.month - 1, o.day);
  return { date: new Date(dateUtc), daysLeft: Math.round((dateUtc - todayUtc) / 86_400_000) };
}

export function formatDay(d: Date) {
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** Occasions to promote right now (inside their banner window). */
export function activeOccasions(now = new Date()) {
  return OCCASIONS.filter((o) => nextOccurrence(o, now).daysLeft <= o.bannerDays);
}

/** Only flower / gift shops get occasion pages. */
export function storeHasOccasions(store?: { themeKey?: string | null; businessType?: string | null } | null) {
  return store?.themeKey === 'bloom-craft' || store?.businessType === 'flowers-gifts';
}
