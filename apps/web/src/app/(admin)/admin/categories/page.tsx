'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ChevronRight, Sparkles, Upload, X } from 'lucide-react';
import { adminApi } from '@/lib/api/admin';
import { ApiError } from '@/lib/api/client';
import { SafeImage } from '@/components/ui/safe-image';
import type { StoreCategory } from '@/lib/api/types';
import { cn } from '@/lib/utils';
import {
  AdminEditorSheet,
  AdminListHeader,
  FieldLabel,
  inputCls,
} from '@/components/admin/admin-editor-sheet';

type CatForm = {
  name: string;
  parentId: string;
  description: string;
  metaTitle: string;
  metaDescription: string;
  seoKeywords: string;
  image: string;
};

const empty: CatForm = {
  name: '',
  parentId: '',
  description: '',
  metaTitle: '',
  metaDescription: '',
  seoKeywords: '',
  image: '',
};

export default function AdminCategoriesPage() {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<CatForm>(empty);
  const [urlDraft, setUrlDraft] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [open, setOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-categories'],
    queryFn: adminApi.categories,
  });

  const categories = data?.categories ?? [];
  const parents = useMemo(() => categories.filter((c) => !c.parentId), [categories]);
  const childrenOf = useMemo(() => {
    const map = new Map<string, StoreCategory[]>();
    for (const c of categories) {
      if (!c.parentId) continue;
      const list = map.get(c.parentId) ?? [];
      list.push(c);
      map.set(c.parentId, list);
    }
    return map;
  }, [categories]);

  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: form.name,
        parentId: form.parentId || null,
        description: form.description || undefined,
        metaTitle: form.metaTitle || undefined,
        metaDescription: form.metaDescription || undefined,
        seoKeywords: form.seoKeywords
          ? form.seoKeywords
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
        image: form.image || undefined,
      };
      return editId ? adminApi.updateCategory(editId, body) : adminApi.createCategory(body);
    },
    onSuccess: () => {
      toast.success(editId ? 'Category saved' : 'Category added');
      qc.invalidateQueries({ queryKey: ['admin-categories'] });
      resetForm();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => adminApi.deleteCategory(id),
    onSuccess: (res) => {
      toast.success((res as { message?: string })?.message || 'Category deleted');
      qc.invalidateQueries({ queryKey: ['admin-categories'] });
      resetForm();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Delete failed'),
  });

  function resetForm() {
    setForm(empty);
    setUrlDraft('');
    setEditId(null);
    setOpen(false);
  }

  function startEdit(c: StoreCategory) {
    setEditId(c.id);
    setForm({
      name: c.name,
      parentId: c.parentId ?? '',
      description: c.description ?? '',
      metaTitle: c.metaTitle ?? '',
      metaDescription: c.metaDescription ?? '',
      seoKeywords: (c.seoKeywords ?? []).join(', '),
      image: c.image ?? '',
    });
    setOpen(true);
  }

  function onSubmit() {
    if (!form.name.trim()) {
      toast.error('Enter category name');
      return;
    }
    save.mutate();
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

  async function runAiSeo() {
    if (!editId) {
      toast.message('Save the category first, then Generate SEO');
      return;
    }
    setAiBusy(true);
    try {
      const res = await adminApi.generateCategorySeo(editId, true);
      const seo = res.seo;
      setForm((f) => ({
        ...f,
        description: seo.description || f.description,
        metaTitle: seo.metaTitle || f.metaTitle,
        metaDescription: seo.metaDescription || f.metaDescription,
        seoKeywords: (seo.seoKeywords ?? []).join(', '),
      }));
      qc.invalidateQueries({ queryKey: ['admin-categories'] });
      toast.success(`SEO ready (${seo.source})`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'AI SEO failed');
    } finally {
      setAiBusy(false);
    }
  }

  function row(c: StoreCategory, sub = false) {
    const count = c._count?.products ?? 0;
    return (
      <button
        type="button"
        onClick={() => startEdit(c)}
        className={cn('adm-row w-full text-left', sub && 'pl-8')}
      >
        <span
          className={cn(
            'relative shrink-0 overflow-hidden rounded-lg bg-sand-deep',
            sub ? 'h-9 w-9' : 'h-11 w-11',
          )}
        >
          {c.image ? <SafeImage src={c.image} alt="" fill /> : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate', sub ? 'text-[0.9rem]' : 'font-semibold')}>
            {c.name}
          </span>
          <span className="block truncate text-[0.74rem] text-[var(--nc-ink-soft)]">
            {count} product{count === 1 ? '' : 's'}
            {!sub && (childrenOf.get(c.id)?.length ?? 0) > 0
              ? ` · ${childrenOf.get(c.id)!.length} sub`
              : ''}
            {c.metaTitle ? '' : ' · no Google text yet'}
          </span>
        </span>
        <ChevronRight size={16} className="shrink-0 text-[var(--nc-ink-soft)]" />
      </button>
    );
  }

  const orphans = categories.filter((c) => c.parentId && !parents.some((p) => p.id === c.parentId));
  const editing = categories.find((c) => c.id === editId);
  const editingCount = editing?._count?.products ?? 0;
  const lockParent = Boolean(editId && childrenOf.get(editId)?.length);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <AdminListHeader
        title="Categories"
        subtitle={
          categories.length
            ? `${parents.length} main · ${categories.length - parents.length} sub`
            : 'Group your products so shoppers find them'
        }
        addLabel="Add category"
        onAdd={() => {
          setForm(empty);
          setUrlDraft('');
          setEditId(null);
          setOpen(true);
        }}
      />

      <ul className="adm-group mb-24 min-[981px]:mb-0">
        {isLoading ? (
          <li className="px-4 py-8 text-center text-sm text-muted">Loading categories…</li>
        ) : null}
        {!isLoading && categories.length === 0 ? (
          <li className="px-4 py-10 text-center text-sm text-muted">
            No categories yet. Add one like “Bouquets” or “Home décor”.
          </li>
        ) : null}
        {parents.map((p) => (
          <li key={p.id}>
            {row(p)}
            {(childrenOf.get(p.id) ?? []).length > 0 ? (
              <ul className="border-t border-[var(--nc-line)]">
                {(childrenOf.get(p.id) ?? []).map((s) => (
                  <li key={s.id}>{row(s, true)}</li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
        {orphans.map((s) => (
          <li key={s.id}>{row(s, true)}</li>
        ))}
      </ul>

      <AdminEditorSheet
        open={open}
        title={editId ? 'Edit category' : 'New category'}
        onClose={resetForm}
        onSubmit={onSubmit}
        saving={save.isPending}
        saveDisabled={uploading}
      >
        <FieldLabel label="Name">
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className={inputCls}
          />
        </FieldLabel>

        <FieldLabel
          label="Sits under"
          hint={
            lockParent ? 'This category has subcategories, so it stays a main category.' : undefined
          }
        >
          <select
            value={form.parentId}
            onChange={(e) => setForm({ ...form, parentId: e.target.value })}
            className={inputCls}
            disabled={lockParent}
          >
            <option value="">Nothing — it is a main category</option>
            {parents
              .filter((p) => p.id !== editId)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </FieldLabel>

        <div>
          <span className="mb-1 block text-sm font-medium">Picture</span>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => onPickFile(e.target.files)}
          />
          <div className="flex items-center gap-3">
            <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-sand-deep">
              {form.image ? <SafeImage src={form.image} alt="" fill /> : null}
              {form.image ? (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, image: '' })}
                  className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white"
                  aria-label="Remove picture"
                >
                  <X size={12} />
                </button>
              ) : null}
            </span>
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--nc-line)] bg-[var(--nc-panel)] px-4 py-2 text-sm font-medium"
            >
              <Upload size={16} />
              {uploading ? 'Uploading…' : form.image ? 'Change picture' : 'Choose picture'}
            </button>
          </div>
          <details className="mt-2 text-sm">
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
                onClick={() => {
                  if (!urlDraft.trim()) return;
                  setForm({ ...form, image: urlDraft.trim() });
                  setUrlDraft('');
                }}
                className="shrink-0 rounded-xl border border-[var(--nc-line)] bg-[var(--nc-panel)] px-3 text-sm font-medium"
              >
                Use
              </button>
            </div>
          </details>
        </div>

        <FieldLabel label="Description" hint="Shown at the top of the category page">
          <textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            rows={3}
            className={inputCls}
          />
        </FieldLabel>

        <div className="space-y-3 rounded-xl border border-[var(--nc-line)] bg-[var(--nc-panel)] p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">How it looks on Google</p>
            <button
              type="button"
              disabled={aiBusy}
              onClick={runAiSeo}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--nc-ink)] px-3 py-1.5 text-xs font-semibold text-[var(--nc-paper)] disabled:opacity-60"
            >
              <Sparkles size={13} />
              {aiBusy ? 'Writing…' : 'Write with AI'}
            </button>
          </div>
          {!editId ? (
            <p className="text-xs text-muted">Save the category first, then AI can write this.</p>
          ) : null}
          <FieldLabel label="Google title">
            <input
              value={form.metaTitle}
              onChange={(e) => setForm({ ...form, metaTitle: e.target.value })}
              className={inputCls}
            />
          </FieldLabel>
          <FieldLabel label="Google description">
            <textarea
              value={form.metaDescription}
              onChange={(e) => setForm({ ...form, metaDescription: e.target.value })}
              rows={2}
              className={inputCls}
            />
          </FieldLabel>
          <FieldLabel label="Search words" hint="Separate with commas">
            <input
              value={form.seoKeywords}
              onChange={(e) => setForm({ ...form, seoKeywords: e.target.value })}
              className={inputCls}
            />
          </FieldLabel>
        </div>

        {editId ? (
          <button
            type="button"
            disabled={remove.isPending}
            onClick={() => {
              const warn = editingCount
                ? ` It has ${editingCount} product${editingCount === 1 ? '' : 's'}.`
                : '';
              if (confirm(`Delete ${form.name}?${warn}`)) remove.mutate(editId);
            }}
            className="w-full rounded-full border border-danger/30 py-2.5 text-sm font-semibold text-danger"
          >
            {remove.isPending ? 'Deleting…' : 'Delete category'}
          </button>
        ) : null}
      </AdminEditorSheet>
    </div>
  );
}
