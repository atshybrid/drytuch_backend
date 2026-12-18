'use client';

import { useRef, useState } from 'react';
import { Check, ImagePlus, Loader2, MapPin, Minus, Package, Plus, Sparkles, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { storeApi } from '@/lib/api/store';
import type { StoreConfig, StoreProduct } from '@/lib/api/types';
import {
  FRAME_ART_STYLES,
  FRAME_SIZES,
  type BouquetSelection,
  type MaterialMode,
  type PhotoFrameDetails,
  type ResolvedCustomOrder,
  activeFlowers,
  bouquetExtraTotal,
  bouquetMaterialValid,
  bouquetSelectionValid,
  customOrderEnabledForProduct,
  customOrderKind,
  formatBouquetCustomization,
  formatPhotoFrameCustomization,
  formatPhotoUploadCustomization,
  customOrderRequirements,
  materialSendAddress,
  photoFrameValid,
  photoUploadValid,
  resolveCustomOrder,
} from '@/lib/custom-order';
import { parseCustomOrderConfig } from '@/lib/custom-order-config';
import { cn, formatInr } from '@/lib/utils';
import { SafeImage } from '@/components/ui/safe-image';

type Props = {
  product: StoreProduct;
  store?: StoreConfig | null;
  onConfirm: (result: { text: string; extraPrice: number }) => void;
  disabled?: boolean;
};

export function CustomOrderPanel({ product, store, onConfirm, disabled }: Props) {
  const storeConfig = parseCustomOrderConfig(store?.customOrderConfig) ?? null;
  const resolved = storeConfig ? resolveCustomOrder(storeConfig, product) : null;
  if (!resolved) return null;

  const panelTitle =
    resolved.panelTitle ??
    (resolved.kind === 'bouquet'
      ? 'Build your bouquet'
      : resolved.kind === 'photo-upload'
        ? 'Upload your photo'
        : 'Custom photo frame');

  return (
    <section className="mt-6 border-t border-forest/10 pt-6">
      <div className="mb-4 flex items-center gap-2">
        <Sparkles size={16} className="text-leaf" />
        <h2 className="font-display text-xl text-forest">{panelTitle}</h2>
      </div>
      <RequirementsSummary resolved={resolved} />
      {resolved.kind === 'bouquet' ? (
        <BouquetBuilder
          product={product}
          resolved={resolved}
          store={store}
          onConfirm={onConfirm}
          disabled={disabled}
        />
      ) : resolved.kind === 'photo-upload' ? (
        <PhotoUploadBuilder
          product={product}
          resolved={resolved}
          store={store}
          onConfirm={onConfirm}
          disabled={disabled}
        />
      ) : (
        <PhotoFrameBuilder
          product={product}
          resolved={resolved}
          store={store}
          onConfirm={onConfirm}
          disabled={disabled}
        />
      )}
    </section>
  );
}

function RequirementsSummary({ resolved }: { resolved: ResolvedCustomOrder }) {
  const { required, optional } = customOrderRequirements(resolved);
  if (!required.length && !optional.length) return null;

  return (
    <div className="mb-4 rounded-2xl border border-forest/10 bg-white/80 px-4 py-3 text-sm ring-1 ring-forest/6">
      {required.length ? (
        <p className="text-ink">
          <span className="font-semibold text-forest">Required: </span>
          {required.join(' · ')}
        </p>
      ) : null}
      {optional.length ? (
        <p className={cn('text-muted', required.length ? 'mt-1' : '')}>
          <span className="font-semibold text-forest/80">Optional: </span>
          {optional.join(' · ')}
        </p>
      ) : null}
    </div>
  );
}

function MaterialChoice({
  resolved,
  store,
  mode,
  photoUrl,
  uploading,
  onModeChange,
  onUploadClick,
}: {
  resolved: ResolvedCustomOrder;
  store?: StoreConfig | null;
  mode: MaterialMode;
  photoUrl: string;
  uploading: boolean;
  onModeChange: (m: MaterialMode) => void;
  onUploadClick: () => void;
}) {
  const { storeConfig, customerPhoto, sendMaterial, requirePhotoOrMaterial } = resolved;
  if (!customerPhoto && !sendMaterial) return null;
  const sendAddr = materialSendAddress(storeConfig, store?.address);
  const showBoth = customerPhoto && sendMaterial;
  const required = requirePhotoOrMaterial;

  return (
    <div className="space-y-3 rounded-2xl border border-forest/12 bg-meadow/40 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">
        {customerPhoto && !sendMaterial
          ? 'Your photo'
          : sendMaterial && !customerPhoto
            ? 'Send physical material'
            : 'Photo / reference'}
        {required ? <span className="text-danger"> *</span> : null}
      </p>
      {showBoth ? (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onModeChange('upload')}
            className={cn(
              'flex flex-col items-center gap-1.5 rounded-xl border px-3 py-3 text-center text-xs font-semibold transition',
              mode === 'upload'
                ? 'border-leaf bg-white ring-1 ring-leaf/30 text-forest'
                : 'border-forest/10 bg-white/70 text-muted',
            )}
          >
            <Upload size={18} />
            Upload photo
          </button>
          <button
            type="button"
            onClick={() => onModeChange('send')}
            className={cn(
              'flex flex-col items-center gap-1.5 rounded-xl border px-3 py-3 text-center text-xs font-semibold transition',
              mode === 'send'
                ? 'border-leaf bg-white ring-1 ring-leaf/30 text-forest'
                : 'border-forest/10 bg-white/70 text-muted',
            )}
          >
            <Package size={18} />
            Send physical material
          </button>
        </div>
      ) : null}

      {customerPhoto && (mode === 'upload' || !showBoth) ? (
        <button
          type="button"
          disabled={uploading}
          onClick={onUploadClick}
          className="relative flex w-full items-center gap-3 overflow-hidden rounded-xl border border-dashed border-forest/25 bg-white px-3 py-3 text-left text-sm active:bg-meadow/50 disabled:opacity-50"
        >
          {uploading ? (
            <Loader2 size={20} className="animate-spin text-forest" />
          ) : photoUrl ? (
            <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg">
              <SafeImage src={photoUrl} alt="" fill className="object-cover" />
            </span>
          ) : (
            <ImagePlus size={20} className="shrink-0 text-forest" />
          )}
          <span className="text-forest">
            {photoUrl
              ? 'Photo uploaded — tap to change'
              : required
                ? 'Tap to upload your photo (required)'
                : 'Tap to upload a reference photo (optional)'}
          </span>
        </button>
      ) : null}

      {sendMaterial && (mode === 'send' || !showBoth) ? (
        <div className="rounded-xl bg-white/90 px-3 py-3 text-sm ring-1 ring-forest/8">
          <p className="flex items-center gap-1.5 font-semibold text-forest">
            <MapPin size={14} className="text-leaf" /> Send to this address
          </p>
          {sendAddr ? (
            <p className="mt-2 whitespace-pre-line text-ink/80">{sendAddr}</p>
          ) : (
            <p className="mt-2 text-danger">
              Send address not set — ask the shop or add it in Admin → Settings → Custom orders.
            </p>
          )}
          {storeConfig.materialSendNote ? (
            <p className="mt-2 text-xs text-muted">{storeConfig.materialSendNote}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function BouquetBuilder({
  resolved,
  store,
  onConfirm,
  disabled,
}: {
  product: StoreProduct;
  resolved: ResolvedCustomOrder;
  store?: StoreConfig | null;
  onConfirm: Props['onConfirm'];
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const catalog = activeFlowers(resolved.storeConfig);
  const [flowers, setFlowers] = useState<BouquetSelection>({});
  const [message, setMessage] = useState('');
  const defaultMode: MaterialMode = resolved.customerPhoto
    ? 'upload'
    : resolved.sendMaterial
      ? 'send'
      : 'upload';
  const [materialMode, setMaterialMode] = useState<MaterialMode>(defaultMode);
  const [photoUrl, setPhotoUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const extraPrice = bouquetExtraTotal(flowers, catalog);
  const totalStems = Object.values(flowers).reduce((s, n) => s + n, 0);
  const sendAddr = materialSendAddress(resolved.storeConfig, store?.address);

  function setQty(id: string, delta: number) {
    setFlowers((prev) => {
      const next = Math.max(0, Math.min(12, (prev[id] ?? 0) + delta));
      const copy = { ...prev };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
    setConfirmed(false);
  }

  async function onPhotoPick(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please choose a photo (JPEG, PNG, or WebP)');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Photo must be under 5 MB');
      return;
    }
    setUploading(true);
    setConfirmed(false);
    try {
      const { url } = await storeApi.uploadCustomPhoto(file);
      setPhotoUrl(url);
      toast.success('Photo uploaded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  function confirm() {
    if (resolved.flowers && !bouquetSelectionValid(flowers)) {
      toast.error('Pick at least one flower for your bouquet');
      return;
    }
    if (!bouquetMaterialValid(resolved, materialMode, photoUrl, store?.address)) {
      toast.error(
        materialMode === 'upload'
          ? 'Upload a reference photo or switch to send physical material'
          : 'Send address missing — contact the shop',
      );
      return;
    }
    if (materialMode === 'send' && !sendAddr) return;

    const result = formatBouquetCustomization(flowers, catalog, {
      message,
      materialMode,
      photoUrl: materialMode === 'upload' ? photoUrl : undefined,
      sendAddress: materialMode === 'send' ? sendAddr : undefined,
      extraPrice,
    });
    onConfirm(result);
    setConfirmed(true);
    toast.success('Bouquet saved — add to bag when ready');
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Pick pipe-cleaner flowers — each stem can add an extra charge. We&apos;ll arrange your custom bouquet.
      </p>

      <MaterialChoice
        resolved={resolved}
        store={store}
        mode={materialMode}
        photoUrl={photoUrl}
        uploading={uploading}
        onModeChange={(m) => {
          setMaterialMode(m);
          setConfirmed(false);
        }}
        onUploadClick={() => inputRef.current?.click()}
      />
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          void onPhotoPick(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {resolved.flowers ? (
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {catalog.map((flower) => {
          const qty = flowers[flower.id] ?? 0;
          const active = qty > 0;
          return (
            <div
              key={flower.id}
              className={cn(
                'rounded-2xl border p-3 transition',
                active
                  ? 'border-leaf bg-meadow/80 ring-1 ring-leaf/30'
                  : 'border-forest/10 bg-white/70',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-2xl" aria-hidden>
                  {flower.emoji}
                </span>
                <span className="text-caption font-semibold text-leaf">
                  +{formatInr(flower.extraPrice)}
                </span>
              </div>
              <p className="mt-1 text-sm font-medium text-ink">{flower.label}</p>
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  disabled={disabled || qty <= 0}
                  onClick={() => setQty(flower.id, -1)}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-forest/15 bg-sand active:bg-meadow disabled:opacity-40"
                  aria-label={`Remove ${flower.label}`}
                >
                  <Minus size={14} />
                </button>
                <span className="w-5 text-center text-sm font-semibold tabular-nums">{qty}</span>
                <button
                  type="button"
                  disabled={disabled || totalStems >= 24}
                  onClick={() => setQty(flower.id, 1)}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-forest/15 bg-sand active:bg-meadow disabled:opacity-40"
                  aria-label={`Add ${flower.label}`}
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
      ) : null}

      {extraPrice > 0 ? (
        <p className="text-sm font-semibold text-forest">
          Flower extras: +{formatInr(extraPrice)}
        </p>
      ) : null}

      <label className="block">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted">
          Gift message (optional)
        </span>
        <textarea
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            setConfirmed(false);
          }}
          rows={2}
          placeholder="Write a short note for the card…"
          className="mt-1.5 w-full rounded-xl border border-forest/12 bg-white px-3 py-2.5 text-sm outline-hidden ring-leaf/30 focus:ring-2"
        />
      </label>

      <button
        type="button"
        disabled={
          disabled ||
          (resolved.flowers && !bouquetSelectionValid(flowers))
        }
        onClick={confirm}
        className={cn(
          'flex w-full flex-col items-center justify-center gap-0.5 rounded-full py-3 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-40',
          confirmed ? 'bg-sun text-forest-deep' : 'bg-forest text-sand',
        )}
      >
        {confirmed ? (
          <span className="flex items-center gap-2">
            <Check size={16} /> Bouquet saved
          </span>
        ) : (
          <>
            <span>
              Make bouquet · {totalStems} stem{totalStems === 1 ? '' : 's'}
            </span>
            {extraPrice > 0 ? (
              <span className="text-xs font-medium opacity-90">+{formatInr(extraPrice)} extras</span>
            ) : null}
          </>
        )}
      </button>
    </div>
  );
}

function PhotoUploadBuilder({
  product,
  resolved,
  store,
  onConfirm,
  disabled,
}: {
  product: StoreProduct;
  resolved: ResolvedCustomOrder;
  store?: StoreConfig | null;
  onConfirm: Props['onConfirm'];
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const defaultMode: MaterialMode = resolved.customerPhoto
    ? 'upload'
    : resolved.sendMaterial
      ? 'send'
      : 'upload';
  const [details, setDetails] = useState<PhotoFrameDetails>({
    customerName: '',
    artStyle: FRAME_ART_STYLES[0],
    size: FRAME_SIZES[1],
    materialMode: defaultMode,
    photoUrl: '',
    notes: '',
  });
  const sendAddr = materialSendAddress(resolved.storeConfig, store?.address);

  async function onPhotoPick(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please choose a photo (JPEG, PNG, or WebP)');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Photo must be under 5 MB');
      return;
    }
    setUploading(true);
    setConfirmed(false);
    try {
      const { url } = await storeApi.uploadCustomPhoto(file);
      setDetails((d) => ({ ...d, photoUrl: url }));
      toast.success('Photo uploaded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  function confirm() {
    if (!photoUploadValid(details, resolved, store?.address)) {
      toast.error(
        details.materialMode === 'upload'
          ? 'Please upload your photo first'
          : 'Send address missing — contact the shop',
      );
      return;
    }
    const result = formatPhotoUploadCustomization(details, {
      sendAddress: details.materialMode === 'send' ? sendAddr : undefined,
      productName: product.name,
    });
    onConfirm(result);
    setConfirmed(true);
    toast.success('Photo saved — add to bag when ready');
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        {resolved.panelHint ??
          'Upload the photo you want on this product. We will use it exactly for your order.'}
      </p>

      <MaterialChoice
        resolved={resolved}
        store={store}
        mode={details.materialMode}
        photoUrl={details.photoUrl}
        uploading={uploading}
        onModeChange={(m) => {
          setDetails((d) => ({ ...d, materialMode: m }));
          setConfirmed(false);
        }}
        onUploadClick={() => inputRef.current?.click()}
      />
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          void onPhotoPick(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <label className="block">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted">
          Special instructions (optional)
        </span>
        <textarea
          value={details.notes ?? ''}
          onChange={(e) => {
            setDetails((d) => ({ ...d, notes: e.target.value }));
            setConfirmed(false);
          }}
          rows={2}
          placeholder="Any placement or cropping notes…"
          className="mt-1.5 w-full rounded-xl border border-forest/12 bg-white px-3 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-leaf/30"
        />
      </label>

      <button
        type="button"
        disabled={disabled || uploading}
        onClick={confirm}
        className={cn(
          'flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-40',
          confirmed ? 'bg-sun text-forest-deep' : 'bg-forest text-sand',
        )}
      >
        {confirmed ? (
          <>
            <Check size={16} /> Photo saved
          </>
        ) : (
          <>Save photo & continue</>
        )}
      </button>
    </div>
  );
}

function PhotoFrameBuilder({
  resolved,
  store,
  onConfirm,
  disabled,
}: {
  product: StoreProduct;
  resolved: ResolvedCustomOrder;
  store?: StoreConfig | null;
  onConfirm: Props['onConfirm'];
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const defaultMode: MaterialMode = resolved.customerPhoto
    ? 'upload'
    : resolved.sendMaterial
      ? 'send'
      : 'upload';
  const [details, setDetails] = useState<PhotoFrameDetails>({
    customerName: '',
    artStyle: FRAME_ART_STYLES[0],
    size: FRAME_SIZES[1],
    materialMode: defaultMode,
    photoUrl: '',
    notes: '',
  });

  const sizeExtra = Number(
    resolved.frameSize ? (resolved.storeConfig.frameSizeExtras?.[details.size] ?? 0) : 0,
  );
  const sendAddr = materialSendAddress(resolved.storeConfig, store?.address);

  async function onPhotoPick(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please choose a photo (JPEG, PNG, or WebP)');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Photo must be under 5 MB');
      return;
    }
    setUploading(true);
    setConfirmed(false);
    try {
      const { url } = await storeApi.uploadCustomPhoto(file);
      setDetails((d) => ({ ...d, photoUrl: url }));
      toast.success('Photo uploaded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  function confirm() {
    if (!photoFrameValid(details, resolved, store?.address)) {
      const missing: string[] = [];
      if (resolved.frameName && !details.customerName.trim()) missing.push('name');
      if (resolved.frameArtStyle && !details.artStyle) missing.push('art style');
      if (resolved.frameSize && !details.size) missing.push('size');
      if (
        resolved.requirePhotoOrMaterial &&
        details.materialMode === 'upload' &&
        resolved.customerPhoto &&
        !details.photoUrl.trim()
      ) {
        missing.push('photo upload');
      }
      toast.error(
        missing.length
          ? `Please fill: ${missing.join(', ')}`
          : 'Upload photo or choose send material',
      );
      return;
    }
    const result = formatPhotoFrameCustomization(details, {
      sendAddress: details.materialMode === 'send' ? sendAddr : undefined,
      sizeExtra,
    });
    onConfirm(result);
    setConfirmed(true);
    toast.success('Custom details saved — add to bag when ready');
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        {resolved.panelHint ??
          'Upload your photo or send physical print — choose art style & size. We will craft your frame by hand.'}
      </p>

      <MaterialChoice
        resolved={resolved}
        store={store}
        mode={details.materialMode}
        photoUrl={details.photoUrl}
        uploading={uploading}
        onModeChange={(m) => {
          setDetails((d) => ({ ...d, materialMode: m }));
          setConfirmed(false);
        }}
        onUploadClick={() => inputRef.current?.click()}
      />
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          void onPhotoPick(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <div className="grid gap-3">
        {resolved.frameName ? (
          <label className="block">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted">
              Name on frame <span className="text-danger">*</span>
            </span>
            <input
              value={details.customerName}
              onChange={(e) => {
                setDetails((d) => ({ ...d, customerName: e.target.value }));
                setConfirmed(false);
              }}
              placeholder="Name or text to print"
              className="mt-1.5 w-full rounded-xl border border-forest/12 bg-white px-3 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-leaf/30"
            />
          </label>
        ) : null}

        {resolved.frameArtStyle || resolved.frameSize ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {resolved.frameArtStyle ? (
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Art style <span className="text-danger">*</span>
                </span>
                <select
                  value={details.artStyle}
                  onChange={(e) => {
                    setDetails((d) => ({ ...d, artStyle: e.target.value }));
                    setConfirmed(false);
                  }}
                  className="mt-1.5 w-full rounded-xl border border-forest/12 bg-white px-3 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-leaf/30"
                >
                  {FRAME_ART_STYLES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {resolved.frameSize ? (
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Size <span className="text-danger">*</span>
                </span>
                <select
                  value={details.size}
                  onChange={(e) => {
                    setDetails((d) => ({ ...d, size: e.target.value }));
                    setConfirmed(false);
                  }}
                  className="mt-1.5 w-full rounded-xl border border-forest/12 bg-white px-3 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-leaf/30"
                >
                  {FRAME_SIZES.map((s) => {
                    const extra = resolved.storeConfig.frameSizeExtras?.[s];
                    return (
                      <option key={s} value={s}>
                        {s}
                        {extra ? ` (+₹${extra})` : ''}
                      </option>
                    );
                  })}
                </select>
              </label>
            ) : null}
          </div>
        ) : null}
      </div>

      {resolved.frameSize && sizeExtra > 0 ? (
        <p className="text-sm font-semibold text-forest">Size extra: +{formatInr(sizeExtra)}</p>
      ) : null}

      <label className="block">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted">
          Special instructions (optional)
        </span>
        <textarea
          value={details.notes ?? ''}
          onChange={(e) => {
            setDetails((d) => ({ ...d, notes: e.target.value }));
            setConfirmed(false);
          }}
          rows={2}
          placeholder="Colour theme, placement, etc."
          className="mt-1.5 w-full rounded-xl border border-forest/12 bg-white px-3 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-leaf/30"
        />
      </label>

      <button
        type="button"
        disabled={disabled || uploading}
        onClick={confirm}
        className={cn(
          'flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-40',
          confirmed ? 'bg-sun text-forest-deep' : 'bg-forest text-sand',
        )}
      >
        {confirmed ? (
          <>
            <Check size={16} /> Details saved
            {sizeExtra > 0 ? ` · +${formatInr(sizeExtra)}` : ''}
          </>
        ) : (
          <>Save custom order{sizeExtra > 0 ? ` (+${formatInr(sizeExtra)})` : ''}</>
        )}
      </button>
    </div>
  );
}

export { customOrderEnabledForProduct, customOrderKind };
