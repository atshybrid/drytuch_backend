'use client';

import { Sparkles } from 'lucide-react';
import {
  DEFAULT_FLOWER_CATALOG,
  defaultCustomOrderConfig,
  parseCustomOrderConfig,
  type CustomOrderConfig,
  type CustomOrderFlower,
} from '@/lib/custom-order-config';
import { themeIdForStore } from '@/lib/store-theme';

type Props = {
  form: Record<string, unknown>;
  setForm: React.Dispatch<React.SetStateAction<Record<string, string | number | boolean>>>;
  storeSlug?: string;
  storeAddress?: string;
  storePhone?: string;
  /** Raw JSON from API */
  rawConfig?: unknown;
};

function readConfig(props: Props): CustomOrderConfig {
  const parsed = parseCustomOrderConfig(props.rawConfig);
  if (parsed) return parsed;
  return defaultCustomOrderConfig({
    address: props.storeAddress,
    supportPhone: props.storePhone,
  });
}

export function AdminCustomOrderSettings(props: Props) {
  const theme = themeIdForStore({ slug: props.storeSlug });
  const show = theme === 'home-decor' || (props.storeSlug ?? '').includes('craft');
  if (!show) return null;

  const config = readConfig(props);
  const flowers = config.flowers?.length ? config.flowers : DEFAULT_FLOWER_CATALOG;

  function patchConfig(patch: Partial<CustomOrderConfig>) {
    const next = { ...config, ...patch };
    props.setForm((f) => ({
      ...f,
      customOrderConfig: JSON.stringify(next),
    }));
  }

  function patchFlower(id: string, patch: Partial<CustomOrderFlower>) {
    patchConfig({
      flowers: flowers.map((fl) => (fl.id === id ? { ...fl, ...patch } : fl)),
    });
  }

  // Keep serialized config in form for save — parent initializes via useEffect
  return (
    <section className="space-y-4 rounded-2xl border border-leaf/25 bg-meadow/30 p-6">
      <div className="flex items-start gap-2">
        <Sparkles size={18} className="mt-0.5 text-leaf" />
        <div>
          <h2 className="font-display text-xl text-forest">Custom orders</h2>
          <p className="mt-1 text-sm text-muted">
            Bouquet builder, photo frames, per-flower pricing & send-to address for made-to-order
            products (Nish Crafts).
          </p>
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          checked={config.enabled}
          onChange={(e) => patchConfig({ enabled: e.target.checked })}
        />
        Enable custom orders on shop
      </label>

      {config.enabled ? (
        <>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={config.bouquetEnabled !== false}
                onChange={(e) => patchConfig({ bouquetEnabled: e.target.checked })}
              />
              Bouquet builder
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={config.photoFrameEnabled !== false}
                onChange={(e) => patchConfig({ photoFrameEnabled: e.target.checked })}
              />
              Photo / Lippan frames
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={config.requirePhotoOrMaterial !== false}
                onChange={(e) => patchConfig({ requirePhotoOrMaterial: e.target.checked })}
              />
              Require photo upload or send material
            </label>
          </div>

          <label className="block text-sm">
            <span className="mb-1.5 block text-muted">Send physical material to (address)</span>
            <textarea
              rows={3}
              value={config.materialSendAddress ?? ''}
              onChange={(e) => patchConfig({ materialSendAddress: e.target.value })}
              placeholder="Studio address, city, pincode, phone…"
              className="w-full rounded-xl border border-forest/15 bg-white px-3 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-leaf/30"
            />
          </label>

          <label className="block text-sm">
            <span className="mb-1.5 block text-muted">Instructions for customers sending material</span>
            <textarea
              rows={2}
              value={config.materialSendNote ?? ''}
              onChange={(e) => patchConfig({ materialSendNote: e.target.value })}
              className="w-full rounded-xl border border-forest/15 bg-white px-3 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-leaf/30"
            />
          </label>

          <div>
            <p className="mb-2 text-sm font-semibold text-forest">Flower extra price (per stem)</p>
            <div className="space-y-2 rounded-xl bg-white/80 p-3 ring-1 ring-forest/8">
              {flowers.map((f) => (
                <div key={f.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <label className="flex min-w-[140px] items-center gap-2">
                    <input
                      type="checkbox"
                      checked={f.active !== false}
                      onChange={(e) => patchFlower(f.id, { active: e.target.checked })}
                    />
                    <span>
                      {f.emoji} {f.label}
                    </span>
                  </label>
                  <span className="text-muted">+ ₹</span>
                  <input
                    type="number"
                    min={0}
                    step={5}
                    value={f.extraPrice}
                    onChange={(e) =>
                      patchFlower(f.id, { extraPrice: Number(e.target.value) || 0 })
                    }
                    className="w-24 rounded-lg border border-forest/15 px-2 py-1"
                  />
                </div>
              ))}
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}

/** Parse form field for API save */
export function customOrderConfigForSave(
  form: Record<string, unknown>,
): Record<string, unknown> | null | undefined {
  if (form.customOrderConfig == null) return undefined;
  if (typeof form.customOrderConfig === 'string') {
    try {
      return JSON.parse(form.customOrderConfig) as Record<string, unknown>;
    } catch {
      return undefined;
    }
  }
  return form.customOrderConfig as Record<string, unknown>;
}
