'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Upload, X } from 'lucide-react';
import { adminApi } from '@/lib/api/admin';
import { ApiError } from '@/lib/api/client';
import { SafeImage } from '@/components/ui/safe-image';
import type { StoreBanner } from '@/lib/api/types';
import { cn } from '@/lib/utils';
import {
  AdminEditorSheet,
  AdminListHeader,
  FieldLabel,
  inputCls,
} from '@/components/admin/admin-editor-sheet';

const PLACEMENTS: Record<string, { label: string; hint: string }> = {
  HOME_HERO: { label: 'Home page · top', hint: 'The big picture shoppers see first' },
  HOME_PROMO: { label: 'Home page · offer strip', hint: 'A smaller offer banner further down' },
  CATEGORY: { label: 'Category pages', hint: 'Shown on top of category pages' },
};

const emptyForm = {
  title: '',
  subtitle: '',
  image: '',
  linkUrl: '/products',
  placement: 'HOME_HERO',
  active: true,
};

export default function AdminBannersPage() {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState<StoreBanner | null>(null);
  const [uploading, setUploading] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [open, setOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-banners'],
    queryFn: adminApi.banners,
  });

  const save = useMutation({
    mutationFn: async () => {
      if (!form.image.trim()) {
        throw new ApiError(400, 'Upload or paste a banner image');
      }
      const body = {
        title: form.title,
        subtitle: form.subtitle || undefined,
        image: form.image,
        linkUrl: form.linkUrl || undefined,
        placement: form.placement,
        active: form.active,
      };
      if (editing) return adminApi.updateBanner(editing.id, body);
      return adminApi.createBanner(body);
    },
    onSuccess: () => {
      toast.success(editing ? 'Banner updated' : 'Banner created');
      qc.invalidateQueries({ queryKey: ['admin-banners'] });
      qc.invalidateQueries({ queryKey: ['banners'] });
      close();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => adminApi.deleteBanner(id),
    onSuccess: () => {
      toast.success('Banner deleted');
      qc.invalidateQueries({ queryKey: ['admin-banners'] });
      qc.invalidateQueries({ queryKey: ['banners'] });
      close();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not delete banner'),
  });

  function close() {
    setOpen(false);
    setEditing(null);
    setForm(emptyForm);
    setUrlDraft('');
  }

  function startEdit(b: StoreBanner) {
    setEditing(b);
    setForm({
      title: b.title,
      subtitle: b.subtitle ?? '',
      image: b.image,
      linkUrl: b.linkUrl ?? '/products',
      placement: b.placement,
      active: b.active,
    });
    setUrlDraft('');
    setOpen(true);
  }

  async function onPickFile(files: FileList | null) {
    if (!files?.length) return;
    const file = Array.from(files).find((f) => f.type.startsWith('image/'));
    if (!file) {
      toast.error('Select an image (JPEG, PNG, WebP, GIF)');
      return;
    }
    setUploading(true);
    try {
      const res = await adminApi.uploadImages([file]);
      const url = res.urls[0];
      if (!url) throw new Error('No URL returned');
      setForm((f) => ({ ...f, image: url }));
      toast.success('Image uploaded');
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
    setForm((f) => ({ ...f, image: url }));
    setUrlDraft('');
  }

  const banners = data?.banners ?? [];

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <AdminListHeader
        title="Banners"
        subtitle="Pictures on your shop's home page"
        addLabel="Add banner"
        onAdd={() => {
          setEditing(null);
          setForm(emptyForm);
          setUrlDraft('');
          setOpen(true);
        }}
      />

      <ul className="mb-24 grid gap-3 min-[981px]:mb-0 min-[981px]:grid-cols-2">
        {isLoading ? (
          <li className="py-8 text-center text-sm text-muted">Loading banners…</li>
        ) : null}
        {!isLoading && banners.length === 0 ? (
          <li className="adm-group px-4 py-10 text-center text-sm text-muted">
            No banners yet. Add one for the top of your home page.
          </li>
        ) : null}
        {banners.map((b) => (
          <li key={b.id}>
            <button
              type="button"
              onClick={() => startEdit(b)}
              className="adm-group block w-full overflow-hidden text-left"
            >
              <span className="relative block aspect-[16/7] w-full bg-sand-deep">
                {b.image ? <SafeImage src={b.image} alt="" fill /> : null}
                {!b.active ? (
                  <span className="absolute left-2 top-2 rounded-full bg-ink/75 px-2 py-0.5 text-[0.7rem] font-semibold text-sand">
                    Hidden
                  </span>
                ) : null}
              </span>
              <span className="block px-4 py-3">
                <span className="block truncate font-semibold">{b.title || 'Untitled banner'}</span>
                <span className="block text-[0.76rem] text-[var(--nc-ink-soft)]">
                  {PLACEMENTS[b.placement]?.label ?? b.placement}
                  {b.linkUrl ? ` · opens ${b.linkUrl}` : ''}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <AdminEditorSheet
        open={open}
        title={editing ? 'Edit banner' : 'New banner'}
        onClose={close}
        onSubmit={() => save.mutate()}
        saving={save.isPending}
        saveDisabled={uploading}
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={(e) => onPickFile(e.target.files)}
        />
        {form.image ? (
          <div className="space-y-2">
            <div className="relative aspect-[16/7] w-full overflow-hidden rounded-xl bg-sand-deep ring-1 ring-forest/10">
              <SafeImage src={form.image} alt="Banner preview" fill />
              <button
                type="button"
                onClick={() => setForm({ ...form, image: '' })}
                className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-ink/70 text-sand"
                aria-label="Remove image"
              >
                <X size={16} />
              </button>
            </div>
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="text-sm font-semibold text-[var(--nc-ochre-deep)]"
            >
              {uploading ? 'Uploading…' : 'Change picture'}
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="flex aspect-[16/7] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-forest/30 bg-[var(--nc-panel)] text-sm font-medium disabled:opacity-50"
          >
            <Upload size={22} />
            {uploading ? 'Uploading…' : 'Choose a picture'}
            <span className="text-xs font-normal text-muted">
              Wide photo works best (about 1600 × 700)
            </span>
          </button>
        )}

        <FieldLabel label="Title" hint="Big text on the picture">
          <input
            required
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className={inputCls}
          />
        </FieldLabel>
        <FieldLabel label="Subtitle">
          <textarea
            value={form.subtitle}
            onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
            rows={2}
            className={inputCls}
          />
        </FieldLabel>

        <div>
          <span className="mb-1 block text-sm font-medium">Where it shows</span>
          <div className="adm-group" role="radiogroup">
            {Object.entries(PLACEMENTS).map(([id, p]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={form.placement === id}
                onClick={() => setForm({ ...form, placement: id })}
                className="adm-row w-full text-left"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{p.label}</span>
                  <span className="block text-xs text-muted">{p.hint}</span>
                </span>
                <span
                  className={cn(
                    'h-5 w-5 shrink-0 rounded-full border-2',
                    form.placement === id
                      ? 'border-[var(--nc-ink)] bg-[var(--nc-ink)] shadow-[inset_0_0_0_3px_var(--nc-panel)]'
                      : 'border-[var(--nc-line)]',
                  )}
                />
              </button>
            ))}
          </div>
        </div>

        <FieldLabel
          label="Opens when tapped"
          hint="A page on your shop, e.g. /products or /category/bouquets"
        >
          <input
            value={form.linkUrl}
            onChange={(e) => setForm({ ...form, linkUrl: e.target.value })}
            className={inputCls}
          />
        </FieldLabel>

        <details className="text-sm">
          <summary className="cursor-pointer text-muted">Paste a picture link instead</summary>
          <div className="mt-2 flex gap-2">
            <input
              type="url"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="https://…"
              className={cn(inputCls, 'min-w-0 flex-1')}
            />
            <button
              type="button"
              onClick={addUrl}
              className="shrink-0 rounded-xl border border-[var(--nc-line)] bg-[var(--nc-panel)] px-3 text-sm font-medium"
            >
              Use
            </button>
          </div>
        </details>

        <label className="flex items-center justify-between gap-3 rounded-xl bg-[var(--nc-panel)] px-3 py-3 text-sm">
          <span>
            <span className="block font-medium">Show on shop</span>
            <span className="text-xs text-muted">Turn off to hide it without deleting</span>
          </span>
          <input
            type="checkbox"
            className="h-5 w-5"
            checked={form.active}
            onChange={(e) => setForm({ ...form, active: e.target.checked })}
          />
        </label>

        {editing ? (
          <button
            type="button"
            disabled={remove.isPending}
            onClick={() =>
              confirm('Delete this banner? This cannot be undone.') && remove.mutate(editing.id)
            }
            className="w-full rounded-full border border-danger/30 py-2.5 text-sm font-semibold text-danger"
          >
            {remove.isPending ? 'Deleting…' : 'Delete banner'}
          </button>
        ) : null}
      </AdminEditorSheet>
    </div>
  );
}
