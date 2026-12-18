import type { StoreProduct } from '@/lib/api/types';
import type {
  CustomOrderConfig,
  CustomOrderFlower,
  CustomOrderKind,
  ProductCustomOrderConfig,
} from '@/lib/custom-order-config';
import {
  activeFlowers,
  defaultProductCustomOrderForKind,
  parseProductCustomOrderConfig,
} from '@/lib/custom-order-config';

export type { CustomOrderKind };

export type MaterialMode = 'upload' | 'send';

export const FRAME_ART_STYLES = [
  'Lippan Art',
  'Resin Art',
  'Minimal Border',
  'Floral Frame',
  'Name Art',
] as const;

export const FRAME_SIZES = ['6×8"', '8×10"', 'A4', 'A3', '12×12"'] as const;

export type BouquetSelection = Record<string, number>;

export type PhotoFrameDetails = {
  customerName: string;
  artStyle: string;
  size: string;
  materialMode: MaterialMode;
  photoUrl: string;
  notes?: string;
};

export type CustomOrderResult = {
  text: string;
  extraPrice: number;
};

export type ResolvedCustomOrder = {
  kind: CustomOrderKind;
  storeConfig: CustomOrderConfig;
  productConfig: ProductCustomOrderConfig;
  flowers: boolean;
  customerPhoto: boolean;
  sendMaterial: boolean;
  requirePhotoOrMaterial: boolean;
  frameName: boolean;
  frameArtStyle: boolean;
  frameSize: boolean;
  panelTitle?: string;
  panelHint?: string;
};

/** Detect made-to-order flow from category, name, or tags. */
export function customOrderKind(product: StoreProduct): CustomOrderKind | null {
  const cat = product.category.slug.toLowerCase();
  const text = `${product.name} ${product.slug} ${(product.tags ?? []).join(' ')}`.toLowerCase();

  if (text.includes('ready piece') || text.includes('ready-piece')) {
    return null;
  }

  if (
    cat === 'pipe-cleaner-arts' ||
    text.includes('pipe cleaner') ||
    text.includes('bouquet') ||
    (text.includes('flower') && !text.includes('pot'))
  ) {
    return 'bouquet';
  }

  if (
    text.includes('rakhi') ||
    text.includes('photo keychain') ||
    text.includes('photo mug') ||
    (text.includes('personalized') && text.includes('photo') && !text.includes('frame'))
  ) {
    return 'photo-upload';
  }

  if (
    cat === 'lippan-art' ||
    cat === 'resin-art' ||
    text.includes('frame') ||
    text.includes('photo') ||
    text.includes('lippan') ||
    text.includes('resin')
  ) {
    return 'photo-frame';
  }

  return null;
}

function resolveKind(
  product: StoreProduct,
  productConfig: ProductCustomOrderConfig | null,
): CustomOrderKind | null {
  const explicit = productConfig?.kind;
  if (explicit && explicit !== 'auto') return explicit;
  return customOrderKind(product);
}

/** Merge store + product rules into effective shop behaviour. */
export function resolveCustomOrder(
  storeConfig: CustomOrderConfig | null | undefined,
  product: StoreProduct,
): ResolvedCustomOrder | null {
  if (!storeConfig?.enabled) return null;

  const productConfig = parseProductCustomOrderConfig(product.customOrderConfig);
  if (productConfig?.enabled === false) return null;

  const kind = resolveKind(product, productConfig);
  if (!kind) return null;

  if (kind === 'bouquet' && storeConfig.bouquetEnabled === false) return null;
  if (
    (kind === 'photo-frame' || kind === 'photo-upload') &&
    storeConfig.photoFrameEnabled === false
  ) {
    return null;
  }

  const defaults = defaultProductCustomOrderForKind(kind);
  const merged: ProductCustomOrderConfig = {
    ...defaults,
    ...productConfig,
    kind,
    enabled: true,
  };

  const flowers = merged.flowers !== false;
  const customerPhoto = merged.customerPhoto === true;
  const sendMaterial = merged.sendMaterial === true;
  const requirePhotoOrMaterial =
    merged.requirePhotoOrMaterial ??
    storeConfig.requirePhotoOrMaterial ??
    (customerPhoto || sendMaterial);
  const frameName = merged.frameName !== false && kind === 'photo-frame';
  const frameArtStyle = merged.frameArtStyle !== false && kind === 'photo-frame';
  const frameSize = merged.frameSize !== false && kind === 'photo-frame';

  return {
    kind,
    storeConfig,
    productConfig: merged,
    flowers,
    customerPhoto,
    sendMaterial,
    requirePhotoOrMaterial: Boolean(requirePhotoOrMaterial),
    frameName,
    frameArtStyle,
    frameSize,
    panelTitle: merged.panelTitle,
    panelHint: merged.panelHint,
  };
}

export function customOrderEnabledForProduct(
  config: CustomOrderConfig | null | undefined,
  product: StoreProduct,
): CustomOrderKind | null {
  return resolveCustomOrder(config, product)?.kind ?? null;
}

export function bouquetExtraTotal(
  flowers: BouquetSelection,
  catalog: CustomOrderFlower[],
): number {
  return catalog.reduce((sum, f) => sum + (flowers[f.id] ?? 0) * (f.extraPrice || 0), 0);
}

export function formatBouquetCustomization(
  flowers: BouquetSelection,
  catalog: CustomOrderFlower[],
  opts?: {
    message?: string;
    materialMode?: MaterialMode;
    photoUrl?: string;
    sendAddress?: string;
    extraPrice?: number;
  },
): CustomOrderResult {
  const picked = catalog
    .filter((f) => (flowers[f.id] ?? 0) > 0)
    .map((f) => {
      const qty = flowers[f.id] ?? 0;
      const lineExtra = qty * (f.extraPrice || 0);
      return lineExtra > 0
        ? `${f.label} ×${qty} (+₹${lineExtra})`
        : `${f.label} ×${qty}`;
    });
  const extraPrice = opts?.extraPrice ?? bouquetExtraTotal(flowers, catalog);
  const lines = ['Custom pipe-cleaner bouquet'];
  if (picked.length) lines.push(`Flowers: ${picked.join(', ')}`);
  if (extraPrice > 0) lines.push(`Flower extras: ₹${extraPrice}`);
  if (opts?.materialMode === 'upload' && opts.photoUrl) {
    lines.push(`Reference photo: ${opts.photoUrl}`);
  }
  if (opts?.materialMode === 'send') {
    lines.push('Material: Customer will courier physical photo/reference');
    if (opts.sendAddress) lines.push(`Send to:\n${opts.sendAddress}`);
  }
  if (opts?.message?.trim()) lines.push(`Note: ${opts.message.trim()}`);
  return { text: lines.join('\n'), extraPrice };
}

export function formatPhotoUploadCustomization(
  details: Pick<PhotoFrameDetails, 'materialMode' | 'photoUrl' | 'notes'>,
  opts?: { sendAddress?: string; productName?: string },
): CustomOrderResult {
  const lines = [`Custom order: ${opts?.productName?.trim() || 'Photo upload'}`];
  if (details.materialMode === 'upload' && details.photoUrl) {
    lines.push(`Photo uploaded: ${details.photoUrl}`);
  }
  if (details.materialMode === 'send') {
    lines.push('Material: Customer will courier physical photo/print');
    if (opts?.sendAddress) lines.push(`Send to:\n${opts.sendAddress}`);
  }
  if (details.notes?.trim()) lines.push(`Note: ${details.notes.trim()}`);
  return { text: lines.join('\n'), extraPrice: 0 };
}

export function formatPhotoFrameCustomization(
  details: PhotoFrameDetails,
  opts?: { sendAddress?: string; sizeExtra?: number },
): CustomOrderResult {
  const sizeExtra = opts?.sizeExtra ?? 0;
  const lines = ['Custom photo frame order'];
  if (details.customerName.trim()) lines.push(`Name: ${details.customerName.trim()}`);
  if (details.artStyle) lines.push(`Art: ${details.artStyle}`);
  if (details.size) {
    lines.push(`Size: ${details.size}${sizeExtra > 0 ? ` (+₹${sizeExtra})` : ''}`);
  }
  if (details.materialMode === 'upload' && details.photoUrl) {
    lines.push(`Photo uploaded: ${details.photoUrl}`);
  }
  if (details.materialMode === 'send') {
    lines.push('Material: Customer will courier physical photo/print');
    if (opts?.sendAddress) lines.push(`Send to:\n${opts.sendAddress}`);
  }
  if (details.notes?.trim()) lines.push(`Note: ${details.notes.trim()}`);
  return { text: lines.join('\n'), extraPrice: sizeExtra };
}

export function bouquetSelectionValid(flowers: BouquetSelection): boolean {
  return Object.values(flowers).some((n) => n > 0);
}

export function bouquetMaterialValid(
  resolved: ResolvedCustomOrder,
  materialMode: MaterialMode,
  photoUrl: string,
  storeAddress?: string | null,
): boolean {
  if (!resolved.customerPhoto && !resolved.sendMaterial) return true;
  if (!resolved.requirePhotoOrMaterial) return true;
  if (materialMode === 'upload') {
    if (!resolved.customerPhoto) return false;
    return !!photoUrl.trim();
  }
  if (materialMode === 'send') {
    if (!resolved.sendMaterial) return false;
    return !!materialSendAddress(resolved.storeConfig, storeAddress);
  }
  return false;
}

export function materialSendAddress(config: CustomOrderConfig, storeAddress?: string | null) {
  return config.materialSendAddress?.trim() || storeAddress?.trim() || '';
}

export function photoUploadValid(
  details: Pick<PhotoFrameDetails, 'materialMode' | 'photoUrl'>,
  resolved: ResolvedCustomOrder,
  storeAddress?: string | null,
): boolean {
  if (!resolved.customerPhoto && !resolved.sendMaterial) return true;
  if (!resolved.requirePhotoOrMaterial) return true;
  if (details.materialMode === 'upload') {
    if (!resolved.customerPhoto) return false;
    return !!details.photoUrl.trim();
  }
  if (details.materialMode === 'send') {
    if (!resolved.sendMaterial) return false;
    return !!materialSendAddress(resolved.storeConfig, storeAddress);
  }
  return false;
}

export function photoFrameValid(
  details: PhotoFrameDetails,
  resolved: ResolvedCustomOrder,
  storeAddress?: string | null,
): boolean {
  if (resolved.frameName && !details.customerName.trim()) return false;
  if (resolved.frameArtStyle && !details.artStyle) return false;
  if (resolved.frameSize && !details.size) return false;
  if (!resolved.customerPhoto && !resolved.sendMaterial) return true;
  if (!resolved.requirePhotoOrMaterial) return true;
  if (details.materialMode === 'upload') {
    if (!resolved.customerPhoto) return false;
    return !!details.photoUrl.trim();
  }
  if (details.materialMode === 'send') {
    if (!resolved.sendMaterial) return false;
    return !!materialSendAddress(resolved.storeConfig, storeAddress);
  }
  return false;
}

export function customOrderRequirements(resolved: ResolvedCustomOrder): {
  required: string[];
  optional: string[];
} {
  const required: string[] = [];
  const optional: string[] = [];

  if (resolved.kind === 'bouquet' && resolved.flowers) {
    required.push('Pick at least one flower');
  }
  if (resolved.customerPhoto && resolved.requirePhotoOrMaterial) {
    required.push('Upload your photo');
  } else if (resolved.customerPhoto) {
    optional.push('Upload a reference photo');
  }
  if (resolved.sendMaterial && resolved.requirePhotoOrMaterial && !resolved.customerPhoto) {
    required.push('Send physical photo/material');
  } else if (resolved.sendMaterial) {
    optional.push('Send physical photo/material');
  }
  if (resolved.frameName) required.push('Name on frame');
  if (resolved.frameArtStyle) required.push('Art style');
  if (resolved.frameSize) required.push('Size');
  if (resolved.kind !== 'bouquet' || !resolved.flowers) {
    optional.push('Special instructions');
  }
  if (resolved.kind === 'bouquet') optional.push('Gift message');

  return { required, optional };
}

export { activeFlowers };
