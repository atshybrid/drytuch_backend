'use client';

import { Sparkles } from 'lucide-react';
import {
  defaultProductCustomOrderForKind,
  parseProductCustomOrderConfig,
  type CustomOrderKind,
  type ProductCustomOrderConfig,
} from '@/lib/custom-order-config';
import { customOrderKind } from '@/lib/custom-order';
import { themeIdForStore } from '@/lib/store-theme';
import type { StoreProduct } from '@/lib/api/types';

type Props = {
  form: Record<string, unknown>;
  setForm: React.Dispatch<React.SetStateAction<Record<string, unknown>>>;
  storeSlug?: string;
  storeCustomOrdersEnabled?: boolean;
  /** Product name/category for auto-detect hint while creating */
  productName?: string;
  categorySlug?: string;
  editingProduct?: StoreProduct | null;
};

function detectKindHint(props: Props): CustomOrderKind | null {
  if (props.editingProduct) return customOrderKind(props.editingProduct);
  const slug = (props.categorySlug ?? '').toLowerCase();
  const text = `${props.productName ?? ''} ${slug}`.toLowerCase();
  if (
    slug.includes('pipe') ||
    slug.includes('bouquet') ||
    text.includes('bouquet') ||
    text.includes('flower')
  ) {
    return 'bouquet';
  }
  if (
    slug.includes('rakhi') ||
    slug.includes('frame') ||
    slug.includes('lippan') ||
    slug.includes('resin') ||
    text.includes('rakhi') ||
    text.includes('frame') ||
    text.includes('photo')
  ) {
    if (text.includes('rakhi') || text.includes('photo keychain')) return 'photo-upload';
    return 'photo-frame';
  }
  return null;
}

function readConfig(props: Props): ProductCustomOrderConfig | null {
  const raw = props.form.customOrderConfig;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      return parseProductCustomOrderConfig(JSON.parse(raw));
    } catch {
      return null;
    }
  }
  if (props.editingProduct?.customOrderConfig) {
    return parseProductCustomOrderConfig(props.editingProduct.customOrderConfig);
  }
  return null;
}

export function AdminProductCustomOrderSettings(props: Props) {
  const theme = themeIdForStore({ slug: props.storeSlug });
  const show =
    props.storeCustomOrdersEnabled &&
    (theme === 'home-decor' || (props.storeSlug ?? '').includes('craft'));
  if (!show) return null;

  const hintKind = detectKindHint(props);
  const config = readConfig(props);
  const mode = config?.enabled === false ? 'off' : config?.enabled === true ? 'on' : 'auto';
  const kind =
    config?.kind && config.kind !== 'auto'
      ? config.kind
      : hintKind ?? 'photo-frame';
  const effective =
    config ??
    (hintKind ? defaultProductCustomOrderForKind(hintKind) : { enabled: undefined as boolean | undefined });

  function patchConfig(patch: Partial<ProductCustomOrderConfig>) {
    const next = { ...effective, ...config, ...patch };
    props.setForm((f) => ({
      ...f,
      customOrderConfig: JSON.stringify(next),
    }));
  }

  function setMode(next: 'auto' | 'on' | 'off') {
    if (next === 'off') {
      patchConfig({ enabled: false });
      return;
    }
    if (next === 'on') {
      patchConfig({ ...defaultProductCustomOrderForKind(kind), enabled: true, kind });
      return;
    }
    props.setForm((f) => ({ ...f, customOrderConfig: '' }));
  }

  const active = mode === 'on' || (mode === 'auto' && hintKind != null);

  return (
    <section className="space-y-4 rounded-2xl border border-leaf/25 bg-meadow/30 p-5">
      <div className="flex items-start gap-2">
        <Sparkles size={18} className="mt-0.5 text-leaf" />
        <div>
          <h3 className="font-display text-lg text-forest">Custom order (this product)</h3>
          <p className="mt-1 text-sm text-muted">
            Per-item made-to-order rules — what the customer must provide (photo, flowers, or
            physical material).
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 text-sm">
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="product-custom-mode"
            checked={mode === 'auto'}
            onChange={() => setMode('auto')}
          />
          Auto{' '}
          {hintKind
            ? `(detected: ${
                hintKind === 'bouquet'
                  ? 'bouquet'
                  : hintKind === 'photo-upload'
                    ? 'photo upload only'
                    : 'photo frame'
              })`
            : '(ready-made)'}
        </label>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="product-custom-mode"
            checked={mode === 'on'}
            onChange={() => setMode('on')}
          />
          Custom order ON
        </label>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="product-custom-mode"
            checked={mode === 'off'}
            onChange={() => setMode('off')}
          />
          Ready-made (no custom panel)
        </label>
      </div>

      {active ? (
        <>
          <label className="block text-sm">
            <span className="mb-1.5 block text-muted">Order type</span>
            <select
              value={config?.kind && config.kind !== 'auto' ? config.kind : kind}
              onChange={(e) =>
                patchConfig({
                  enabled: true,
                  kind: e.target.value as CustomOrderKind,
                  ...defaultProductCustomOrderForKind(e.target.value as CustomOrderKind),
                })
              }
              className="w-full rounded-xl border border-forest/15 bg-white px-3 py-2.5 text-sm"
            >
              <option value="photo-upload">Photo upload only (Rakhi, keychain, etc.)</option>
              <option value="photo-frame">Photo / Lippan / Resin frame (full form)</option>
              <option value="bouquet">Pipe-cleaner bouquet (pick flowers)</option>
            </select>
          </label>

          <div className="space-y-2 rounded-xl bg-white/80 p-3 text-sm ring-1 ring-forest/8">
            <p className="font-semibold text-forest">Customer must provide</p>
            {(config?.kind ?? kind) === 'bouquet' ? (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={config?.flowers !== false}
                  onChange={(e) => patchConfig({ enabled: true, flowers: e.target.checked })}
                />
                Flower picker (choose stems & extras)
              </label>
            ) : null}
            {(config?.kind ?? kind) === 'photo-frame' ? (
              <>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={config?.frameName !== false}
                    onChange={(e) => patchConfig({ enabled: true, frameName: e.target.checked })}
                  />
                  Name on frame
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={config?.frameArtStyle !== false}
                    onChange={(e) =>
                      patchConfig({ enabled: true, frameArtStyle: e.target.checked })
                    }
                  />
                  Art style picker
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={config?.frameSize !== false}
                    onChange={(e) => patchConfig({ enabled: true, frameSize: e.target.checked })}
                  />
                  Size picker
                </label>
              </>
            ) : null}
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={config?.customerPhoto === true}
                onChange={(e) =>
                  patchConfig({
                    enabled: true,
                    customerPhoto: e.target.checked,
                    sendMaterial: config?.sendMaterial ?? effective.sendMaterial,
                  })
                }
              />
              Customer photo upload
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={config?.sendMaterial === true}
                onChange={(e) =>
                  patchConfig({
                    enabled: true,
                    sendMaterial: e.target.checked,
                    customerPhoto: config?.customerPhoto ?? effective.customerPhoto,
                  })
                }
              />
              Send physical photo / material (courier to studio)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={config?.requirePhotoOrMaterial !== false}
                onChange={(e) =>
                  patchConfig({ enabled: true, requirePhotoOrMaterial: e.target.checked })
                }
              />
              Require photo OR material before add to bag
            </label>
          </div>
          <p className="text-xs text-muted">
            Photo upload only → Rakhi / small personalized items (photo required). Photo frame →
            name, art, size + photo. Bouquet → flower picker. Ready vase → &quot;Ready-made&quot;.
          </p>
        </>
      ) : null}
    </section>
  );
}

export function productCustomOrderConfigForSave(
  form: Record<string, unknown>,
): Record<string, unknown> | null | undefined {
  if (form.customOrderConfig == null) return undefined;
  if (typeof form.customOrderConfig === 'string') {
    const trimmed = form.customOrderConfig.trim();
    if (!trimmed) return null;
    try {
      return JSON.parse(trimmed) as Record<string, unknown>;
    } catch {
      return undefined;
    }
  }
  return form.customOrderConfig as Record<string, unknown>;
}
