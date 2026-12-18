'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { platformApi, type CategoryRow, type IndustryRow } from '@/lib/api/platform';
import { ApiError } from '@/lib/api/client';

type Tab = 'categories' | 'tech' | 'brands' | 'voice' | 'tax';

type TreeNode = CategoryRow & { children?: TreeNode[] };

function flatCats(nodes: TreeNode[], acc: TreeNode[] = []): TreeNode[] {
  for (const n of nodes) {
    acc.push(n);
    if (n.children?.length) flatCats(n.children, acc);
  }
  return acc;
}

function CategoryTree({
  nodes,
  depth = 0,
  onEdit,
  onDelete,
  selectedId,
  onSelect,
}: {
  nodes: TreeNode[];
  depth?: number;
  onEdit: (n: TreeNode) => void;
  onDelete: (id: string) => void;
  selectedId?: string;
  onSelect?: (id: string) => void;
}) {
  if (!nodes.length) {
    return <p className="px-1 py-3 text-sm text-slate-400">No categories for this industry</p>;
  }
  return (
    <ul className={depth === 0 ? 'space-y-1' : 'ml-4 mt-1 space-y-1 border-l border-slate-200 pl-3'}>
      {nodes.map((n) => (
        <li key={n.id}>
          <div
            className={`flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-slate-50 ${
              selectedId === n.id ? 'bg-slate-100 ring-1 ring-slate-300' : ''
            }`}
          >
            <button
              type="button"
              className="min-w-0 flex-1 text-left"
              onClick={() => onSelect?.(n.id)}
            >
              <p className="text-sm font-medium text-slate-900">{n.name}</p>
              <p className="text-caption text-slate-400">{n.code}</p>
            </button>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => onEdit(n)}
                className="text-xs text-slate-600 hover:underline"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => onDelete(n.id)}
                className="text-xs text-red-600 hover:underline"
              >
                Delete
              </button>
            </div>
          </div>
          {n.children?.length ? (
            <CategoryTree
              nodes={n.children}
              depth={depth + 1}
              onEdit={onEdit}
              onDelete={onDelete}
              selectedId={selectedId}
              onSelect={onSelect}
            />
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export default function MastersPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('categories');
  const [industryId, setIndustryId] = useState('');

  const industriesQ = useQuery({
    queryKey: ['sa-industries'],
    queryFn: () => platformApi.industries(),
  });

  const industry: IndustryRow | undefined = useMemo(
    () => (industriesQ.data ?? []).find((i) => i.id === industryId),
    [industriesQ.data, industryId],
  );
  const industryCode = industry?.code ?? '';

  useEffect(() => {
    if (!industryId && industriesQ.data?.[0]?.id) {
      setIndustryId(industriesQ.data[0].id);
    }
  }, [industriesQ.data, industryId]);

  useEffect(() => {
    if (typeof window === 'undefined' || !industriesQ.data?.length) return;
    const code = new URLSearchParams(window.location.search).get('industry');
    if (!code) return;
    const match = industriesQ.data.find((i) => i.code === code);
    if (match) setIndustryId(match.id);
  }, [industriesQ.data]);

  const treeQ = useQuery({
    queryKey: ['sa-category-tree', industryCode],
    queryFn: () => platformApi.categoryTree(industryCode),
    enabled: Boolean(industryCode) && (tab === 'categories' || tab === 'tech'),
  });

  const brandsQ = useQuery({
    queryKey: ['sa-brands', industryCode],
    queryFn: () => platformApi.brands(industryCode),
    enabled: Boolean(industryCode) && tab === 'brands',
  });

  const allBrandsQ = useQuery({
    queryKey: ['sa-brands-all'],
    queryFn: () => platformApi.brands(),
    enabled: tab === 'brands' && Boolean(industryId),
  });

  const voiceQ = useQuery({
    queryKey: ['sa-voice-catalog', industryCode],
    queryFn: () => platformApi.globalProducts({ industryCode }),
    enabled: Boolean(industryCode) && tab === 'voice',
  });

  const uomQ = useQuery({
    queryKey: ['sa-uom'],
    queryFn: () => platformApi.uoms(),
    enabled: tab === 'tax',
  });
  const hsnQ = useQuery({
    queryKey: ['sa-hsn'],
    queryFn: () => platformApi.hsnCodes(),
    enabled: tab === 'tax',
  });
  const sacQ = useQuery({
    queryKey: ['sa-sac'],
    queryFn: () => platformApi.sacCodes(),
    enabled: tab === 'tax',
  });
  const gstQ = useQuery({
    queryKey: ['sa-gst'],
    queryFn: () => platformApi.gstRates(),
    enabled: tab === 'tax',
  });

  const tree = (treeQ.data as TreeNode[]) ?? [];
  const flatForParent = flatCats(tree);

  const [catForm, setCatForm] = useState({ parentId: '', code: '', name: '' });
  const [editCat, setEditCat] = useState<{ id: string; name: string; description: string } | null>(
    null,
  );
  const [brandForm, setBrandForm] = useState({ code: '', name: '', linkExistingId: '' });
  const [aliasDraft, setAliasDraft] = useState<Record<string, string>>({});
  const [aliasLang, setAliasLang] = useState<Record<string, string>>({});

  const [techCatId, setTechCatId] = useState('');
  const [fieldForm, setFieldForm] = useState({
    code: 'technicalName',
    name: 'Technical Name',
    fieldType: 'TEXT',
    isRequired: true,
    optionsText: '',
  });
  const [editFieldId, setEditFieldId] = useState<string | null>(null);
  const [editOptionsText, setEditOptionsText] = useState('');

  const [gstForm, setGstForm] = useState({ code: '', percentage: '18', description: '' });
  const [hsnForm, setHsnForm] = useState({
    code: '',
    description: '',
    gstRateId: '',
  });
  const [sacForm, setSacForm] = useState({
    code: '',
    description: '',
    gstRateId: '',
  });
  const [uomForm, setUomForm] = useState({
    code: '',
    name: '',
    symbol: '',
    type: 'WEIGHT',
  });

  const fieldsQ = useQuery({
    queryKey: ['sa-cat-fields', techCatId],
    queryFn: () => platformApi.categoryAttributeFields(techCatId),
    enabled: Boolean(techCatId) && tab === 'tech',
  });

  useEffect(() => {
    if (!techCatId && flatForParent[0]?.id) setTechCatId(flatForParent[0].id);
  }, [flatForParent, techCatId]);

  const createCat = useMutation({
    mutationFn: () =>
      platformApi.createCategory({
        industryId,
        parentId: catForm.parentId || undefined,
        code: catForm.code.toUpperCase().replace(/\s+/g, '_'),
        name: catForm.name,
      }),
    onSuccess: () => {
      toast.success('Category added');
      setCatForm({ parentId: '', code: '', name: '' });
      qc.invalidateQueries({ queryKey: ['sa-category-tree', industryCode] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const updateCat = useMutation({
    mutationFn: () =>
      platformApi.updateCategory(editCat!.id, {
        name: editCat!.name,
        description: editCat!.description || undefined,
      }),
    onSuccess: () => {
      toast.success('Category updated');
      setEditCat(null);
      qc.invalidateQueries({ queryKey: ['sa-category-tree', industryCode] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const deleteCat = useMutation({
    mutationFn: (id: string) => platformApi.deleteCategory(id),
    onSuccess: () => {
      toast.success('Category deleted');
      qc.invalidateQueries({ queryKey: ['sa-category-tree', industryCode] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const createField = useMutation({
    mutationFn: () => {
      const options = fieldForm.optionsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      return platformApi.createCategoryAttributeField(techCatId, {
        code: fieldForm.code.trim(),
        name: fieldForm.name.trim(),
        fieldType: fieldForm.fieldType,
        isRequired: fieldForm.isRequired,
        ...(fieldForm.fieldType === 'SELECT' && options.length ? { options } : {}),
      });
    },
    onSuccess: () => {
      toast.success('Billing field added');
      setFieldForm({
        code: 'technicalName',
        name: 'Technical Name',
        fieldType: 'TEXT',
        isRequired: true,
        optionsText: '',
      });
      qc.invalidateQueries({ queryKey: ['sa-cat-fields', techCatId] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const saveFieldOptions = useMutation({
    mutationFn: () => {
      const options = editOptionsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      return platformApi.updateCategoryAttributeField(editFieldId!, {
        fieldType: 'SELECT',
        options,
      });
    },
    onSuccess: () => {
      toast.success('Technical names dictionary saved');
      setEditFieldId(null);
      qc.invalidateQueries({ queryKey: ['sa-cat-fields', techCatId] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const deleteField = useMutation({
    mutationFn: (id: string) => platformApi.deleteCategoryAttributeField(id),
    onSuccess: () => {
      toast.success('Field removed');
      qc.invalidateQueries({ queryKey: ['sa-cat-fields', techCatId] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const createBrand = useMutation({
    mutationFn: () =>
      platformApi.createBrand({
        code: brandForm.code.toUpperCase().replace(/\s+/g, '_'),
        name: brandForm.name,
        industryId,
      }),
    onSuccess: () => {
      toast.success('Brand created');
      setBrandForm({ code: '', name: '', linkExistingId: '' });
      qc.invalidateQueries({ queryKey: ['sa-brands'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const linkBrand = useMutation({
    mutationFn: () => platformApi.linkBrandIndustry(brandForm.linkExistingId, industryId),
    onSuccess: () => {
      toast.success('Brand linked');
      setBrandForm((f) => ({ ...f, linkExistingId: '' }));
      qc.invalidateQueries({ queryKey: ['sa-brands'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const unlinkBrand = useMutation({
    mutationFn: (brandId: string) => platformApi.unlinkBrandIndustry(brandId, industryId),
    onSuccess: () => {
      toast.success('Brand unlinked');
      qc.invalidateQueries({ queryKey: ['sa-brands'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const addAlias = useMutation({
    mutationFn: ({
      productId,
      alias,
      language,
    }: {
      productId: string;
      alias: string;
      language?: string;
    }) => platformApi.addProductAlias(productId, alias, language),
    onSuccess: (_, vars) => {
      toast.success('Voice alias added');
      setAliasDraft((d) => ({ ...d, [vars.productId]: '' }));
      qc.invalidateQueries({ queryKey: ['sa-voice-catalog', industryCode] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const createGst = useMutation({
    mutationFn: () =>
      platformApi.createGst({
        code: gstForm.code.toUpperCase().replace(/\s+/g, ''),
        percentage: Number(gstForm.percentage),
        description: gstForm.description || undefined,
      }),
    onSuccess: () => {
      toast.success('GST rate added');
      setGstForm({ code: '', percentage: '18', description: '' });
      qc.invalidateQueries({ queryKey: ['sa-gst'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const deleteGst = useMutation({
    mutationFn: (id: string) => platformApi.deleteGst(id),
    onSuccess: () => {
      toast.success('GST rate deleted');
      qc.invalidateQueries({ queryKey: ['sa-gst'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const createHsn = useMutation({
    mutationFn: () =>
      platformApi.createHsn({
        code: hsnForm.code.trim(),
        description: hsnForm.description.trim(),
        gstRateId: hsnForm.gstRateId,
      }),
    onSuccess: () => {
      toast.success('HSN added');
      setHsnForm({ code: '', description: '', gstRateId: '' });
      qc.invalidateQueries({ queryKey: ['sa-hsn'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const deleteHsn = useMutation({
    mutationFn: (id: string) => platformApi.deleteHsn(id),
    onSuccess: () => {
      toast.success('HSN deleted');
      qc.invalidateQueries({ queryKey: ['sa-hsn'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const createSac = useMutation({
    mutationFn: () =>
      platformApi.createSac({
        code: sacForm.code.trim(),
        description: sacForm.description.trim(),
        gstRateId: sacForm.gstRateId,
      }),
    onSuccess: () => {
      toast.success('SAC added');
      setSacForm({ code: '', description: '', gstRateId: '' });
      qc.invalidateQueries({ queryKey: ['sa-sac'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const deleteSac = useMutation({
    mutationFn: (id: string) => platformApi.deleteSac(id),
    onSuccess: () => {
      toast.success('SAC deleted');
      qc.invalidateQueries({ queryKey: ['sa-sac'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const createUom = useMutation({
    mutationFn: () =>
      platformApi.createUom({
        code: uomForm.code.toUpperCase().trim(),
        name: uomForm.name.trim(),
        symbol: uomForm.symbol.trim() || uomForm.code.toLowerCase(),
        type: uomForm.type,
      }),
    onSuccess: () => {
      toast.success('UOM added');
      setUomForm({ code: '', name: '', symbol: '', type: 'WEIGHT' });
      qc.invalidateQueries({ queryKey: ['sa-uom'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const deleteUom = useMutation({
    mutationFn: (id: string) => platformApi.deleteUom(id),
    onSuccess: () => {
      toast.success('UOM deleted');
      qc.invalidateQueries({ queryKey: ['sa-uom'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const tabs: Array<{ id: Tab; label: string; hint: string }> = [
    { id: 'categories', label: 'Categories', hint: 'Industry tree' },
    { id: 'tech', label: 'Technical names', hint: 'Billing fields' },
    { id: 'brands', label: 'Brands', hint: 'Industry brands' },
    { id: 'voice', label: 'Voice aliases', hint: 'Spoken names' },
    { id: 'tax', label: 'GST · HSN · SAC · UOM', hint: 'India masters' },
  ];

  const linkedBrandIds = new Set((brandsQ.data?.data ?? []).map((b) => b.id));
  const linkableBrands = (allBrandsQ.data?.data ?? []).filter((b) => !linkedBrandIds.has(b.id));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Master data</h1>
        <p className="mt-1 text-sm text-slate-500">
          Industry categories, billing technical names, brands, voice aliases, and India tax masters
          (GST / HSN / SAC / UOM). Spa & Salon uses SAC for service GST.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium text-slate-700">Working industry</span>
          <select
            value={industryId}
            onChange={(e) => setIndustryId(e.target.value)}
            className="w-full max-w-md rounded-xl border border-slate-200 px-3 py-2.5"
          >
            {(industriesQ.data ?? []).map((ind) => (
              <option key={ind.id} value={ind.id}>
                {ind.name} ({ind.code})
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-xl px-4 py-2 text-left text-sm ${
              tab === t.id
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700'
            }`}
          >
            <span className="block font-medium">{t.label}</span>
            <span className={`text-caption ${tab === t.id ? 'text-slate-300' : 'text-slate-400'}`}>
              {t.hint}
            </span>
          </button>
        ))}
      </div>

      {!industryId ? (
        <p className="text-slate-500">Select an industry to continue.</p>
      ) : tab === 'categories' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-4">
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                createCat.mutate();
              }}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
            >
              <h2 className="font-semibold text-slate-900">Add category</h2>
              <select
                value={catForm.parentId}
                onChange={(e) => setCatForm((f) => ({ ...f, parentId: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
              >
                <option value="">Root (no parent)</option>
                {flatForParent.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Code"
                value={catForm.code}
                onChange={(e) => setCatForm((f) => ({ ...f, code: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
              />
              <input
                required
                placeholder="Name"
                value={catForm.name}
                onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
              />
              <button
                type="submit"
                disabled={createCat.isPending}
                className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                Add to {industry?.name}
              </button>
            </form>

            {editCat ? (
              <form
                onSubmit={(e: FormEvent) => {
                  e.preventDefault();
                  updateCat.mutate();
                }}
                className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-5"
              >
                <h2 className="font-semibold text-slate-900">Edit category</h2>
                <input
                  required
                  value={editCat.name}
                  onChange={(e) => setEditCat((c) => (c ? { ...c, name: e.target.value } : c))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
                />
                <input
                  placeholder="Description"
                  value={editCat.description}
                  onChange={(e) =>
                    setEditCat((c) => (c ? { ...c, description: e.target.value } : c))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={updateCat.isPending}
                    className="flex-1 rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditCat(null)}
                    className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : null}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 font-semibold text-slate-900">Category tree</h2>
            {treeQ.isLoading ? (
              <p className="text-sm text-slate-400">Loading…</p>
            ) : (
              <CategoryTree
                nodes={tree}
                onEdit={(n) =>
                  setEditCat({
                    id: n.id,
                    name: n.name,
                    description: n.description ?? '',
                  })
                }
                onDelete={(id) => {
                  if (confirm('Delete this category?')) deleteCat.mutate(id);
                }}
              />
            )}
          </div>
        </div>
      ) : tab === 'tech' ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-950">
            <p className="font-semibold">Technical names for billing</p>
            <p className="mt-1 text-sky-900/80">
              Per category, define fields like <code className="text-xs">technicalName</code>. Tenant
              billing / RN apps use these when creating items. Use SELECT + options for a fixed
              dictionary, or TEXT for free entry.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="mb-3 font-semibold text-slate-900">Pick category</h2>
              <CategoryTree
                nodes={tree}
                selectedId={techCatId}
                onSelect={setTechCatId}
                onEdit={() => undefined}
                onDelete={() => undefined}
              />
            </div>

            <div className="space-y-4">
              <form
                onSubmit={(e: FormEvent) => {
                  e.preventDefault();
                  if (!techCatId) return;
                  createField.mutate();
                }}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
              >
                <h2 className="font-semibold text-slate-900">Add field</h2>
                <input
                  required
                  placeholder="Code (technicalName)"
                  value={fieldForm.code}
                  onChange={(e) => setFieldForm((f) => ({ ...f, code: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
                />
                <input
                  required
                  placeholder="Label"
                  value={fieldForm.name}
                  onChange={(e) => setFieldForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
                />
                <select
                  value={fieldForm.fieldType}
                  onChange={(e) => setFieldForm((f) => ({ ...f, fieldType: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
                >
                  <option value="TEXT">TEXT</option>
                  <option value="SELECT">SELECT (dictionary)</option>
                  <option value="NUMBER">NUMBER</option>
                  <option value="DECIMAL">DECIMAL</option>
                  <option value="BOOLEAN">BOOLEAN</option>
                </select>
                {fieldForm.fieldType === 'SELECT' ? (
                  <textarea
                    placeholder={'One technical name per line\nChlorantraniliprole 18.5% SC'}
                    value={fieldForm.optionsText}
                    onChange={(e) => setFieldForm((f) => ({ ...f, optionsText: e.target.value }))}
                    rows={4}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                  />
                ) : null}
                <label className="flex items-center gap-2 text-sm text-slate-600">
                  <input
                    type="checkbox"
                    checked={fieldForm.isRequired}
                    onChange={(e) =>
                      setFieldForm((f) => ({ ...f, isRequired: e.target.checked }))
                    }
                  />
                  Required on item create
                </label>
                <button
                  type="submit"
                  disabled={!techCatId || createField.isPending}
                  className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Add field
                </button>
              </form>

              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="mb-3 font-semibold text-slate-900">Fields on category</h2>
                {fieldsQ.isLoading ? (
                  <p className="text-sm text-slate-400">Loading…</p>
                ) : !(fieldsQ.data?.fields?.length) ? (
                  <p className="text-sm text-slate-400">
                    No fields yet — add <code className="text-xs">technicalName</code> above.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {fieldsQ.data.fields.map((f) => (
                      <li key={f.id} className="rounded-xl border border-slate-100 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-medium text-slate-900">
                              {f.name}{' '}
                              <span className="text-xs font-normal text-slate-400">
                                ({f.code} · {f.fieldType}
                                {f.isRequired ? ' · required' : ''})
                              </span>
                            </p>
                            {Array.isArray(f.options) && f.options.length ? (
                              <p className="mt-1 text-xs text-slate-500">
                                {f.options.length} dictionary values
                              </p>
                            ) : null}
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              className="text-xs text-slate-600 hover:underline"
                              onClick={() => {
                                setEditFieldId(f.id);
                                setEditOptionsText(
                                  Array.isArray(f.options) ? f.options.join('\n') : '',
                                );
                              }}
                            >
                              Dictionary
                            </button>
                            <button
                              type="button"
                              className="text-xs text-red-600 hover:underline"
                              onClick={() => {
                                if (confirm('Remove this field?')) deleteField.mutate(f.id);
                              }}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                        {editFieldId === f.id ? (
                          <div className="mt-3 space-y-2">
                            <textarea
                              rows={5}
                              value={editOptionsText}
                              onChange={(e) => setEditOptionsText(e.target.value)}
                              placeholder="One technical name per line"
                              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={saveFieldOptions.isPending}
                                onClick={() => saveFieldOptions.mutate()}
                                className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white"
                              >
                                Save dictionary
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditFieldId(null)}
                                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : tab === 'brands' ? (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                createBrand.mutate();
              }}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
            >
              <h2 className="font-semibold text-slate-900">New brand</h2>
              <input
                required
                placeholder="Code"
                value={brandForm.code}
                onChange={(e) => setBrandForm((f) => ({ ...f, code: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
              />
              <input
                required
                placeholder="Name"
                value={brandForm.name}
                onChange={(e) => setBrandForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
              />
              <button
                type="submit"
                disabled={createBrand.isPending}
                className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white"
              >
                Create & link
              </button>
            </form>

            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                if (!brandForm.linkExistingId) return;
                linkBrand.mutate();
              }}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
            >
              <h2 className="font-semibold text-slate-900">Link existing brand</h2>
              <select
                required
                value={brandForm.linkExistingId}
                onChange={(e) =>
                  setBrandForm((f) => ({ ...f, linkExistingId: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
              >
                <option value="">Select brand</option>
                {linkableBrands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={linkBrand.isPending || !brandForm.linkExistingId}
                className="w-full rounded-xl bg-slate-800 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                Link to {industry?.name}
              </button>
            </form>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <ul className="divide-y divide-slate-100">
              {(brandsQ.data?.data ?? []).map((b) => (
                <li key={b.id} className="flex items-center justify-between px-5 py-3 text-sm">
                  <div>
                    <p className="font-medium text-slate-900">{b.name}</p>
                    <p className="text-xs text-slate-400">{b.code}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => unlinkBrand.mutate(b.id)}
                    className="text-xs text-red-600 hover:underline"
                  >
                    Unlink
                  </button>
                </li>
              ))}
              {!brandsQ.data?.data?.length ? (
                <li className="px-5 py-4 text-sm text-slate-400">No brands linked yet.</li>
              ) : null}
            </ul>
          </div>
        </div>
      ) : tab === 'voice' ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            Spoken names for Whisper / Gemini — add Telugu / Hindi / English aliases on global
            products.
          </div>
          {voiceQ.isLoading ? (
            <p className="text-slate-500">Loading…</p>
          ) : !(voiceQ.data?.data?.length) ? (
            <p className="text-slate-500">No global products — approve catalog first.</p>
          ) : (
            <ul className="space-y-3">
              {voiceQ.data.data.map((p) => (
                <li key={p.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="font-medium text-slate-900">{p.name}</p>
                  <p className="text-xs text-slate-400">
                    {p.brand?.name ?? '—'} · {p.code ?? p.id.slice(0, 8)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(p.aliases ?? []).length === 0 ? (
                      <span className="text-xs text-slate-400">No aliases</span>
                    ) : (
                      (p.aliases ?? []).map((a) => (
                        <span
                          key={a.id}
                          className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700"
                        >
                          {a.alias}
                          {a.language ? ` · ${a.language}` : ''}
                        </span>
                      ))
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <input
                      placeholder="New alias"
                      value={aliasDraft[p.id] ?? ''}
                      onChange={(e) =>
                        setAliasDraft((d) => ({ ...d, [p.id]: e.target.value }))
                      }
                      className="min-w-[180px] flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                    <select
                      value={aliasLang[p.id] ?? 'te'}
                      onChange={(e) =>
                        setAliasLang((d) => ({ ...d, [p.id]: e.target.value }))
                      }
                      className="rounded-xl border border-slate-200 px-2 py-2 text-sm"
                    >
                      <option value="te">te</option>
                      <option value="en">en</option>
                      <option value="hi">hi</option>
                    </select>
                    <button
                      type="button"
                      disabled={addAlias.isPending || !(aliasDraft[p.id] ?? '').trim()}
                      onClick={() =>
                        addAlias.mutate({
                          productId: p.id,
                          alias: (aliasDraft[p.id] ?? '').trim(),
                          language: aliasLang[p.id] ?? 'te',
                        })
                      }
                      className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      Add
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
          {/* GST */}
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-semibold text-slate-900">GST rates</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createGst.mutate();
              }}
              className="space-y-2"
            >
              <input
                required
                placeholder="Code (GST18)"
                value={gstForm.code}
                onChange={(e) => setGstForm((f) => ({ ...f, code: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                required
                type="number"
                min={0}
                max={100}
                step={0.01}
                placeholder="%"
                value={gstForm.percentage}
                onChange={(e) => setGstForm((f) => ({ ...f, percentage: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                placeholder="Description"
                value={gstForm.description}
                onChange={(e) => setGstForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={createGst.isPending}
                className="w-full rounded-xl bg-slate-900 py-2 text-sm font-semibold text-white"
              >
                Add GST
              </button>
            </form>
            <ul className="max-h-64 space-y-1 overflow-y-auto text-sm">
              {(gstQ.data?.data ?? []).map((g) => (
                <li
                  key={g.id}
                  className="flex items-center justify-between border-b border-slate-50 py-1.5"
                >
                  <span>
                    {g.code}{' '}
                    <span className="text-xs text-slate-400">
                      {String(g.percentage)}%
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm('Delete GST rate?')) deleteGst.mutate(g.id);
                    }}
                    className="text-xs text-red-600"
                  >
                    Del
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {/* HSN */}
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-semibold text-slate-900">HSN codes</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createHsn.mutate();
              }}
              className="space-y-2"
            >
              <input
                required
                placeholder="HSN code"
                value={hsnForm.code}
                onChange={(e) => setHsnForm((f) => ({ ...f, code: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Description"
                value={hsnForm.description}
                onChange={(e) => setHsnForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <select
                required
                value={hsnForm.gstRateId}
                onChange={(e) => setHsnForm((f) => ({ ...f, gstRateId: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">GST rate</option>
                {(gstQ.data?.data ?? []).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.code} ({String(g.percentage)}%)
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={createHsn.isPending}
                className="w-full rounded-xl bg-slate-900 py-2 text-sm font-semibold text-white"
              >
                Add HSN
              </button>
            </form>
            <ul className="max-h-64 space-y-1 overflow-y-auto text-sm">
              {(hsnQ.data?.data ?? []).map((h) => (
                <li key={h.id} className="border-b border-slate-50 py-1.5">
                  <div className="flex justify-between">
                    <span className="font-medium">{h.code}</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm('Delete HSN?')) deleteHsn.mutate(h.id);
                      }}
                      className="text-xs text-red-600"
                    >
                      Del
                    </button>
                  </div>
                  <span className="block text-xs text-slate-400">
                    {h.description}
                    {h.gstRate
                      ? ` · ${h.gstRate.code} ${String(h.gstRate.percentage)}%`
                      : ''}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* SAC — service GST */}
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-semibold text-slate-900">SAC (services)</h2>
            <p className="text-xs text-slate-500">Spa & Salon beauty / wellness services</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createSac.mutate();
              }}
              className="space-y-2"
            >
              <input
                required
                placeholder="Code (999723)"
                value={sacForm.code}
                onChange={(e) => setSacForm((f) => ({ ...f, code: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Description"
                value={sacForm.description}
                onChange={(e) => setSacForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <select
                required
                value={sacForm.gstRateId}
                onChange={(e) => setSacForm((f) => ({ ...f, gstRateId: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">GST rate</option>
                {(gstQ.data?.data ?? []).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.code} {String(g.percentage)}%
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={createSac.isPending}
                className="w-full rounded-xl bg-slate-900 py-2 text-sm font-semibold text-white"
              >
                Add SAC
              </button>
            </form>
            <ul className="max-h-64 space-y-1 overflow-y-auto text-sm">
              {(sacQ.data?.data ?? []).map((h) => (
                <li key={h.id} className="border-b border-slate-50 py-1.5">
                  <div className="flex justify-between">
                    <span className="font-medium">{h.code}</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm('Delete SAC?')) deleteSac.mutate(h.id);
                      }}
                      className="text-xs text-red-600"
                    >
                      Del
                    </button>
                  </div>
                  <span className="block text-xs text-slate-400">
                    {h.description}
                    {h.gstRate
                      ? ` · ${h.gstRate.code} ${String(h.gstRate.percentage)}%`
                      : ''}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* UOM */}
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-semibold text-slate-900">UOM</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createUom.mutate();
              }}
              className="space-y-2"
            >
              <input
                required
                placeholder="Code (KG)"
                value={uomForm.code}
                onChange={(e) => setUomForm((f) => ({ ...f, code: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Name"
                value={uomForm.name}
                onChange={(e) => setUomForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                placeholder="Symbol"
                value={uomForm.symbol}
                onChange={(e) => setUomForm((f) => ({ ...f, symbol: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <select
                value={uomForm.type}
                onChange={(e) => setUomForm((f) => ({ ...f, type: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="WEIGHT">WEIGHT</option>
                <option value="VOLUME">VOLUME</option>
                <option value="COUNT">COUNT</option>
                <option value="LENGTH">LENGTH</option>
                <option value="AREA">AREA</option>
              </select>
              <button
                type="submit"
                disabled={createUom.isPending}
                className="w-full rounded-xl bg-slate-900 py-2 text-sm font-semibold text-white"
              >
                Add UOM
              </button>
            </form>
            <ul className="max-h-64 space-y-1 overflow-y-auto text-sm">
              {(uomQ.data?.data ?? []).map((u) => (
                <li
                  key={u.id}
                  className="flex items-center justify-between border-b border-slate-50 py-1.5"
                >
                  <span>
                    {u.name} <span className="text-xs text-slate-400">{u.code}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm('Delete UOM?')) deleteUom.mutate(u.id);
                    }}
                    className="text-xs text-red-600"
                  >
                    Del
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
