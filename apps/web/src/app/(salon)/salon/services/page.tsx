'use client';

import { FormEvent, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';
import { salonApi } from '@/lib/api/salon';
import {
  SERVICE_TEMPLATES,
  findCategoryId,
  getInclusionSuggestions,
} from '@/lib/salon/service-templates';
import { formatInr } from '@/lib/utils';
import {
  SalonCard,
  SalonFieldLabel,
  SalonPageHeader,
  SalonTouchButton,
  SalonTouchInput,
  SalonTouchSelect,
} from '@/components/salon/salon-ui';

type ServiceForm = {
  name: string;
  categoryId: string;
  durationMins: number;
  price: number;
  gstRateId: string;
  sacId: string;
  description: string;
  inclusions: string[];
};

const emptyForm: ServiceForm = {
  name: '',
  categoryId: '',
  durationMins: 45,
  price: 699,
  gstRateId: '',
  sacId: '',
  description: '',
  inclusions: [],
};

function InclusionChips({
  items,
  selected,
  onToggle,
  variant = 'suggest',
}: {
  items: string[];
  selected: string[];
  onToggle: (item: string) => void;
  variant?: 'suggest' | 'selected';
}) {
  const selectedSet = new Set(selected.map((s) => s.toLowerCase()));
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => {
        const on = selectedSet.has(item.toLowerCase());
        if (variant === 'suggest' && on) return null;
        return (
          <button
            key={item}
            type="button"
            onClick={() => onToggle(item)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
              variant === 'selected' || on
                ? 'border-[#1F4D3A] bg-[#1F4D3A] text-[#F7F3EC]'
                : 'border-[#1F4D3A]/20 bg-white text-[#1A2420] hover:border-[#1F4D3A]/40'
            }`}
          >
            {variant === 'selected' ? `${item} ×` : `+ ${item}`}
          </button>
        );
      })}
    </div>
  );
}

export default function SalonServicesPage() {
  const qc = useQueryClient();
  const { data: cats } = useQuery({
    queryKey: ['salon-cats'],
    queryFn: salonApi.categories,
  });
  const { data, isLoading } = useQuery({
    queryKey: ['salon-services'],
    queryFn: salonApi.services,
  });
  const { data: gst } = useQuery({
    queryKey: ['salon-gst'],
    queryFn: salonApi.gstRates,
  });
  const { data: sac } = useQuery({
    queryKey: ['salon-sac'],
    queryFn: salonApi.sacCodes,
  });

  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<ServiceForm>(emptyForm);
  const [customInclusion, setCustomInclusion] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catEditName, setCatEditName] = useState('');

  const categories = (cats?.categories ?? []) as Array<{
    id: string;
    name: string;
    slug?: string;
  }>;
  const services = data?.services ?? [];

  const categoryName = useMemo(
    () => categories.find((c) => String(c.id) === form.categoryId)?.name ?? '',
    [categories, form.categoryId],
  );

  const suggestions = useMemo(
    () => getInclusionSuggestions(categoryName, form.name),
    [categoryName, form.name],
  );

  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: form.name,
        categoryId: form.categoryId,
        durationMins: Number(form.durationMins),
        price: Number(form.price),
        gstRateId: form.gstRateId,
        sacId: form.sacId || undefined,
        description: form.description || undefined,
        inclusions: form.inclusions,
      };
      return editId
        ? salonApi.updateService(editId, body)
        : salonApi.createService(body);
    },
    onSuccess: () => {
      toast.success(editId ? 'Service updated' : 'Service added');
      qc.invalidateQueries({ queryKey: ['salon-services'] });
      setOpen(false);
      setEditId(null);
      setForm(emptyForm);
      setCustomInclusion('');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const removeService = useMutation({
    mutationFn: (id: string) => salonApi.deleteService(id),
    onSuccess: () => {
      toast.success('Service removed');
      qc.invalidateQueries({ queryKey: ['salon-services'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const addCat = useMutation({
    mutationFn: (name: string) => salonApi.createCategory({ name }),
    onSuccess: () => {
      toast.success('Category added');
      qc.invalidateQueries({ queryKey: ['salon-cats'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const updateCat = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      salonApi.updateCategory(id, { name }),
    onSuccess: () => {
      toast.success('Category updated');
      setEditingCatId(null);
      qc.invalidateQueries({ queryKey: ['salon-cats'] });
      qc.invalidateQueries({ queryKey: ['salon-services'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const defaultGstSac = useMemo(() => {
    const gst18 = (gst?.data ?? []).find((g) => g.code === 'GST18');
    const sacBeauty = (sac?.data ?? []).find((s) => s.code === '999723');
    return { gstRateId: gst18?.id ?? '', sacId: sacBeauty?.id ?? '' };
  }, [gst, sac]);

  function toggleInclusion(item: string) {
    setForm((f) => {
      const lower = item.toLowerCase();
      const exists = f.inclusions.some((x) => x.toLowerCase() === lower);
      return {
        ...f,
        inclusions: exists
          ? f.inclusions.filter((x) => x.toLowerCase() !== lower)
          : [...f.inclusions, item],
      };
    });
  }

  function addCustomInclusion() {
    const trimmed = customInclusion.trim();
    if (!trimmed) return;
    toggleInclusion(trimmed);
    setCustomInclusion('');
  }

  function applyAllSuggestions() {
    setForm((f) => {
      const merged = [...f.inclusions];
      const seen = new Set(merged.map((x) => x.toLowerCase()));
      for (const s of suggestions) {
        if (!seen.has(s.toLowerCase())) {
          seen.add(s.toLowerCase());
          merged.push(s);
        }
      }
      return { ...f, inclusions: merged };
    });
    toast.success('Suggestions added');
  }

  function applyTemplate(templateId: string) {
    const tpl = SERVICE_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    setForm({
      name: tpl.name,
      categoryId: findCategoryId(categories, tpl.categoryMatch),
      durationMins: tpl.durationMins,
      price: tpl.price,
      description: tpl.description,
      inclusions: [...tpl.inclusions],
      ...defaultGstSac,
    });
    toast.success(`Template: ${tpl.label}`);
  }

  function openAdd() {
    setEditId(null);
    setForm({
      ...emptyForm,
      categoryId: String(categories[0]?.id ?? ''),
      ...defaultGstSac,
    });
    setCustomInclusion('');
    setOpen(true);
  }

  function openEdit(s: Record<string, unknown>) {
    const inc = (s.inclusions as string[] | undefined) ?? [];
    setEditId(String(s.id));
    setForm({
      name: String(s.name),
      categoryId: String((s.category as { id?: string })?.id ?? ''),
      durationMins: Number(s.durationMins),
      price: Number(s.price),
      gstRateId: String((s.gstRate as { id?: string })?.id ?? ''),
      sacId: String((s.sac as { id?: string })?.id ?? ''),
      description: String(s.description ?? ''),
      inclusions: inc,
    });
    setCustomInclusion('');
    setOpen(true);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.categoryId || !form.gstRateId) {
      toast.error('Select category and GST');
      return;
    }
    save.mutate();
  }

  return (
    <div className="space-y-6">
      <SalonPageHeader
        eyebrow="Menu"
        title="Service menu"
        subtitle="Add services with smart suggestions for what's included"
        action={
          <div className="flex gap-2">
            <SalonTouchButton
              type="button"
              variant="secondary"
              className="!w-auto"
              onClick={() => {
                const name = prompt('New category name');
                if (name?.trim()) addCat.mutate(name.trim());
              }}
            >
              + Category
            </SalonTouchButton>
            <SalonTouchButton type="button" className="!w-auto" onClick={openAdd}>
              Add service
            </SalonTouchButton>
          </div>
        }
      />

      <SalonCard>
        <h2 className="font-semibold text-[#1F4D3A]">Categories</h2>
        <ul className="mt-3 divide-y divide-[#1F4D3A]/8">
          {categories.map((c) => {
            const id = String(c.id);
            const isEditing = editingCatId === id;
            return (
              <li key={id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                {isEditing ? (
                  <>
                    <input
                      className="flex-1 rounded-xl border border-[#1F4D3A]/15 px-3 py-2 text-sm"
                      value={catEditName}
                      onChange={(e) => setCatEditName(e.target.value)}
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className="rounded-lg bg-[#1F4D3A] px-3 py-1.5 text-xs text-white"
                        onClick={() => updateCat.mutate({ id, name: catEditName.trim() })}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        className="rounded-lg px-3 py-1.5 text-xs text-[#5C6B63]"
                        onClick={() => setEditingCatId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <span className="font-medium">{String(c.name)}</span>
                    <button
                      type="button"
                      className="text-xs text-[#1F4D3A] underline"
                      onClick={() => {
                        setEditingCatId(id);
                        setCatEditName(String(c.name));
                      }}
                    >
                      Edit
                    </button>
                  </>
                )}
              </li>
            );
          })}
          {!categories.length && (
            <li className="py-2 text-sm text-[#5C6B63]">Add a category first</li>
          )}
        </ul>
      </SalonCard>

      {open && (
        <SalonCard>
          <h2 className="mb-4 font-semibold text-[#1F4D3A]">
            {editId ? 'Edit service' : 'New service'}
          </h2>

          {!editId && (
            <div className="mb-5 rounded-xl bg-[#F7F3EC] p-4">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#8B6B4A]">
                <Sparkles size={14} />
                Quick start — pick a template
              </p>
              <div className="flex flex-wrap gap-2">
                {SERVICE_TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => applyTemplate(t.id)}
                    className="rounded-full border border-[#1F4D3A]/15 bg-white px-3 py-1.5 text-xs font-medium text-[#1A2420] hover:border-[#1F4D3A]/35"
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-caption text-[#5C6B63]">
                Auto-fills name, price, duration, description & what&apos;s included
              </p>
            </div>
          )}

          <form className="grid gap-3 md:grid-cols-2" onSubmit={onSubmit}>
            <SalonTouchInput
              placeholder="Service name — e.g. Glow Facial"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
            <SalonTouchSelect
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              required
            >
              <option value="">Category</option>
              {categories.map((c) => (
                <option key={String(c.id)} value={String(c.id)}>
                  {String(c.name)}
                </option>
              ))}
            </SalonTouchSelect>
            <label className="text-xs text-[#5C6B63]">
              Duration (min)
              <SalonTouchInput
                type="number"
                value={form.durationMins}
                onChange={(e) => setForm({ ...form, durationMins: Number(e.target.value) })}
              />
            </label>
            <label className="text-xs text-[#5C6B63]">
              Price ₹
              <SalonTouchInput
                type="number"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
              />
            </label>
            <SalonTouchSelect
              value={form.gstRateId}
              onChange={(e) => setForm({ ...form, gstRateId: e.target.value })}
              required
            >
              <option value="">GST rate</option>
              {(gst?.data ?? []).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.code} · {String(g.percentage)}%
                </option>
              ))}
            </SalonTouchSelect>
            <SalonTouchSelect
              value={form.sacId}
              onChange={(e) => setForm({ ...form, sacId: e.target.value })}
            >
              <option value="">SAC (optional)</option>
              {(sac?.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code}
                </option>
              ))}
            </SalonTouchSelect>
            <textarea
              placeholder="Short description for menu & bill"
              className="md:col-span-2 rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5 text-sm"
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />

            <div className="md:col-span-2 rounded-xl border border-[#1F4D3A]/12 bg-[#FAFAF7] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SalonFieldLabel>What&apos;s included</SalonFieldLabel>
                {suggestions.length > 0 && (
                  <button
                    type="button"
                    className="text-xs font-medium text-[#1F4D3A] underline"
                    onClick={applyAllSuggestions}
                  >
                    Add all suggestions ({suggestions.length})
                  </button>
                )}
              </div>

              {form.inclusions.length > 0 ? (
                <div className="mt-3">
                  <p className="mb-2 text-caption text-[#5C6B63]">Selected — tap to remove</p>
                  <InclusionChips
                    items={form.inclusions}
                    selected={form.inclusions}
                    onToggle={toggleInclusion}
                    variant="selected"
                  />
                </div>
              ) : (
                <p className="mt-2 text-xs text-[#5C6B63]">
                  Tap suggestions below or type your own
                </p>
              )}

              {suggestions.length > 0 && (
                <div className="mt-4">
                  <p className="mb-2 text-caption font-medium text-[#8B6B4A]">
                    Suggestions for {categoryName || 'this category'}
                    {form.name ? ` · ${form.name}` : ''}
                  </p>
                  <InclusionChips
                    items={suggestions}
                    selected={form.inclusions}
                    onToggle={toggleInclusion}
                    variant="suggest"
                  />
                </div>
              )}

              <div className="mt-4 flex gap-2">
                <SalonTouchInput
                  className="flex-1"
                  placeholder="Custom item — e.g. Complimentary tea"
                  value={customInclusion}
                  onChange={(e) => setCustomInclusion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomInclusion();
                    }
                  }}
                />
                <SalonTouchButton
                  type="button"
                  variant="secondary"
                  className="!w-auto !min-w-[80px]"
                  onClick={addCustomInclusion}
                >
                  Add
                </SalonTouchButton>
              </div>
            </div>

            <div className="md:col-span-2 flex gap-2">
              <SalonTouchButton type="submit" disabled={save.isPending}>
                {save.isPending ? 'Saving…' : editId ? 'Update service' : 'Save service'}
              </SalonTouchButton>
              <SalonTouchButton
                type="button"
                variant="ghost"
                onClick={() => {
                  setOpen(false);
                  setEditId(null);
                  setForm(emptyForm);
                  setCustomInclusion('');
                }}
              >
                Cancel
              </SalonTouchButton>
            </div>
          </form>
        </SalonCard>
      )}

      <div className="overflow-hidden rounded-[1.5rem] border border-[#1F4D3A]/10 bg-white/80">
        {isLoading && <p className="p-6 text-sm text-[#5C6B63]">Loading…</p>}
        {services.map((s) => {
          const inc = (s.inclusions as string[] | undefined) ?? [];
          return (
            <div
              key={String(s.id)}
              className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1F4D3A]/8 px-4 py-3 last:border-0"
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium">{String(s.name)}</p>
                <p className="text-sm text-[#5C6B63]">
                  {(s.category as { name?: string })?.name} · {String(s.durationMins)} min
                  {(s.sac as { code?: string })?.code
                    ? ` · SAC ${(s.sac as { code?: string }).code}`
                    : ''}
                </p>
                {String(s.description ?? '') && (
                  <p className="mt-0.5 text-xs text-[#5C6B63]">{String(s.description)}</p>
                )}
                {inc.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {inc.map((item) => (
                      <span
                        key={item}
                        className="rounded-full bg-[#1F4D3A]/8 px-2 py-0.5 text-caption text-[#1F4D3A]"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-3">
                <p className="font-[family-name:var(--font-display)] text-xl text-[#1F4D3A]">
                  {formatInr(Number(s.price))}
                </p>
                <button
                  type="button"
                  className="text-xs text-[#1F4D3A] underline"
                  onClick={() => openEdit(s as Record<string, unknown>)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="text-xs text-red-700 underline"
                  onClick={() => {
                    if (confirm(`Remove ${String(s.name)}?`)) {
                      removeService.mutate(String(s.id));
                    }
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          );
        })}
        {!isLoading && !services.length && (
          <p className="p-6 text-sm text-[#5C6B63]">No services yet — add your first service</p>
        )}
      </div>
    </div>
  );
}
