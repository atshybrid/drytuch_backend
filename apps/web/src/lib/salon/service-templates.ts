export type ServiceTemplate = {
  id: string;
  label: string;
  name: string;
  categoryMatch: string[];
  durationMins: number;
  price: number;
  description: string;
  inclusions: string[];
};

/** Quick-start templates for common salon/spa services */
export const SERVICE_TEMPLATES: ServiceTemplate[] = [
  {
    id: 'haircut',
    label: '✂️ Haircut',
    name: 'Signature Haircut',
    categoryMatch: ['hair'],
    durationMins: 45,
    price: 699,
    description: 'Cut, wash & style',
    inclusions: ['Consultation', 'Hair wash', 'Cut & trim', 'Blow dry', 'Light head massage'],
  },
  {
    id: 'color',
    label: '🎨 Hair colour',
    name: 'Global Color',
    categoryMatch: ['hair'],
    durationMins: 120,
    price: 3499,
    description: 'Full head global colour with after-care',
    inclusions: [
      'Scalp check',
      'Global colour application',
      'Processing & rinse',
      'Shampoo & conditioner',
      'Blow dry',
    ],
  },
  {
    id: 'keratin',
    label: '✨ Keratin',
    name: 'Keratin Smooth',
    categoryMatch: ['hair'],
    durationMins: 150,
    price: 4999,
    description: 'Smoothening keratin treatment',
    inclusions: [
      'Hair analysis',
      'Deep cleanse shampoo',
      'Keratin application',
      'Flat iron seal',
      'After-care advice',
    ],
  },
  {
    id: 'facial',
    label: '🌸 Facial',
    name: 'Glow Facial',
    categoryMatch: ['skin'],
    durationMins: 60,
    price: 1499,
    description: 'Deep cleanse & glow facial',
    inclusions: [
      'Skin analysis',
      'Double cleanse',
      'Steam & extraction',
      'Face massage',
      'Glow mask',
      'Toner & moisturizer',
      'SPF finish',
    ],
  },
  {
    id: 'cleanup',
    label: '🧴 Cleanup',
    name: 'Basic Cleanup',
    categoryMatch: ['skin'],
    durationMins: 30,
    price: 599,
    description: 'Express cleanse & polish',
    inclusions: ['Cleanse', 'Scrub', 'Toner', 'Light massage', 'Moisturizer'],
  },
  {
    id: 'manicure',
    label: '💅 Manicure',
    name: 'Classic Manicure',
    categoryMatch: ['nails'],
    durationMins: 40,
    price: 499,
    description: 'Nail shape, cuticle & polish',
    inclusions: [
      'Nail shaping',
      'Cuticle trim',
      'Hand soak',
      'Hand massage',
      'Polish application',
    ],
  },
  {
    id: 'pedicure',
    label: '🦶 Pedicure',
    name: 'Spa Pedicure',
    categoryMatch: ['nails', 'spa'],
    durationMins: 50,
    price: 699,
    description: 'Foot soak, scrub & polish',
    inclusions: [
      'Foot soak',
      'Callus care',
      'Scrub & massage',
      'Nail shape',
      'Polish application',
    ],
  },
  {
    id: 'massage',
    label: '💆 Massage',
    name: 'Aroma Massage 60',
    categoryMatch: ['spa'],
    durationMins: 60,
    price: 1899,
    description: 'Full body aromatherapy massage',
    inclusions: [
      'Welcome drink',
      'Consultation',
      'Aroma oil selection',
      'Full body massage',
      'Hot towel compress',
      'Shower access',
    ],
  },
];

const CATEGORY_INCLUSIONS: Record<string, string[]> = {
  hair: [
    'Consultation',
    'Hair wash',
    'Cut & trim',
    'Blow dry',
    'Head massage',
    'Styling',
    'Hair mask',
    'Serum finish',
  ],
  skin: [
    'Skin analysis',
    'Double cleanse',
    'Steam',
    'Extraction',
    'Face massage',
    'Face mask',
    'Toner',
    'Moisturizer',
    'SPF finish',
  ],
  nails: [
    'Nail shaping',
    'Cuticle care',
    'Hand soak',
    'Foot soak',
    'Scrub',
    'Hand massage',
    'Polish application',
    'Top coat',
  ],
  spa: [
    'Welcome drink',
    'Consultation',
    'Aromatherapy',
    'Body scrub',
    'Full body massage',
    'Hot towel',
    'Shower access',
    'Relaxation time',
  ],
};

const KEYWORD_INCLUSIONS: Array<{ match: RegExp; items: string[] }> = [
  {
    match: /haircut|cut|trim|style/i,
    items: ['Consultation', 'Hair wash', 'Cut & trim', 'Blow dry', 'Styling'],
  },
  {
    match: /color|colour|highlight|balayage/i,
    items: ['Scalp check', 'Colour application', 'Processing', 'Rinse', 'Blow dry'],
  },
  {
    match: /keratin|smoothen|straight/i,
    items: ['Hair analysis', 'Keratin application', 'Flat iron seal', 'After-care advice'],
  },
  {
    match: /facial|glow|anti.?age|gold/i,
    items: ['Skin analysis', 'Cleanse', 'Steam', 'Face massage', 'Mask', 'Moisturizer'],
  },
  {
    match: /cleanup|clean.?up|express/i,
    items: ['Cleanse', 'Scrub', 'Toner', 'Light massage', 'Moisturizer'],
  },
  {
    match: /manicure|nail/i,
    items: ['Nail shaping', 'Cuticle care', 'Hand massage', 'Polish'],
  },
  {
    match: /pedicure|foot/i,
    items: ['Foot soak', 'Scrub', 'Callus care', 'Foot massage', 'Polish'],
  },
  {
    match: /massage|aroma|spa|body/i,
    items: ['Consultation', 'Aroma oil', 'Full body massage', 'Hot towel', 'Shower'],
  },
  {
    match: /wax/i,
    items: ['Pre-wax cleanse', 'Wax application', 'Post-wax soothing gel', 'After-care tips'],
  },
  {
    match: /thread|brow|lash/i,
    items: ['Consultation', 'Threading/shaping', 'Soothing gel', 'After-care advice'],
  },
];

function norm(s: string) {
  return s.toLowerCase().trim();
}

export function categoryKey(categoryName: string) {
  const n = norm(categoryName);
  if (n.includes('hair')) return 'hair';
  if (n.includes('skin') || n.includes('face')) return 'skin';
  if (n.includes('nail')) return 'nails';
  if (n.includes('spa') || n.includes('massage') || n.includes('wellness')) return 'spa';
  return n;
}

/** Suggested inclusions based on category + service name */
export function getInclusionSuggestions(categoryName: string, serviceName: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const add = (items: string[]) => {
    for (const item of items) {
      const key = norm(item);
      if (!seen.has(key)) {
        seen.add(key);
        out.push(item);
      }
    }
  };

  const key = categoryKey(categoryName);
  if (CATEGORY_INCLUSIONS[key]) add(CATEGORY_INCLUSIONS[key]);

  for (const rule of KEYWORD_INCLUSIONS) {
    if (rule.match.test(serviceName)) add(rule.items);
  }

  return out.slice(0, 12);
}

export function findCategoryId(
  categories: Array<{ id?: string; name?: string; slug?: string }>,
  categoryMatch: string[],
) {
  for (const slug of categoryMatch) {
    const hit = categories.find(
      (c) =>
        norm(String(c.slug ?? '')) === slug ||
        norm(String(c.name ?? '')).includes(slug),
    );
    if (hit?.id) return String(hit.id);
  }
  return String(categories[0]?.id ?? '');
}
