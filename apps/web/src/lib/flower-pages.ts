import type { StoreFacts } from '@/lib/store-facts';

/**
 * Search landing pages for flower / gift stores, written for people who came looking for fresh
 * flowers or "artificial" flowers. Every delivery fact comes from the store's own settings.
 */
export type FlowerPage = {
  slug: string;
  metaTitle: string;
  metaDescription: string;
  title: string;
  lead: string;
  picksTitle: string;
};

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

export function citySlug(city: string) {
  return city.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** The pages this store can honestly offer. The city page needs same-day delivery and a city. */
export function flowerPages(f: StoreFacts, fromPrice: number | null): FlowerPage[] {
  const from = fromPrice ? ` from ${inr(fromPrice)}` : '';
  const pages: FlowerPage[] = [];
  if (f.sameDay && f.city) {
    pages.push({
      slug: `flower-bouquet-delivery-${citySlug(f.city)}`,
      metaTitle: `Flower Bouquet Delivery in ${f.city} – Same Day${from ? `,${from}` : ''}`,
      metaDescription: `Send a flower bouquet in ${f.city} today. Handmade bouquets that never wilt, delivered the same day if you order by ${f.sameDay.cutoff}${from ? `, priced${from}` : ''}. Free gift message.`,
      title: `Flower bouquet delivery in ${f.city}, today.`,
      lead: `Order by ${f.sameDay.cutoff} and a rider brings it the same day. Our flowers are bent by hand from soft pipe cleaner, so the bouquet you send today is still on their table next year.`,
      picksTitle: `Bouquets we can deliver in ${f.city} today`,
    });
  }
  pages.push({
    slug: 'forever-flowers',
    metaTitle: `Forever Flowers – Artificial Flower Bouquets That Never Wilt${from}`,
    metaDescription: `Handmade artificial flower bouquets that last for years: roses, tulips and mixed blooms made from soft pipe cleaner. No water, no wilting.${from ? ` Priced${from}.` : ''} Delivered across India${f.india.cod ? ', cash on delivery available' : ''}.`,
    title: 'Flowers that are still there next year.',
    lead: 'Fresh flowers last a week and most artificial flowers look plastic. Ours are made by hand, stem by stem, from soft chenille, so they feel like a real gift and never need water.',
    picksTitle: 'Forever bouquets',
  });
  return pages;
}

export function flowerPageBySlug(f: StoreFacts, fromPrice: number | null, slug: string) {
  return flowerPages(f, fromPrice).find((p) => p.slug === slug) ?? null;
}
