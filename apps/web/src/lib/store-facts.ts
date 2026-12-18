import type { StoreConfig } from '@/lib/api/types';

/** Same-day settings the API sends with the public store config. */
export type SameDayConfig = {
  enabled?: boolean;
  cutoffHour?: number;
  etaLabel?: string | null;
  fee?: number | null;
  freeAbove?: number | null;
};

export type StoreFacts = {
  brand: string;
  city: string | null;
  sameDay: { on: boolean; cutoff: string; fee: number | null; eta: string } | null;
  india: { days: string; fee: number; freeAbove: number; cod: boolean };
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  address: string | null;
  instagram: string | null;
  facebook: string | null;
};

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

function hourLabel(h: number) {
  const hr = ((h + 11) % 12) + 1;
  return `${hr} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Plain facts about delivery and contact, read from the store's own settings (nothing invented). */
export function storeFacts(store?: (StoreConfig & { sameDay?: SameDayConfig | null }) | null): StoreFacts {
  const address = store?.address?.trim() || null;
  const city = address ? address.split(',').pop()?.trim() || null : null;
  const sd = store?.sameDay;
  const phoneDigits = (store?.supportPhone || '').replace(/\D/g, '');
  const waRaw = (store?.socialLinks?.whatsapp || store?.supportPhone || '').replace(/\D/g, '');
  return {
    brand: store?.brandName || store?.name || 'our shop',
    city,
    sameDay: sd?.enabled
      ? {
          on: true,
          cutoff: hourLabel(Number(sd.cutoffHour ?? 17)),
          fee: sd.fee != null ? Number(sd.fee) : null,
          eta: sd.etaLabel?.trim() || 'Delivered today',
        }
      : null,
    india: {
      days: '4–9',
      fee: Number(store?.shippingFee ?? 0),
      freeAbove: Number(store?.freeShippingMin ?? 0),
      cod: Boolean(store?.codEnabled),
    },
    phone: phoneDigits ? (phoneDigits.length === 10 ? `+91 ${phoneDigits.slice(0, 5)} ${phoneDigits.slice(5)}` : `+${phoneDigits}`) : null,
    whatsapp: waRaw ? (waRaw.length === 10 ? `91${waRaw}` : waRaw) : null,
    email: store?.supportEmail?.trim() || null,
    address,
    instagram: store?.socialLinks?.instagram || null,
    facebook: store?.socialLinks?.facebook || null,
  };
}

export type FaqItem = { id: string; q: string; a: string; keywords: string[] };

/** Customer questions with answers built from the store's settings. Used by the FAQ, home page and help bot. */
export function storeFaq(f: StoreFacts): FaqItem[] {
  const shipLine =
    f.india.freeAbove > 0
      ? `Delivery is ${inr(f.india.fee)} or more by parcel weight and pincode, and free on orders above ${inr(f.india.freeAbove)}.`
      : `Delivery charge depends on parcel weight and pincode; you see the exact amount at checkout.`;
  const items: FaqItem[] = [
    {
      id: 'last',
      q: 'How long do pipe cleaner flowers last?',
      a: 'For years. They are made of soft chenille wire, so there is nothing to wilt, drop or rot. Keep them out of direct rain and they keep their shape and colour.',
      keywords: ['last', 'long', 'years', 'wilt', 'durable', 'enni rojulu', 'kalam'],
    },
    {
      id: 'care',
      q: 'How do I take care of the bouquet?',
      a: 'No water and no sunlight needed. Dust it gently with a soft brush or a hair dryer on cool once a month. If a petal bends, shape it back with your fingers.',
      keywords: ['care', 'clean', 'dust', 'water', 'maintain', 'wash'],
    },
  ];
  if (f.sameDay) {
    items.push({
      id: 'same-day',
      q: `Do you deliver the same day${f.city ? ` in ${f.city}` : ''}?`,
      a: `Yes. Order before ${f.sameDay.cutoff} and choose Same-day at checkout. ${f.sameDay.eta}.${f.sameDay.fee != null ? ` Same-day delivery costs ${inr(f.sameDay.fee)} and is paid online.` : ''} After ${f.sameDay.cutoff}, it goes out the next day.`,
      keywords: ['same day', 'same-day', 'today', 'urgent', 'hyderabad', 'quick', 'fast', 'eroju', 'ivala', 'immediate'],
    });
  }
  items.push(
    {
      id: 'india',
      q: 'Do you deliver all over India?',
      a: `Yes, to almost every pincode in India by courier, usually in ${f.india.days} days. ${shipLine} Check your pincode at checkout to see the exact charge.`,
      keywords: ['india', 'deliver', 'delivery', 'shipping', 'ship', 'pincode', 'days', 'courier', 'charge', 'eppudu', 'vastundi'],
    },
    {
      id: 'cod',
      q: 'Is cash on delivery available?',
      a: f.india.cod
        ? 'Yes, cash on delivery is available for courier orders. Same-day orders are paid online. UPI, cards and net banking are also accepted.'
        : 'We take UPI, cards and net banking. Cash on delivery is not available right now.',
      keywords: ['cod', 'cash', 'pay', 'payment', 'upi', 'card'],
    },
    {
      id: 'returns',
      q: 'What if my bouquet arrives damaged?',
      a: 'Send us a photo within 7 days of delivery and we replace it or refund you. Unused items can also be returned within 7 days. See the Returns page for details.',
      keywords: ['return', 'refund', 'damage', 'damaged', 'broken', 'exchange', 'replace'],
    },
    {
      id: 'custom',
      q: 'Can I choose colours or add a name?',
      a: 'Yes. Add your colours or a short gift message in the note at checkout, or message us on WhatsApp for a fully custom bouquet. We confirm before we start making it.',
      keywords: ['custom', 'colour', 'color', 'name', 'message', 'personal', 'gift note', 'personalise'],
    },
    {
      id: 'real',
      q: 'Why choose pipe cleaner flowers over fresh flowers?',
      a: 'Fresh flowers last about a week and need water every day. These last for years with no care, carry no pollen, travel safely by courier and can be made in any colour, including ones nature does not grow.',
      keywords: ['real', 'fresh', 'natural', 'better', 'why', 'difference', 'allergy', 'pollen'],
    },
  );
  return items;
}
