/** Everything a bouquet design can hold. Shop owners: add colours, papers and ready designs here. */

export type FlowerType =
  | 'rose' | 'tulip' | 'lily' | 'daisy' | 'sunflower' | 'loop'
  | 'lavender' | 'blossom' | 'gyp' | 'heart' | 'teddy' | 'chick';

export type Stem = { id: number; type: FlowerType; color: ColourId };
export type Design = {
  stems: Stem[];
  paper: PaperId;
  ribbon: RibbonId;
  net: boolean;
  message: string;
};

export const MAX_STEMS = 18;
export const MESSAGE_MAX = 60;

export const COLOURS = {
  red: ['Red', '#b3122a'],
  maroon: ['Maroon', '#640f24'],
  rose: ['Rose', '#dd3d74'],
  pink: ['Pink', '#f2a3bd'],
  peach: ['Peach', '#f5ae8c'],
  orange: ['Orange', '#ec7420'],
  yellow: ['Yellow', '#f4b31c'],
  white: ['White', '#fbf5ef'],
  lavender: ['Lavender', '#b79ce4'],
  purple: ['Purple', '#7138b8'],
  sky: ['Sky blue', '#7fb7ec'],
  blue: ['Deep blue', '#1f47ba'],
  mint: ['Mint', '#98d5af'],
} as const;
export type ColourId = keyof typeof COLOURS;

type FlowerInfo = {
  label: string;
  colour: ColourId;
  /** Half the picture, in flower units (must match BOX in the render script). */
  half: number;
  /** How far the bloom sits above the middle of its picture. */
  head: number;
  /** Size in the bouquet, and the room it takes among its neighbours. */
  size: number;
  room: number;
  tall?: boolean;
  /** Second wire colour. */
  edge?: (c: ColourId) => string;
  mid?: string;
};

export const FLOWERS: Record<FlowerType, FlowerInfo> = {
  rose: { label: 'Rose', colour: 'red', half: 0.78, head: 0, size: 0.66, room: 0.42 },
  tulip: { label: 'Tulip', colour: 'pink', half: 1.02, head: 0.24, size: 0.8, room: 0.34, tall: true },
  lily: {
    label: 'Lily', colour: 'pink', half: 1.02, head: 0, size: 0.72, room: 0.47,
    edge: (c) => (c === 'white' ? COLOURS.pink[1] : '#fff6f1'),
  },
  daisy: { label: 'Daisy', colour: 'white', half: 0.68, head: 0, size: 0.8, room: 0.33, mid: '#f4b31c' },
  sunflower: { label: 'Sunflower', colour: 'yellow', half: 0.84, head: 0, size: 0.74, room: 0.42, mid: '#54280f' },
  loop: { label: 'Loop flower', colour: 'rose', half: 0.76, head: 0, size: 0.64, room: 0.36 },
  lavender: { label: 'Lavender', colour: 'purple', half: 1.0, head: 0.4, size: 0.95, room: 0.24, tall: true },
  blossom: { label: 'Mini blossoms', colour: 'peach', half: 0.62, head: 0, size: 0.72, room: 0.34 },
  gyp: { label: "Baby's breath", colour: 'white', half: 0.85, head: 0.4, size: 0.85, room: 0.28, tall: true },
  heart: { label: 'Heart', colour: 'red', half: 0.85, head: 0.2, size: 0.68, room: 0.33 },
  teddy: { label: 'Teddy', colour: 'sky', half: 0.62, head: 0, size: 0.95, room: 0.46, edge: () => '#fff3e6', mid: '#fff3e6' },
  chick: { label: 'Chick', colour: 'yellow', half: 0.55, head: 0, size: 0.8, room: 0.34, mid: '#ec7420' },
};
export const FLOWER_TYPES = Object.keys(FLOWERS) as FlowerType[];

/** [name, paper, border, tissue inside] */
export const PAPERS = {
  blush: ['Blush', '#f3b4c6', '#fff5f3', '#fff1ef'],
  black: ['Black and gold', '#241f22', '#c99a3f', '#f6e6e4'],
  kraft: ['Kraft', '#bf925f', '#a87b4a', '#fbf3e6'],
  ivory: ['Ivory and gold', '#fbf3e7', '#cfa044', '#fff9f2'],
  white: ['White', '#fbf8f6', '#f0e6e4', '#fffdfb'],
  lilac: ['Lilac', '#c9b2e8', '#fbf6ff', '#f5edff'],
  sky: ['Sky', '#a9cced', '#f8fcff', '#eff7ff'],
  mint: ['Mint', '#abdcbe', '#f8fffa', '#effaf2'],
  wine: ['Wine', '#7d1730', '#e7b6bf', '#f9dfe2'],
} as const;
export type PaperId = keyof typeof PAPERS;

export const RIBBONS = {
  pink: ['Pink', '#ea86a9'],
  white: ['White', '#fdf8f5'],
  red: ['Red', '#b5142c'],
  gold: ['Gold', '#d9a53c'],
  lilac: ['Lilac', '#a883da'],
  blue: ['Blue', '#2b54bd'],
  black: ['Black', '#2a2427'],
} as const;
export type RibbonId = keyof typeof RIBBONS;

let uid = 1;
export const nextId = () => uid++;

type Pick = [FlowerType, ColourId, number?];
export function makeDesign(picks: Pick[], paper: PaperId, ribbon: RibbonId, net = false, message = ''): Design {
  return {
    stems: picks.flatMap(([type, color, n = 1]) => Array.from({ length: n }, () => ({ id: nextId(), type, color }))),
    paper,
    ribbon,
    net,
    message,
  };
}

type Look = { name: string; make: () => Design };

/** The bouquets the home page hero moves through, each with its own room colour. */
export const SCENES: Array<Look & { tone: 'wine' | 'plum' | 'leaf' }> = [
  {
    name: 'Red roses in blush paper',
    tone: 'wine',
    make: () => makeDesign([['rose', 'red', 9], ['gyp', 'white', 3], ['loop', 'rose', 2]], 'blush', 'pink'),
  },
  {
    name: 'Garden mix with net frill',
    tone: 'plum',
    make: () => makeDesign([['rose', 'red', 2], ['lily', 'pink', 2], ['tulip', 'pink', 2], ['daisy', 'white', 2], ['rose', 'peach'], ['lavender', 'lavender', 2], ['gyp', 'white', 2], ['loop', 'rose']], 'blush', 'red', true),
  },
  {
    name: 'Sunflowers in kraft paper',
    tone: 'leaf',
    make: () => makeDesign([['sunflower', 'yellow', 5], ['daisy', 'white', 5], ['gyp', 'white', 2]], 'kraft', 'white'),
  },
];

/** Starting points in the studio. */
export const LOOKS: Look[] = [
  { name: 'Red roses, black paper', make: () => makeDesign([['rose', 'red', 9], ['gyp', 'white', 4]], 'black', 'red') },
  { name: 'Pink lilies', make: () => makeDesign([['lily', 'pink', 4], ['rose', 'pink', 3], ['gyp', 'white', 3], ['tulip', 'white', 2]], 'ivory', 'pink', true) },
  { name: 'Sunshine', make: () => makeDesign([['sunflower', 'yellow', 4], ['daisy', 'white', 5], ['gyp', 'white', 2]], 'kraft', 'white') },
  { name: 'Lavender field', make: () => makeDesign([['lavender', 'purple', 4], ['tulip', 'lavender', 3], ['loop', 'pink', 3], ['daisy', 'white', 2]], 'lilac', 'lilac', true) },
  { name: 'Little teddy', make: () => makeDesign([['teddy', 'sky'], ['tulip', 'blue', 2], ['blossom', 'white', 3], ['daisy', 'sky', 3]], 'sky', 'white', true) },
];

/** Products in the shop that can be opened in the studio, matched by a part of their web address. */
const READY: Array<[string, () => Design]> = [
  ['bouquet-pink-lavender', () => makeDesign([['tulip', 'maroon', 2], ['blossom', 'pink', 2], ['lily', 'lavender', 2], ['lily', 'pink']], 'blush', 'pink')],
  ['blue-crochet-flower-bouquet-blue-white', () => makeDesign([['tulip', 'blue', 4], ['daisy', 'sky', 4], ['blossom', 'white', 4]], 'sky', 'blue')],
  ['sunflower-white-daisy', () => makeDesign([['daisy', 'white', 3], ['sunflower', 'yellow', 2]], 'white', 'gold')],
  ['heart-shaped-flowers', () => makeDesign([['heart', 'red', 3], ['heart', 'pink', 2], ['blossom', 'rose', 3], ['daisy', 'pink', 4]], 'blush', 'pink', true)],
  ['purple-tulip-pink-daisy', () => makeDesign([['tulip', 'purple', 3], ['blossom', 'lavender', 2], ['daisy', 'pink']], 'white', 'lilac')],
  ['pearl-heart-design', () => makeDesign([['heart', 'red'], ['tulip', 'red'], ['lily', 'red']], 'blush', 'white')],
  ['duck-bouquet', () => makeDesign([['chick', 'yellow', 15]], 'white', 'white', true)],
  ['multicolor-handmade-pipe-cleaner', () => makeDesign([['tulip', 'pink', 2], ['tulip', 'lavender'], ['tulip', 'purple'], ['lavender', 'purple'], ['blossom', 'pink'], ['daisy', 'white'], ['daisy', 'lavender'], ['daisy', 'rose'], ['sunflower', 'yellow']], 'lilac', 'lilac')],
  ['pipe-cleaner-tulip', () => makeDesign([['lavender', 'lavender', 2], ['tulip', 'pink', 4], ['tulip', 'white', 2], ['tulip', 'lavender', 2], ['blossom', 'pink', 2]], 'blush', 'pink')],
  ['blue-teddy', () => makeDesign([['tulip', 'blue'], ['teddy', 'sky'], ['lily', 'sky']], 'mint', 'white')],
  ['lavender-stems', () => makeDesign([['lavender', 'purple', 4], ['tulip', 'purple', 2], ['lily', 'pink']], 'lilac', 'lilac')],
];
export function designForProduct(slug: string): Design | null {
  return READY.find(([part]) => slug.includes(part))?.[1]() ?? null;
}

const has = <T extends object>(o: T, k: string): k is Extract<keyof T, string> => Object.prototype.hasOwnProperty.call(o, k);

/** Short text for a link, so the shop opens exactly the bouquet the customer made. */
export function encodeDesign(d: Design): string {
  return [d.stems.map((s) => `${s.type}.${s.color}`).join('_'), d.paper, d.ribbon, d.net ? '1' : '0'].join('~');
}

export function decodeDesign(raw: string | null | undefined): Design | null {
  const [stems = '', paper = '', ribbon = '', net] = (raw ?? '').split('~');
  if (!has(PAPERS, paper) || !has(RIBBONS, ribbon)) return null;
  const list: Stem[] = [];
  for (const part of stems.split('_').slice(0, MAX_STEMS)) {
    const [type = '', color = ''] = part.split('.');
    if (has(FLOWERS, type) && has(COLOURS, color)) list.push({ id: nextId(), type, color });
  }
  return { stems: list, paper, ribbon, net: net === '1', message: '' };
}

/** "3 Red Rose" lines for the maker. */
export function recipe(d: Design): Array<{ type: FlowerType; color: ColourId; n: number }> {
  const m = new Map<string, { type: FlowerType; color: ColourId; n: number }>();
  for (const s of d.stems) {
    const k = `${s.type}.${s.color}`;
    const row = m.get(k);
    if (row) row.n += 1;
    else m.set(k, { type: s.type, color: s.color, n: 1 });
  }
  return [...m.values()];
}

export function designLines(d: Design): string[] {
  return [
    `Flowers: ${recipe(d).map((r) => `${r.n} ${COLOURS[r.color][0]} ${FLOWERS[r.type].label}`).join(', ')}`,
    `Paper: ${PAPERS[d.paper][0]}${d.net ? ', with net frill' : ''}`,
    `Ribbon: ${RIBBONS[d.ribbon][0]}`,
    ...(d.message.trim() ? [`Card: ${d.message.trim()}`] : []),
  ];
}
