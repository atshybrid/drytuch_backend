'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { adminApi } from '@/lib/api/admin';
import { cn, formatInr } from '@/lib/utils';
import { Plus, X } from 'lucide-react';
import { ApiError } from '@/lib/api/client';
import { SafeImage } from '@/components/ui/safe-image';
import {
  AdminProductCustomOrderSettings,
  productCustomOrderConfigForSave,
} from '@/components/admin/product-custom-order-settings';
import { parseCustomOrderConfig } from '@/lib/custom-order-config';
import type { StoreProduct } from '@/lib/api/types';

const empty = {
  name: '',
  categoryId: '',
  description: '',
  metaTitle: '',
  metaDescription: '',
  seoKeywords: '',
  tags: '',
  price: 0,
  compareAt: undefined as number | undefined,
  costPrice: undefined as number | undefined,
  fulfillmentType: 'INVENTORY' as 'INVENTORY' | 'DROPSHIP',
  supplierId: '' as string,
  stock: 0,
  gallery: [] as string[],
  video: '' as string,
  unit: 'g',
  weight: undefined as number | undefined,
  lengthCm: undefined as number | undefined,
  widthCm: undefined as number | undefined,
  heightCm: undefined as number | undefined,
  sku: '',
  brand: '',
  gtin: '',
  mpn: '',
  googleProductCategory: '',
  sortOrder: 0,
  featured: false,
  active: true,
  /** Links pack sizes on shop PDP (same id = siblings) */
  tenantProductId: '' as string,
  customOrderConfig: '' as string,
};

function newGroupId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export default function AdminProductsPage() {
  const qc = useQueryClient();
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<StoreProduct | null>(null);
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [videoUrlDraft, setVideoUrlDraft] = useState('');
  const [variantMode, setVariantMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showInactive, setShowInactive] = useState(false);
  const [query, setQuery] = useState('');
  const [tableView, setTableView] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [filter, setFilter] = useState<'all' | 'low' | 'hidden' | 'featured'>('all');
  const fileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-products', showInactive],
    queryFn: () => adminApi.products(showInactive),
  });
  const { data: cats } = useQuery({
    queryKey: ['admin-categories'],
    queryFn: adminApi.categories,
  });
  const { data: supplierData } = useQuery({
    queryKey: ['admin-suppliers'],
    queryFn: adminApi.suppliers,
  });
  const { data: storeSettings } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: adminApi.settings,
  });
  const storeCustomOrdersEnabled = parseCustomOrderConfig(
    storeSettings?.settings?.customOrderConfig,
  )?.enabled;
  const storeSlug = storeSettings?.settings?.storeSlug ?? '';

  const products = data?.products ?? [];
  const q = query.trim().toLowerCase();
  const isLow = (p: (typeof products)[number]) =>
    p.active && p.fulfillmentType !== 'DROPSHIP' && (Number(p.stock) || 0) <= 5;
  const filterCounts = {
    all: products.filter((p) => p.active).length,
    low: products.filter(isLow).length,
    hidden: products.filter((p) => !p.active).length,
    featured: products.filter((p) => p.active && p.featured).length,
  };
  const visible = products.filter((p) => {
    if (filter === 'all' && !p.active) return false;
    if (filter === 'low' && !isLow(p)) return false;
    if (filter === 'hidden' && p.active) return false;
    if (filter === 'featured' && !(p.active && p.featured)) return false;
    return !q || `${p.name} ${p.category?.name ?? ''}`.toLowerCase().includes(q);
  });
  function pickFilter(f: typeof filter) {
    setFilter(f);
    setSelected(new Set());
    // Hidden products are only loaded on request.
    if (f === 'hidden' && !showInactive) setShowInactive(true);
  }
  const groupCounts = products.reduce<Record<string, number>>((acc, p) => {
    const g = p.tenantProductId;
    if (g) acc[g] = (acc[g] ?? 0) + 1;
    return acc;
  }, {});

  const allSelected = useMemo(
    () => products.length > 0 && products.every((p) => selected.has(p.id)),
    [products, selected],
  );

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (allSelected) {
      setSelected(new Set());
      return;
    }
    setSelected(new Set(products.map((p) => p.id)));
  }

  const allVisibleSelected = visible.length > 0 && visible.every((p) => selected.has(p.id));

  function toggleAllVisible() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) visible.forEach((p) => next.delete(p.id));
      else visible.forEach((p) => next.add(p.id));
      return next;
    });
  }

  const save = useMutation({
    mutationFn: async () => {
      const gallery = form.gallery.filter(Boolean);
      let groupId = form.tenantProductId.trim() || undefined;
      // New standalone product: assign a group id so pack variants can attach later
      if (!editing && !groupId) groupId = newGroupId();

      const body: Record<string, unknown> = {
        name: form.name,
        categoryId: form.categoryId,
        description: form.description,
        price: Number(form.price),
        stock: Number(form.stock),
        compareAt: form.compareAt ? Number(form.compareAt) : undefined,
        costPrice: form.costPrice ? Number(form.costPrice) : undefined,
        fulfillmentType: form.fulfillmentType,
        supplierId: form.fulfillmentType === 'DROPSHIP' && form.supplierId ? form.supplierId : null,
        weight: form.weight ? Number(form.weight) : undefined,
        lengthCm: form.lengthCm != null ? Number(form.lengthCm) : undefined,
        widthCm: form.widthCm != null ? Number(form.widthCm) : undefined,
        heightCm: form.heightCm != null ? Number(form.heightCm) : undefined,
        unit: form.unit || undefined,
        sku: form.sku.trim() || undefined,
        brand: form.brand.trim() || undefined,
        gtin: form.gtin.trim() || undefined,
        mpn: form.mpn.trim() || undefined,
        googleProductCategory: form.googleProductCategory.trim() || undefined,
        sortOrder: Number(form.sortOrder) || 0,
        image: gallery[0] || undefined,
        images: gallery.slice(1),
        video: form.video.trim() || null,
        featured: form.featured,
        active: form.active,
        metaTitle: form.metaTitle || undefined,
        metaDescription: form.metaDescription || undefined,
        seoKeywords: form.seoKeywords
          ? form.seoKeywords
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
        tags: form.tags
          ? form.tags
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
        tenantProductId: groupId,
      };
      const productCustom = productCustomOrderConfigForSave(form);
      if (productCustom !== undefined) body.customOrderConfig = productCustom;
      if (editing) return adminApi.updateProduct(editing.id, body);
      return adminApi.createProduct(body);
    },
    onSuccess: (res) => {
      const wasNew = !editing;
      toast.success(
        editing
          ? 'Product updated'
          : variantMode
            ? 'Pack variant added — shop page shows Other packs'
            : 'Product created',
      );
      qc.invalidateQueries({ queryKey: ['admin-products'] });
      if (res?.product) {
        setEditing(res.product);
        setForm((f) => ({
          ...f,
          lengthCm: res.product.lengthCm != null ? Number(res.product.lengthCm) : f.lengthCm,
          widthCm: res.product.widthCm != null ? Number(res.product.widthCm) : f.widthCm,
          heightCm: res.product.heightCm != null ? Number(res.product.heightCm) : f.heightCm,
          weight: res.product.weight != null ? Number(res.product.weight) : f.weight,
        }));
      }
      if (wasNew && res?.product) {
        toast.message('Saved — tap AI dimensions or enter L×W×H below');
        return;
      }
      setOpen(false);
      setEditing(null);
      setVariantMode(false);
      setForm(empty);
      setUrlDraft('');
      setVideoUrlDraft('');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const generateSeo = useMutation({
    mutationFn: async () => {
      const name = form.name.trim();
      if (!name) throw new ApiError(400, 'Enter product name first');
      if (!form.categoryId) throw new ApiError(400, 'Select a category first');

      if (editing) {
        return adminApi.generateProductSeo(editing.id, true);
      }
      return adminApi.generateProductCopy({
        name,
        categoryId: form.categoryId,
        description: form.description || undefined,
        weight: form.weight,
        unit: form.unit || undefined,
      });
    },
    onSuccess: (res) => {
      toast.success(`Description & SEO generated (${res.seo.source})`);
      setForm((f) => ({
        ...f,
        description: res.seo.description,
        metaTitle: res.seo.metaTitle,
        metaDescription: res.seo.metaDescription,
        seoKeywords: res.seo.seoKeywords.join(', '),
        tags: res.seo.tags.join(', '),
      }));
      if ('product' in res && res.product) {
        setEditing(res.product as StoreProduct);
        qc.invalidateQueries({ queryKey: ['admin-products'] });
      }
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'AI generate failed'),
  });

  const generateDims = useMutation({
    mutationFn: async () => {
      if (!editing?.id) throw new ApiError(400, 'Save the product first, then generate dimensions');
      return adminApi.generateDimensions(editing.id, true);
    },
    onSuccess: (res) => {
      const d = res.dimensions;
      toast.success(
        d.source === 'gemini'
          ? `AI filled package size (${d.lengthCm}×${d.widthCm}×${d.heightCm} cm)`
          : `Estimated package size (${d.lengthCm}×${d.widthCm}×${d.heightCm} cm)`,
      );
      setForm((f) => ({
        ...f,
        weight: d.weight,
        unit: d.unit || f.unit,
        lengthCm: d.lengthCm,
        widthCm: d.widthCm,
        heightCm: d.heightCm,
      }));
      if (res.product) setEditing(res.product);
      qc.invalidateQueries({ queryKey: ['admin-products'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'AI dimensions failed'),
  });

  const canGenerateAi =
    form.name.trim().length >= 2 && Boolean(form.categoryId) && !generateSeo.isPending;

  const remove = useMutation({
    mutationFn: (id: string) => adminApi.deleteProduct(id),
    onSuccess: (res) => {
      toast.success(res.soft ? 'Product removed (had orders)' : 'Product deleted');
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(res.id);
        return next;
      });
      qc.invalidateQueries({ queryKey: ['admin-products'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Delete failed'),
  });

  const bulkRemove = useMutation({
    mutationFn: (ids: string[]) => adminApi.bulkDeleteProducts(ids),
    onSuccess: (res) => {
      const total = res.deleted + res.softDeleted;
      toast.success(
        total
          ? `Deleted ${res.deleted}${res.softDeleted ? ` · archived ${res.softDeleted} (orders)` : ''}`
          : 'No products deleted',
      );
      setSelected(new Set());
      setSelectMode(false);
      qc.invalidateQueries({ queryKey: ['admin-products'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Bulk delete failed'),
  });

  function confirmDeleteOne(p: StoreProduct) {
    if (
      !confirm(
        `Delete “${p.name}”?\n\nIf it appears in past orders it will be hidden from the shop instead of permanently removed.`,
      )
    ) {
      return false;
    }
    remove.mutate(p.id);
    return true;
  }

  function confirmBulkDelete() {
    const ids = [...selected];
    if (!ids.length) return;
    if (
      !confirm(
        `Delete ${ids.length} selected product${ids.length > 1 ? 's' : ''}?\n\nProducts with order history are archived (hidden), others are removed permanently.`,
      )
    ) {
      return;
    }
    bulkRemove.mutate(ids);
  }

  function startEdit(p: StoreProduct) {
    setEditing(p);
    setVariantMode(false);
    const cat =
      (p.categoryId ? cats?.categories.find((c) => c.id === p.categoryId) : undefined) ??
      cats?.categories.find((c) => c.slug === p.category.slug);
    const gallery = [p.image, ...(p.images ?? [])].filter(Boolean) as string[];
    setForm({
      name: p.name,
      categoryId: cat?.id ?? p.categoryId ?? '',
      description: p.description ?? '',
      metaTitle: p.metaTitle ?? '',
      metaDescription: p.metaDescription ?? '',
      seoKeywords: (p.seoKeywords ?? []).join(', '),
      tags: (p.tags ?? []).join(', '),
      price: Number(p.price) || 0,
      compareAt: p.compareAt != null ? Number(p.compareAt) : undefined,
      costPrice: p.costPrice != null ? Number(p.costPrice) : undefined,
      fulfillmentType: p.fulfillmentType ?? 'INVENTORY',
      supplierId: p.supplierId ?? '',
      stock: Number(p.stock) || 0,
      gallery,
      video: p.video ?? '',
      unit: p.unit ?? 'g',
      weight: p.weight != null ? Number(p.weight) : undefined,
      lengthCm: p.lengthCm != null ? Number(p.lengthCm) : undefined,
      widthCm: p.widthCm != null ? Number(p.widthCm) : undefined,
      heightCm: p.heightCm != null ? Number(p.heightCm) : undefined,
      sku: p.sku ?? '',
      brand: p.brand ?? '',
      gtin: p.gtin ?? '',
      mpn: p.mpn ?? '',
      googleProductCategory: p.googleProductCategory ?? '',
      sortOrder: Number(p.sortOrder) || 0,
      featured: p.featured,
      active: p.active,
      tenantProductId: p.tenantProductId ?? '',
      customOrderConfig: p.customOrderConfig ? JSON.stringify(p.customOrderConfig) : '',
    });
    setUrlDraft('');
    setVideoUrlDraft('');
    setOpen(true);
  }

  /** Create another pack size that shows as "Other packs" on the shop PDP. */
  async function startAddVariant(p: StoreProduct) {
    let groupId = p.tenantProductId;
    if (!groupId) {
      groupId = newGroupId();
      try {
        await adminApi.updateProduct(p.id, { tenantProductId: groupId });
        qc.invalidateQueries({ queryKey: ['admin-products'] });
      } catch (e) {
        toast.error(e instanceof ApiError ? e.message : 'Could not create variant group');
        return;
      }
    }

    const cat =
      (p.categoryId ? cats?.categories.find((c) => c.id === p.categoryId) : undefined) ??
      cats?.categories.find((c) => c.slug === p.category.slug);
    const gallery = [p.image, ...(p.images ?? [])].filter(Boolean) as string[];
    const baseName = p.name.replace(/\s*\(\d+\s*(g|gm|kg|ml|l)\)\s*$/i, '').trim();

    setEditing(null);
    setVariantMode(true);
    setForm({
      ...empty,
      name: `${baseName} (500gm)`,
      categoryId: cat?.id ?? p.categoryId ?? '',
      description: p.description ?? '',
      metaTitle: '',
      metaDescription: '',
      seoKeywords: (p.seoKeywords ?? []).join(', '),
      tags: (p.tags ?? []).join(', '),
      gallery,
      video: p.video ?? '',
      unit: 'g',
      weight: 500,
      brand: p.brand ?? '',
      googleProductCategory: p.googleProductCategory ?? '',
      tenantProductId: groupId,
      price: Number(p.price) || 0,
      stock: p.stock ?? 0,
      active: true,
      featured: false,
    });
    setUrlDraft('');
    setVideoUrlDraft('');
    setOpen(true);
    toast.message('Adjust name, price, stock & weight for this pack, then Save');
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Enter product name');
      return;
    }
    if (!form.categoryId) {
      toast.error('Select a category');
      return;
    }
    if (Number.isNaN(Number(form.price)) || Number(form.price) < 0) {
      toast.error('Enter a valid price');
      return;
    }
    save.mutate();
  }

  async function onPickFiles(files: FileList | null) {
    if (!files?.length) return;
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (!list.length) {
      toast.error('Select image files (JPEG, PNG, WebP, GIF)');
      return;
    }
    const remaining = Math.max(0, 8 - form.gallery.length);
    if (remaining <= 0) {
      toast.error('Max 8 images');
      return;
    }
    const batch = list.slice(0, remaining);
    setUploading(true);
    try {
      const res = await adminApi.uploadImages(batch);
      setForm((f) => ({ ...f, gallery: [...f.gallery, ...res.urls] }));
      toast.success(`${res.urls.length} image${res.urls.length > 1 ? 's' : ''} uploaded`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Upload failed');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  function addUrl() {
    const url = urlDraft.trim();
    if (!url) return;
    if (form.gallery.length >= 8) {
      toast.error('Max 8 images');
      return;
    }
    setForm((f) => ({ ...f, gallery: [...f.gallery, url] }));
    setUrlDraft('');
  }

  function removeImage(idx: number) {
    setForm((f) => ({
      ...f,
      gallery: f.gallery.filter((_, i) => i !== idx),
    }));
  }

  function makePrimary(idx: number) {
    setForm((f) => {
      if (idx <= 0) return f;
      const next = [...f.gallery];
      const [picked] = next.splice(idx, 1);
      return { ...f, gallery: [picked, ...next] };
    });
  }

  async function onPickVideo(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      toast.error('Select a video file (MP4, WebM, or MOV)');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      toast.error('Video must be under 50MB');
      return;
    }
    setUploadingVideo(true);
    try {
      const res = await adminApi.uploadVideo(file);
      setForm((f) => ({ ...f, video: res.url }));
      setVideoUrlDraft('');
      toast.success('Video uploaded');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Video upload failed');
    } finally {
      setUploadingVideo(false);
      if (videoRef.current) videoRef.current.value = '';
    }
  }

  function addVideoUrl() {
    const url = videoUrlDraft.trim();
    if (!url) return;
    setForm((f) => ({ ...f, video: url }));
    setVideoUrlDraft('');
  }

  function clearVideo() {
    setForm((f) => ({ ...f, video: '' }));
    setVideoUrlDraft('');
  }

  function startNew() {
    setEditing(null);
    setVariantMode(false);
    setForm(empty);
    setUrlDraft('');
    setVideoUrlDraft('');
    setOpen(true);
  }

  return (
    <div className={cn('mx-auto space-y-5', !tableView && 'max-w-3xl')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1
            className="text-[1.75rem] font-bold leading-tight text-[var(--nc-ink)]"
            style={{ fontFamily: 'var(--font-archivo)' }}
          >
            Products
          </h1>
          <p className="text-sm text-muted">
            {filterCounts.all} on sale{filterCounts.low ? ` · ${filterCounts.low} running low` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {selected.size > 0 && tableView && (
            <button
              type="button"
              disabled={bulkRemove.isPending}
              onClick={confirmBulkDelete}
              className="rounded-full bg-danger px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {bulkRemove.isPending ? 'Deleting…' : `Delete selected (${selected.size})`}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setTableView((v) => !v);
              setSelected(new Set());
            }}
            className="hidden rounded-full border border-[var(--nc-line)] bg-[var(--nc-panel)] px-4 py-2.5 text-sm font-medium min-[981px]:inline-flex"
          >
            {tableView ? 'List view' : 'Table view'}
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                const res = await adminApi.generateProductSeoBulk();
                toast.success(
                  `AI SEO: ${res.results.filter((r) => r.ok).length}/${res.processed} products updated`,
                );
                qc.invalidateQueries({ queryKey: ['admin-products'] });
              } catch (e) {
                toast.error(e instanceof ApiError ? e.message : 'Bulk SEO failed');
              }
            }}
            className="hidden rounded-full border border-forest/20 bg-white px-4 py-2.5 text-sm font-medium text-forest min-[981px]:inline-flex"
          >
            AI keywords (missing SEO)
          </button>
          <button
            type="button"
            onClick={startNew}
            className="adm-fab rounded-full bg-forest px-5 py-2.5 text-sm font-semibold text-sand"
            style={selectMode ? { display: 'none' } : undefined}
          >
            <Plus size={18} className="shrink-0" aria-hidden />
            Add product
          </button>
        </div>
      </div>

      <div className="adm-chips flex flex-wrap gap-2" role="tablist" aria-label="Filter products">
        {(
          [
            ['all', 'On sale'],
            ['low', 'Low stock'],
            ['featured', 'Featured'],
            ['hidden', 'Hidden'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={filter === id}
            onClick={() => pickFilter(id)}
            className={cn(
              'shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition',
              filter === id
                ? 'border-[var(--nc-ochre)] bg-[var(--nc-ochre)] text-[var(--nc-ink)]'
                : 'border-[var(--nc-line)] bg-[var(--nc-panel)]',
            )}
          >
            {label}
            {id !== 'hidden' || showInactive ? (
              <span className="ml-1 font-normal opacity-70">{filterCounts[id]}</span>
            ) : null}
          </button>
        ))}
      </div>

      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search products"
        aria-label="Search products"
        className="w-full rounded-xl border border-[var(--nc-line)] bg-[var(--nc-panel)] px-4 py-2.5 text-sm"
      />

      <details className="hidden rounded-2xl min-[981px]:block border border-leaf/30 bg-meadow/50 px-4 py-3 text-sm text-forest">
        <summary className="cursor-pointer font-semibold">
          How to sell more than one pack size
        </summary>
        <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-muted">
          <li>
            <strong>Manual:</strong> open a product → <em>Add pack</em> → set weight/price/stock →
            Save. Shop page shows “Other packs”.
          </li>
          <li>
            <strong>From ERP:</strong> Publish ERP → same product lo 500gm + 1kg variants publish
            cheyyandi (auto-linked).
          </li>
        </ol>
      </details>

      <div
        className={cn(
          'flex items-center gap-2',
          tableView && 'min-[981px]:hidden',
          selectMode &&
            'sticky top-0 z-30 -mx-1 rounded-2xl bg-[var(--nc-paper)] px-1 py-2 min-[981px]:top-16',
        )}
      >
        {selectMode ? (
          <>
            <label className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[var(--nc-panel)] px-3 py-2 text-sm font-medium ring-1 ring-[var(--nc-line)]">
              <input
                type="checkbox"
                className="size-4 accent-[var(--nc-ink)]"
                checked={allVisibleSelected}
                onChange={toggleAllVisible}
              />
              Select all ({visible.length})
            </label>
            <span className="hidden text-sm text-muted min-[981px]:inline">
              {selected.size} selected
            </span>
            <span className="flex-1" />
            <button
              type="button"
              disabled={!selected.size || bulkRemove.isPending}
              onClick={confirmBulkDelete}
              className="rounded-full bg-[var(--nc-red)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
            >
              {bulkRemove.isPending ? 'Deleting…' : `Delete (${selected.size})`}
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectMode(false);
                setSelected(new Set());
              }}
              className="rounded-full px-3 py-2 text-sm font-medium ring-1 ring-[var(--nc-line)]"
            >
              Done
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={!visible.length}
            onClick={() => {
              setSelected(new Set());
              setSelectMode(true);
            }}
            className="ml-auto rounded-full px-4 py-2 text-sm font-medium ring-1 ring-[var(--nc-line)] disabled:opacity-40"
          >
            Select to delete
          </button>
        )}
      </div>

      {/* Phone: app-style list — tap a product to edit */}
      <ul className={cn('adm-group mb-24 min-[981px]:mb-0', tableView && 'min-[981px]:hidden')}>
        {isLoading ? (
          <li className="px-4 py-8 text-center text-sm text-muted">Loading products…</li>
        ) : null}
        {!isLoading && visible.length === 0 ? (
          <li className="px-4 py-8 text-center text-sm text-muted">
            {q
              ? `No products match “${query.trim()}”`
              : filter === 'low'
                ? 'Nothing is running low.'
                : filter === 'hidden'
                  ? 'No hidden products.'
                  : filter === 'featured'
                    ? 'No featured products. Open one and tick Featured.'
                    : 'No products yet. Tap Add product to list your first one.'}
          </li>
        ) : null}
        {visible.map((p) => {
          const stock = Number(p.stock) || 0;
          return (
            <li
              key={p.id}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5',
                selectMode && selected.has(p.id) && 'bg-[var(--nc-paper)]',
              )}
            >
              {selectMode ? (
                <input
                  type="checkbox"
                  aria-label={`Select ${p.name}`}
                  className="size-5 shrink-0 accent-[var(--nc-ink)]"
                  checked={selected.has(p.id)}
                  onChange={() => toggleOne(p.id)}
                />
              ) : null}
              <button
                type="button"
                onClick={() => (selectMode ? toggleOne(p.id) : startEdit(p))}
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
              >
                <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-sand-deep">
                  {p.image ? <SafeImage src={p.image} alt="" fill /> : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[0.9rem] font-medium leading-snug">
                    {p.name.replace(/\*\*/g, '')}
                  </span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                    <span className="font-semibold tabular-nums text-[var(--nc-ink)]">
                      {formatInr(p.price)}
                    </span>
                    {p.fulfillmentType === 'DROPSHIP' ? (
                      <span>Dropship</span>
                    ) : (
                      <span
                        className={stock <= 5 ? 'font-semibold text-[var(--nc-red)]' : undefined}
                      >
                        {stock} in stock
                      </span>
                    )}
                    {!p.active ? <span>Hidden</span> : null}
                  </span>
                </span>
              </button>
              {selectMode ? null : (
                <button
                  type="button"
                  onClick={() => void startAddVariant(p)}
                  className="shrink-0 rounded-full border border-[var(--nc-line)] px-3 py-1.5 text-xs font-semibold"
                >
                  Add pack
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <div
        className={cn(
          'hidden overflow-x-auto rounded-2xl border border-forest/10 bg-white/60',
          tableView && 'min-[981px]:block',
        )}
      >
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-forest/10 text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="w-10 px-4 py-3">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAll}
                  aria-label="Select all products"
                  disabled={products.length === 0}
                />
              </th>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Sell / MRP</th>
              <th className="px-4 py-3">Stock</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-forest/10">
            {isLoading && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted">
                  Loading…
                </td>
              </tr>
            )}
            {!isLoading && visible.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted">
                  No products{showInactive ? '' : ' — deleted items are hidden'}
                </td>
              </tr>
            )}
            {visible.map((p) => (
              <tr key={p.id} className={selected.has(p.id) ? 'bg-forest/5' : undefined}>
                <td className="px-4 py-3">
                  <input
                    type="checkbox"
                    checked={selected.has(p.id)}
                    onChange={() => toggleOne(p.id)}
                    aria-label={`Select ${p.name}`}
                  />
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-sand-deep">
                      {p.image ? (
                        <SafeImage src={p.image} alt={p.name} fill />
                      ) : (
                        <div className="flex h-full items-center justify-center text-2xs text-muted">
                          No img
                        </div>
                      )}
                    </div>
                    <div>
                      <p className="font-medium">{p.name}</p>
                      <p className="text-xs text-muted">
                        {p.category.name}
                        {p.weight != null ? ` · ${p.weight}${p.unit ?? 'g'}` : ''}
                        {p.tenantProductId && (groupCounts[p.tenantProductId] ?? 0) > 1
                          ? ` · ${groupCounts[p.tenantProductId]} packs`
                          : ''}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 tabular-nums">
                  <span className="font-medium">{formatInr(p.price)}</span>
                  {p.compareAt != null && Number(p.compareAt) > Number(p.price) ? (
                    <span className="ml-1.5 text-xs text-muted line-through">
                      {formatInr(p.compareAt)}
                    </span>
                  ) : null}
                </td>
                <td className="px-4 py-3 tabular-nums">
                  {p.fulfillmentType === 'DROPSHIP' ? (
                    <span className="text-xs text-leaf">Dropship</span>
                  ) : (
                    Number(p.stock) || 0
                  )}
                </td>
                <td className="px-4 py-3">
                  <span className={p.active ? 'text-leaf' : 'text-muted'}>
                    {p.active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    className="mr-3 text-forest"
                    onClick={() => void startAddVariant(p)}
                  >
                    Add pack
                  </button>
                  <button type="button" className="mr-3 text-forest" onClick={() => startEdit(p)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className="text-danger disabled:opacity-50"
                    disabled={remove.isPending}
                    onClick={() => confirmDeleteOne(p)}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="adm-editor-wrap fixed inset-0 z-[150] flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4">
          <form onSubmit={onSubmit} className="adm-editor w-full max-w-lg bg-sand shadow-xl">
            <div className="adm-editor-head">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setVariantMode(false);
                }}
                className="adm-editor-close"
                aria-label="Close without saving"
              >
                <X size={20} />
              </button>
              <h2
                className="min-w-0 flex-1 truncate text-[1.1rem] font-bold"
                style={{ fontFamily: 'var(--font-archivo)' }}
              >
                {editing ? 'Edit product' : variantMode ? 'Add pack size' : 'New product'}
              </h2>
              <button
                type="submit"
                disabled={save.isPending || uploading || uploadingVideo}
                className="rounded-full bg-forest px-4 py-1.5 text-sm font-semibold text-sand disabled:opacity-60"
              >
                {save.isPending ? 'Saving…' : 'Save'}
              </button>
            </div>
            <div className="adm-editor-body">
              {variantMode ? (
                <p className="mt-1 text-xs text-muted">
                  Linked as a pack variant — shoppers see “Other packs” (500gm / 1kg) on the product
                  page.
                </p>
              ) : null}
              <div className="mt-4 space-y-3">
                <Field
                  label="Name"
                  value={form.name}
                  onChange={(v) => setForm({ ...form, name: v })}
                />
                <label className="block text-sm">
                  <span className="mb-1 block text-muted">Category</span>
                  <select
                    required
                    value={form.categoryId}
                    onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                    className="w-full rounded-xl border border-forest/15 bg-white px-3 py-2.5"
                  >
                    <option value="">Select…</option>
                    {(cats?.categories ?? [])
                      .slice()
                      .sort((a, b) => {
                        const ap = a.parentId ?? '';
                        const bp = b.parentId ?? '';
                        if (ap !== bp) return ap.localeCompare(bp);
                        return a.name.localeCompare(b.name);
                      })
                      .map((c) => {
                        const parent = c.parentId
                          ? (cats?.categories ?? []).find((p) => p.id === c.parentId)
                          : null;
                        return (
                          <option key={c.id} value={c.id}>
                            {parent ? `${parent.name} › ${c.name}` : c.name}
                          </option>
                        );
                      })}
                  </select>
                </label>
                <label className="block text-sm">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-muted">Description</span>
                    <button
                      type="button"
                      disabled={!canGenerateAi}
                      onClick={() => generateSeo.mutate()}
                      className="rounded-full bg-forest px-3 py-1 text-caption font-semibold text-sand disabled:opacity-40"
                    >
                      {generateSeo.isPending ? 'Generating…' : 'Generate with AI'}
                    </button>
                  </div>
                  <textarea
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    rows={4}
                    placeholder="AI fills this + SEO fields below"
                    className="w-full rounded-xl border border-forest/15 bg-white px-3 py-2.5 outline-hidden ring-forest/25 focus:ring-2"
                  />
                </label>

                <div className="rounded-2xl border border-forest/10 bg-white/70 p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-forest">SEO (AI)</p>
                    <button
                      type="button"
                      disabled={!canGenerateAi}
                      onClick={() => generateSeo.mutate()}
                      className="rounded-full bg-forest px-3 py-1.5 text-xs font-semibold text-sand disabled:opacity-40"
                    >
                      {generateSeo.isPending ? 'Generating…' : 'Generate with AI'}
                    </button>
                  </div>
                  <p className="mb-2 text-xs text-muted">
                    Enter name + category, then generate — fills description, meta title, meta
                    description, keywords & tags.
                  </p>
                  <div className="space-y-2">
                    <Field
                      label="Meta title"
                      value={form.metaTitle}
                      onChange={(v) => setForm({ ...form, metaTitle: v })}
                    />
                    <label className="block text-sm">
                      <span className="mb-1 block text-muted">Meta description</span>
                      <textarea
                        value={form.metaDescription}
                        onChange={(e) => setForm({ ...form, metaDescription: e.target.value })}
                        rows={2}
                        className="w-full rounded-xl border border-forest/15 bg-white px-3 py-2.5"
                      />
                    </label>
                    <Field
                      label="SEO keywords (comma separated)"
                      value={form.seoKeywords}
                      onChange={(v) => setForm({ ...form, seoKeywords: v })}
                    />
                    <Field
                      label="Tags (comma separated)"
                      value={form.tags}
                      onChange={(v) => setForm({ ...form, tags: v })}
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-forest/10 bg-meadow/20 p-3">
                  <label className="block text-sm font-medium text-forest">
                    Fulfillment
                    <select
                      value={form.fulfillmentType}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          fulfillmentType: e.target.value as 'INVENTORY' | 'DROPSHIP',
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-forest/15 bg-white px-3 py-2.5"
                    >
                      <option value="INVENTORY">Own stock</option>
                      <option value="DROPSHIP">Dropship (supplier)</option>
                    </select>
                  </label>
                  {form.fulfillmentType === 'DROPSHIP' ? (
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <label className="col-span-2 block text-sm">
                        <span className="mb-1 block text-muted">Supplier</span>
                        <select
                          value={form.supplierId}
                          onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                          className="w-full rounded-xl border border-forest/15 bg-white px-3 py-2.5"
                          required
                        >
                          <option value="">— Select —</option>
                          {(supplierData?.suppliers ?? []).map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <Field
                        label="Buy price (₹)"
                        type="number"
                        value={form.costPrice != null ? String(form.costPrice) : ''}
                        onChange={(v) => setForm({ ...form, costPrice: v ? Number(v) : undefined })}
                      />
                      <p className="col-span-2 text-xs text-muted">
                        No stock tracking — supplier packs after order. WhatsApp + supplier portal
                        notify on payment.
                      </p>
                    </div>
                  ) : null}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Field
                    label="Sell price (₹)"
                    type="number"
                    value={String(form.price)}
                    onChange={(v) => setForm({ ...form, price: Number(v) })}
                  />
                  <Field
                    label="MRP (₹)"
                    type="number"
                    value={form.compareAt != null ? String(form.compareAt) : ''}
                    onChange={(v) => setForm({ ...form, compareAt: v ? Number(v) : undefined })}
                  />
                  {form.compareAt != null && form.compareAt > form.price && form.price >= 0 && (
                    <p className="col-span-2 text-xs font-medium text-danger">
                      Shop shows strike MRP +{' '}
                      {Math.round(((form.compareAt - form.price) / form.compareAt) * 100)}% off
                    </p>
                  )}
                  <Field
                    label="Stock"
                    type="number"
                    value={String(form.stock)}
                    onChange={(v) => setForm({ ...form, stock: Number(v) })}
                    disabled={form.fulfillmentType === 'DROPSHIP'}
                  />
                  <Field
                    label="Weight"
                    type="number"
                    value={form.weight != null ? String(form.weight) : ''}
                    onChange={(v) => setForm({ ...form, weight: v ? Number(v) : undefined })}
                  />
                  <label className="block text-sm">
                    <span className="mb-1 block text-muted">Unit</span>
                    <select
                      value={form.unit}
                      onChange={(e) => setForm({ ...form, unit: e.target.value })}
                      className="w-full rounded-xl border border-forest/15 bg-white px-3 py-2.5"
                    >
                      <option value="g">g (gram)</option>
                      <option value="kg">kg</option>
                      <option value="ml">ml</option>
                      <option value="l">l (litre)</option>
                      <option value="pc">pc (piece)</option>
                      <option value="pack">pack</option>
                    </select>
                  </label>
                  <Field
                    label="Sort order"
                    type="number"
                    value={String(form.sortOrder)}
                    onChange={(v) => setForm({ ...form, sortOrder: Number(v) || 0 })}
                  />
                </div>

                <div className="rounded-2xl border border-forest/10 bg-meadow/40 p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-forest">Package size (Delhivery)</p>
                      <p className="text-xs text-muted">
                        L × W × H in cm — used for shipping manifest. Save product first for AI.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!editing?.id || generateDims.isPending}
                      onClick={() => generateDims.mutate()}
                      className="rounded-full border border-forest/20 px-3 py-1.5 text-xs font-semibold text-forest disabled:opacity-50"
                      title={!editing?.id ? 'Save product first' : undefined}
                    >
                      {generateDims.isPending ? 'AI…' : 'AI dimensions'}
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Field
                      label="Length (cm)"
                      type="number"
                      value={form.lengthCm != null ? String(form.lengthCm) : ''}
                      onChange={(v) =>
                        setForm({
                          ...form,
                          lengthCm: v ? Number(v) : undefined,
                        })
                      }
                    />
                    <Field
                      label="Width (cm)"
                      type="number"
                      value={form.widthCm != null ? String(form.widthCm) : ''}
                      onChange={(v) =>
                        setForm({
                          ...form,
                          widthCm: v ? Number(v) : undefined,
                        })
                      }
                    />
                    <Field
                      label="Height (cm)"
                      type="number"
                      value={form.heightCm != null ? String(form.heightCm) : ''}
                      onChange={(v) =>
                        setForm({
                          ...form,
                          heightCm: v ? Number(v) : undefined,
                        })
                      }
                    />
                  </div>
                </div>

                <div className="rounded-2xl border border-forest/10 bg-white/70 p-3">
                  <p className="mb-1 text-sm font-semibold text-forest">Advanced options</p>
                  <p className="mb-3 text-xs text-muted">
                    Google Shopping / Merchant Center identifiers. Fill brand + GTIN (or MPN) for
                    better feed quality.
                  </p>
                  <div className="space-y-2">
                    <Field
                      label="SKU"
                      value={form.sku}
                      onChange={(v) => setForm({ ...form, sku: v })}
                    />
                    <Field
                      label="Brand"
                      value={form.brand}
                      onChange={(v) => setForm({ ...form, brand: v })}
                    />
                    <Field
                      label="GTIN / barcode (EAN / UPC)"
                      value={form.gtin}
                      onChange={(v) => setForm({ ...form, gtin: v })}
                    />
                    <Field
                      label="MPN (manufacturer part no.)"
                      value={form.mpn}
                      onChange={(v) => setForm({ ...form, mpn: v })}
                    />
                    <Field
                      label="Google product category"
                      value={form.googleProductCategory}
                      onChange={(v) => setForm({ ...form, googleProductCategory: v })}
                    />
                    <p className="text-caption text-muted">
                      e.g. Food, Beverages &amp; Tobacco &gt; Food Items &gt; Dried Foods — or
                      numeric taxonomy ID from Google.
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm text-muted">Images</span>
                    <span className="text-xs text-muted">{form.gallery.length}/8</span>
                  </div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    multiple
                    className="hidden"
                    onChange={(e) => onPickFiles(e.target.files)}
                  />
                  <button
                    type="button"
                    disabled={uploading || form.gallery.length >= 8}
                    onClick={() => fileRef.current?.click()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-forest/30 bg-white px-3 py-6 text-sm font-medium text-forest transition hover:border-forest/50 hover:bg-white/80 disabled:opacity-50"
                  >
                    {uploading ? 'Uploading…' : 'Upload images'}
                  </button>
                  {form.gallery.length > 0 && (
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {form.gallery.map((src, idx) => (
                        <div
                          key={`${src}-${idx}`}
                          className="group relative aspect-square overflow-hidden rounded-xl bg-sand-deep ring-1 ring-forest/10"
                        >
                          <SafeImage src={src} alt={`Product ${idx + 1}`} fill />
                          {idx === 0 && (
                            <span className="absolute left-1 top-1 rounded bg-forest px-1.5 py-0.5 text-2xs font-semibold text-sand">
                              Primary
                            </span>
                          )}
                          <div className="absolute inset-x-0 bottom-0 flex gap-1 bg-ink/55 p-1 opacity-0 transition group-hover:opacity-100">
                            {idx > 0 && (
                              <button
                                type="button"
                                onClick={() => makePrimary(idx)}
                                className="flex-1 rounded bg-sand/90 px-1 py-0.5 text-2xs font-medium text-forest"
                              >
                                Primary
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => removeImage(idx)}
                              className="flex-1 rounded bg-danger/90 px-1 py-0.5 text-2xs font-medium text-white"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="text-xs text-muted">
                    First image is the primary thumbnail. Optional: paste a URL.
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={urlDraft}
                      onChange={(e) => setUrlDraft(e.target.value)}
                      placeholder="https://…"
                      className="min-w-0 flex-1 rounded-xl border border-forest/15 bg-white px-3 py-2.5 text-sm outline-hidden ring-forest/25 focus:ring-2"
                    />
                    <button
                      type="button"
                      onClick={addUrl}
                      className="shrink-0 rounded-xl border border-forest/20 bg-white px-3 py-2 text-sm font-medium text-forest"
                    >
                      Add
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm text-muted">Video</span>
                    {form.video ? (
                      <button
                        type="button"
                        onClick={clearVideo}
                        className="text-xs font-medium text-danger"
                      >
                        Remove
                      </button>
                    ) : (
                      <span className="text-xs text-muted">Optional · 1 video</span>
                    )}
                  </div>
                  <input
                    ref={videoRef}
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                    className="hidden"
                    onChange={(e) => onPickVideo(e.target.files)}
                  />
                  <button
                    type="button"
                    disabled={uploadingVideo}
                    onClick={() => videoRef.current?.click()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-forest/30 bg-white px-3 py-5 text-sm font-medium text-forest transition hover:border-forest/50 hover:bg-white/80 disabled:opacity-50"
                  >
                    {uploadingVideo
                      ? 'Uploading video…'
                      : form.video
                        ? 'Replace video'
                        : 'Upload video'}
                  </button>
                  {form.video ? (
                    <div className="overflow-hidden rounded-xl bg-sand-deep ring-1 ring-forest/10">
                      {/\.(mp4|webm|mov)(\?|$)/i.test(form.video) ||
                      form.video.includes('/uploads/') ? (
                        <video
                          src={form.video}
                          controls
                          playsInline
                          className="aspect-video w-full bg-ink object-contain"
                        />
                      ) : (
                        <div className="flex aspect-video items-center justify-center bg-ink/5 px-3 text-center text-xs text-muted">
                          Linked: {form.video}
                        </div>
                      )}
                    </div>
                  ) : null}
                  <p className="text-xs text-muted">
                    MP4 / WebM / MOV up to 50MB, or paste a YouTube / Vimeo / direct video URL.
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={videoUrlDraft}
                      onChange={(e) => setVideoUrlDraft(e.target.value)}
                      placeholder="YouTube, Vimeo, or https://…/video.mp4"
                      className="min-w-0 flex-1 rounded-xl border border-forest/15 bg-white px-3 py-2.5 text-sm outline-hidden ring-forest/25 focus:ring-2"
                    />
                    <button
                      type="button"
                      onClick={addVideoUrl}
                      className="shrink-0 rounded-xl border border-forest/20 bg-white px-3 py-2 text-sm font-medium text-forest"
                    >
                      Add
                    </button>
                  </div>
                </div>

                <AdminProductCustomOrderSettings
                  form={form}
                  setForm={setForm as React.Dispatch<React.SetStateAction<Record<string, unknown>>>}
                  storeSlug={String(storeSlug || '')}
                  storeCustomOrdersEnabled={storeCustomOrdersEnabled}
                  productName={form.name}
                  categorySlug={cats?.categories.find((c) => c.id === form.categoryId)?.slug ?? ''}
                  editingProduct={editing}
                />

                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.featured}
                    onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                  />
                  Featured (show first on the home page)
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  />
                  On sale (customers can see it)
                </label>
              </div>
              {editing ? (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    void startAddVariant(editing);
                  }}
                  className="mt-3 w-full rounded-full border border-forest/25 py-2.5 text-sm font-medium text-forest"
                >
                  Add another pack size for this product
                </button>
              ) : null}
              {editing ? (
                <button
                  type="button"
                  disabled={remove.isPending}
                  onClick={() => {
                    const p = editing;
                    if (!confirmDeleteOne(p)) return;
                    setOpen(false);
                  }}
                  className="mt-3 w-full rounded-full py-2.5 text-sm font-semibold text-[var(--nc-red)] ring-1 ring-red-200 disabled:opacity-60"
                >
                  Delete this product
                </button>
              ) : null}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  disabled?: boolean;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-muted">{label}</span>
      <input
        type={type}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-forest/15 bg-white px-3 py-2.5 outline-hidden ring-forest/25 focus:ring-2 disabled:opacity-50"
      />
    </label>
  );
}
