export type ProductCustomOrderConfig = {
  /** false = ready-made (no custom panel); true = made-to-order; omit = auto-detect */
  enabled?: boolean;
  /** bouquet | photo-frame | photo-upload | auto — auto uses category/name heuristics */
  kind?: CustomOrderKind | 'auto';
  /** Show flower picker (bouquet items) */
  flowers?: boolean;
  /** Customer can upload a digital photo */
  customerPhoto?: boolean;
  /** Customer can courier physical photo/material */
  sendMaterial?: boolean;
  /** Must provide photo upload OR send material when either option is on */
  requirePhotoOrMaterial?: boolean;
  /** Photo-frame only: collect name on frame (default true for photo-frame) */
  frameName?: boolean;
  /** Photo-frame only: art style picker (default true) */
  frameArtStyle?: boolean;
  /** Photo-frame only: size picker (default true) */
  frameSize?: boolean;
  /** Optional override for customer-facing panel title */
  panelTitle?: string;
  /** Optional override for customer-facing hint text */
  panelHint?: string;
};

export type CustomOrderKind = 'bouquet' | 'photo-frame' | 'photo-upload';

export type CustomOrderFlower = {
  id: string;
  label: string;
  emoji?: string;
  extraPrice: number;
  active?: boolean;
};

export type CustomOrderConfig = {
  enabled: boolean;
  bouquetEnabled?: boolean;
  photoFrameEnabled?: boolean;
  /** Customer must upload photo OR choose to send physical material */
  requirePhotoOrMaterial?: boolean;
  materialSendAddress?: string;
  materialSendNote?: string;
  flowers?: CustomOrderFlower[];
  /** Optional per-size surcharges for photo frames (size label → INR) */
  frameSizeExtras?: Record<string, number>;
};

export const DEFAULT_FLOWER_CATALOG: CustomOrderFlower[] = [
  { id: 'rose', label: 'Rose', emoji: '🌹', extraPrice: 45, active: true },
  { id: 'sunflower', label: 'Sunflower', emoji: '🌻', extraPrice: 50, active: true },
  { id: 'daisy', label: 'Daisy', emoji: '🌼', extraPrice: 40, active: true },
  { id: 'tulip', label: 'Tulip', emoji: '🌷', extraPrice: 45, active: true },
  { id: 'lily', label: 'Lily', emoji: '🪷', extraPrice: 55, active: true },
  { id: 'orchid', label: 'Orchid', emoji: '🌸', extraPrice: 60, active: true },
  { id: 'lavender', label: 'Lavender', emoji: '💜', extraPrice: 40, active: true },
  { id: 'marigold', label: 'Marigold', emoji: '🏵️', extraPrice: 35, active: true },
  { id: 'carnation', label: 'Carnation', emoji: '🌺', extraPrice: 40, active: true },
  { id: 'peony', label: 'Peony', emoji: '🌸', extraPrice: 65, active: true },
  { id: 'bee', label: 'Bumble Bee', emoji: '🐝', extraPrice: 75, active: true },
  { id: 'leaf', label: 'Greenery', emoji: '🌿', extraPrice: 25, active: true },
];

export function defaultCustomOrderConfig(
  store?: { address?: string | null; supportPhone?: string | null } | null,
): CustomOrderConfig {
  const addr = store?.address?.trim() || '';
  const phone = store?.supportPhone?.trim() || '';
  const lines = [addr, phone ? `Phone: ${phone}` : ''].filter(Boolean);
  return {
    enabled: false,
    bouquetEnabled: true,
    photoFrameEnabled: true,
    requirePhotoOrMaterial: true,
    materialSendAddress: lines.join('\n'),
    materialSendNote:
      'Courier your photo or reference print in a flat envelope/box. Write your name & mobile on the package.',
    flowers: DEFAULT_FLOWER_CATALOG.map((f) => ({ ...f })),
    frameSizeExtras: { 'A3': 150, '12×12"': 200 },
  };
}

export function parseCustomOrderConfig(raw: unknown): CustomOrderConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.enabled !== 'boolean') return null;
  return {
    enabled: o.enabled,
    bouquetEnabled: o.bouquetEnabled !== false,
    photoFrameEnabled: o.photoFrameEnabled !== false,
    requirePhotoOrMaterial: o.requirePhotoOrMaterial !== false,
    materialSendAddress:
      typeof o.materialSendAddress === 'string' ? o.materialSendAddress : '',
    materialSendNote: typeof o.materialSendNote === 'string' ? o.materialSendNote : '',
    flowers: Array.isArray(o.flowers)
      ? o.flowers
          .filter((f): f is CustomOrderFlower => {
            if (!f || typeof f !== 'object') return false;
            const x = f as Record<string, unknown>;
            return typeof x.id === 'string' && typeof x.label === 'string';
          })
          .map((f) => ({
            id: f.id,
            label: f.label,
            emoji: f.emoji,
            extraPrice: Number((f as CustomOrderFlower).extraPrice) || 0,
            active: (f as CustomOrderFlower).active !== false,
          }))
      : DEFAULT_FLOWER_CATALOG,
    frameSizeExtras:
      o.frameSizeExtras && typeof o.frameSizeExtras === 'object'
        ? (o.frameSizeExtras as Record<string, number>)
        : {},
  };
}

export function activeFlowers(config: CustomOrderConfig): CustomOrderFlower[] {
  const list = config.flowers?.length ? config.flowers : DEFAULT_FLOWER_CATALOG;
  return list.filter((f) => f.active !== false);
}

export function materialSendAddress(config: CustomOrderConfig, storeAddress?: string | null) {
  return config.materialSendAddress?.trim() || storeAddress?.trim() || '';
}

export function parseProductCustomOrderConfig(raw: unknown): ProductCustomOrderConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const kind =
    o.kind === 'bouquet' ||
    o.kind === 'photo-frame' ||
    o.kind === 'photo-upload' ||
    o.kind === 'auto'
      ? o.kind
      : undefined;
  return {
    enabled: typeof o.enabled === 'boolean' ? o.enabled : undefined,
    kind,
    flowers: typeof o.flowers === 'boolean' ? o.flowers : undefined,
    customerPhoto: typeof o.customerPhoto === 'boolean' ? o.customerPhoto : undefined,
    sendMaterial: typeof o.sendMaterial === 'boolean' ? o.sendMaterial : undefined,
    requirePhotoOrMaterial:
      typeof o.requirePhotoOrMaterial === 'boolean' ? o.requirePhotoOrMaterial : undefined,
    frameName: typeof o.frameName === 'boolean' ? o.frameName : undefined,
    frameArtStyle: typeof o.frameArtStyle === 'boolean' ? o.frameArtStyle : undefined,
    frameSize: typeof o.frameSize === 'boolean' ? o.frameSize : undefined,
    panelTitle: typeof o.panelTitle === 'string' ? o.panelTitle : undefined,
    panelHint: typeof o.panelHint === 'string' ? o.panelHint : undefined,
  };
}

export function defaultProductCustomOrderForKind(
  kind: CustomOrderKind,
): ProductCustomOrderConfig {
  if (kind === 'bouquet') {
    return {
      enabled: true,
      kind: 'bouquet',
      flowers: true,
      customerPhoto: false,
      sendMaterial: false,
      requirePhotoOrMaterial: false,
    };
  }
  if (kind === 'photo-upload') {
    return {
      enabled: true,
      kind: 'photo-upload',
      flowers: false,
      customerPhoto: true,
      sendMaterial: false,
      requirePhotoOrMaterial: true,
      frameName: false,
      frameArtStyle: false,
      frameSize: false,
    };
  }
  return {
    enabled: true,
    kind: 'photo-frame',
    flowers: false,
    customerPhoto: true,
    sendMaterial: true,
    requirePhotoOrMaterial: true,
    frameName: true,
    frameArtStyle: true,
    frameSize: true,
  };
}
