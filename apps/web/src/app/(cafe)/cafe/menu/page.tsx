'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bike, Pencil, Plus, Sparkles, Trash2, Upload, UtensilsCrossed } from 'lucide-react';
import { toast } from 'sonner';
import { cafeApi } from '@/lib/api/cafe';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import { DEFAULT_PASS_GROUPS } from '@/lib/cafe-pass-groups';

type MenuItem = {
  id: string;
  name: string;
  price: number;
  isVeg: boolean;
  imageUrl?: string;
  kotStation?: string;
  passEligible?: boolean;
  passGroup?: string;
  mealSize?: string;
};

type Category = {
  id: string;
  name: string;
  mealSlot?: string;
  items: MenuItem[];
};

const MEAL_SLOTS = ['BREAKFAST', 'LUNCH', 'SNACK', 'ANY'];
const KOT_STATIONS = ['KITCHEN', 'BEVERAGE', 'GRILL'];
const PASS_GROUPS = [{ value: '', label: 'None' }, ...DEFAULT_PASS_GROUPS.map((g) => ({ value: g.code, label: g.label }))];

export default function CafeMenuPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'menu' | 'tables' | 'delivery'>('menu');
  const [showCatForm, setShowCatForm] = useState(false);
  const [itemFormMode, setItemFormMode] = useState<'create' | 'edit' | null>(null);
  const [editItemId, setEditItemId] = useState<string | null>(null);
  const [catForm, setCatForm] = useState({ name: '', mealSlot: 'BREAKFAST' });
  const defaultItemForm = () => ({
    categoryId: '',
    name: '',
    price: 40,
    isVeg: true,
    kotStation: 'KITCHEN',
    passEligible: true,
    passGroup: '',
    mealSize: '' as '' | 'MINI' | 'FULL',
    autoGenerateImage: true,
    imageUrl: '',
  });
  const [itemForm, setItemForm] = useState(defaultItemForm);
  const [itemPhotoFile, setItemPhotoFile] = useState<File | null>(null);
  const [itemPhotoPreview, setItemPhotoPreview] = useState<string | null>(null);
  const [rowImageUrl, setRowImageUrl] = useState<Record<string, string>>({});
  const [tableForm, setTableForm] = useState({ tableNo: '', seats: 4, zone: '' });
  const [locForm, setLocForm] = useState({ name: '', building: '', floor: '' });

  const menuQ = useQuery({ queryKey: ['cafe-menu'], queryFn: cafeApi.menu });
  const aiQ = useQuery({ queryKey: ['cafe-ai-status'], queryFn: cafeApi.menuAiStatus });
  const tablesQ = useQuery({ queryKey: ['cafe-tables'], queryFn: cafeApi.tables });
  const locQ = useQuery({ queryKey: ['cafe-delivery-locations'], queryFn: cafeApi.deliveryLocations });

  const categories = (menuQ.data?.categories ?? []) as Category[];
  const tables = tablesQ.data?.tables ?? [];
  const locations = (locQ.data?.locations ?? []) as Array<{
    id: string;
    name: string;
    building?: string;
    floor?: string;
  }>;

  const invalidateMenu = () => {
    qc.invalidateQueries({ queryKey: ['cafe-menu'] });
  };

  useEffect(() => {
    if (!itemPhotoFile) {
      setItemPhotoPreview(null);
      return;
    }
    const url = URL.createObjectURL(itemPhotoFile);
    setItemPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [itemPhotoFile]);

  function clearItemPhoto() {
    setItemPhotoFile(null);
    setItemPhotoPreview(null);
  }

  function onPickItemPhoto(file: File | undefined) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Photo must be 5 MB or smaller');
      return;
    }
    setItemPhotoFile(file);
    setItemForm((f) => ({ ...f, autoGenerateImage: false, imageUrl: '' }));
  }

  function openCreateItemForm() {
    setEditItemId(null);
    setItemForm(defaultItemForm());
    clearItemPhoto();
    setItemFormMode('create');
  }

  function openEditItemForm(catId: string, item: MenuItem) {
    setEditItemId(item.id);
    setItemForm({
      categoryId: catId,
      name: item.name,
      price: Number(item.price),
      isVeg: item.isVeg,
      kotStation: item.kotStation ?? 'KITCHEN',
      passEligible: item.passEligible !== false,
      passGroup: item.passGroup ?? '',
      mealSize: (item.mealSize as '' | 'MINI' | 'FULL') ?? '',
      autoGenerateImage: false,
      imageUrl: item.imageUrl ?? '',
    });
    clearItemPhoto();
    setItemFormMode('edit');
  }

  function closeItemForm() {
    setItemFormMode(null);
    setEditItemId(null);
    setItemForm(defaultItemForm());
    clearItemPhoto();
  }

  const createCat = useMutation({
    mutationFn: () => cafeApi.createCategory(catForm),
    onSuccess: () => {
      toast.success('Category added');
      setShowCatForm(false);
      setCatForm({ name: '', mealSlot: 'BREAKFAST' });
      invalidateMenu();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const createItem = useMutation({
    mutationFn: async () => {
      const { imageUrl: _imageUrl, ...createFields } = itemForm;
      const body = {
        ...createFields,
        autoGenerateImage:
          itemPhotoFile || itemForm.imageUrl.trim() ? false : itemForm.autoGenerateImage,
      };
      const res = (await cafeApi.createMenuItem(body)) as {
        item?: { id: string };
        imageGenerated?: boolean;
      };
      const id = res.item?.id;
      if (!id) return res;
      if (itemPhotoFile) {
        await cafeApi.uploadMenuItemImage(id, itemPhotoFile);
        return { ...res, photoUploaded: true };
      }
      const url = itemForm.imageUrl.trim();
      if (url) {
        await cafeApi.updateMenuItem(id, { imageUrl: url });
        return { ...res, photoUrlSaved: true };
      }
      return res;
    },
    onSuccess: (res) => {
      const r = res as { imageGenerated?: boolean; photoUploaded?: boolean; photoUrlSaved?: boolean };
      toast.success(
        r.photoUploaded
          ? `${itemForm.name} added with your photo`
          : r.photoUrlSaved
            ? `${itemForm.name} added with image URL`
            : r.imageGenerated
              ? `${itemForm.name} added with AI photo`
              : `${itemForm.name} added to menu`,
      );
      closeItemForm();
      invalidateMenu();
      qc.invalidateQueries({ queryKey: ['cafe-pass-groups'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const updateItem = useMutation({
    mutationFn: async () => {
      if (!editItemId) throw new Error('No item');
      await cafeApi.updateMenuItem(editItemId, {
        name: itemForm.name.trim(),
        price: itemForm.price,
        isVeg: itemForm.isVeg,
        kotStation: itemForm.kotStation,
        passEligible: itemForm.passEligible,
        passGroup: itemForm.passGroup,
        mealSize: itemForm.mealSize || null,
      });
      if (itemPhotoFile) {
        await cafeApi.uploadMenuItemImage(editItemId, itemPhotoFile);
        return { photoUploaded: true };
      }
      if (itemForm.imageUrl.trim()) {
        await cafeApi.updateMenuItem(editItemId, { imageUrl: itemForm.imageUrl.trim() });
        return { photoUrlSaved: true };
      }
      return {};
    },
    onSuccess: () => {
      toast.success('Item updated');
      closeItemForm();
      invalidateMenu();
      qc.invalidateQueries({ queryKey: ['cafe-pass-groups'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Update failed'),
  });

  const deleteItem = useMutation({
    mutationFn: (id: string) => cafeApi.deleteMenuItem(id),
    onSuccess: () => {
      toast.success('Item removed from menu');
      if (editItemId) closeItemForm();
      invalidateMenu();
      qc.invalidateQueries({ queryKey: ['cafe-pass-groups'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Delete failed'),
  });

  const genImage = useMutation({
    mutationFn: (id: string) => cafeApi.generateMenuItemImage(id),
    onSuccess: (res) => {
      if (res.ok) {
        toast.success('AI photo generated');
        invalidateMenu();
      } else {
        toast.error(res.message ?? 'Image generation failed');
      }
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const uploadImage = useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => cafeApi.uploadMenuItemImage(id, file),
    onSuccess: () => {
      toast.success('Photo uploaded');
      invalidateMenu();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Upload failed'),
  });

  const setImageUrl = useMutation({
    mutationFn: ({ id, imageUrl }: { id: string; imageUrl: string }) =>
      cafeApi.updateMenuItem(id, { imageUrl }),
    onSuccess: () => {
      toast.success('Image URL saved');
      invalidateMenu();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const updatePassTags = useMutation({
    mutationFn: ({
      id,
      passGroup,
      mealSize,
      passEligible,
    }: {
      id: string;
      passGroup?: string;
      mealSize?: string;
      passEligible?: boolean;
    }) =>
      cafeApi.updateMenuItem(id, {
        passGroup: passGroup ?? '',
        mealSize: mealSize || null,
        ...(passEligible != null ? { passEligible } : {}),
      }),
    onSuccess: () => {
      toast.success('Pass tags updated');
      invalidateMenu();
      qc.invalidateQueries({ queryKey: ['cafe-pass-groups'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const createTable = useMutation({
    mutationFn: () => cafeApi.createTable(tableForm),
    onSuccess: () => {
      toast.success('Table added');
      setTableForm({ tableNo: '', seats: 4, zone: '' });
      qc.invalidateQueries({ queryKey: ['cafe-tables'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const createLoc = useMutation({
    mutationFn: () => cafeApi.createDeliveryLocation(locForm),
    onSuccess: () => {
      toast.success('Delivery spot added');
      setLocForm({ name: '', building: '', floor: '' });
      qc.invalidateQueries({ queryKey: ['cafe-delivery-locations'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  function onSubmitItemForm(e: FormEvent) {
    e.preventDefault();
    if (!itemForm.categoryId) {
      toast.error('Select a category');
      return;
    }
    if (itemFormMode === 'edit') {
      updateItem.mutate();
      return;
    }
    createItem.mutate();
  }

  function confirmDeleteItem(id: string, name: string) {
    if (
      window.confirm(
        `Remove "${name}" from the menu? Past orders are kept; this item will no longer appear for new orders.`,
      )
    ) {
      deleteItem.mutate(id);
    }
  }

  function saveRowImageUrl(itemId: string) {
    const url = (rowImageUrl[itemId] ?? '').trim();
    setImageUrl.mutate({ id: itemId, imageUrl: url });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-amber-950">Menu & setup</h1>
          <p className="text-sm text-stone-500">Add items, categories, tables, delivery spots</p>
          {aiQ.data?.enabled ? (
            <p className="mt-1 flex items-center gap-1 text-xs text-green-700">
              <Sparkles size={12} /> Gemini AI photos enabled
            </p>
          ) : (
            <p className="mt-1 text-xs text-stone-400">
              Add <code className="rounded bg-stone-100 px-1">GEMINI_API_KEY</code> in .env for auto food photos
            </p>
          )}
        </div>
        <div className="flex gap-2">
          {(['menu', 'tables', 'delivery'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold capitalize ${
                tab === t ? 'bg-amber-700 text-white' : 'bg-white border border-amber-100 text-stone-600'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {tab === 'menu' && (
        <>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => (itemFormMode === 'create' ? closeItemForm() : openCreateItemForm())}
              className="flex items-center gap-2 rounded-xl bg-amber-700 px-4 py-2 text-sm font-semibold text-white"
            >
              <Plus size={16} /> Add item
            </button>
            <button
              type="button"
              onClick={() => setShowCatForm((v) => !v)}
              className="flex items-center gap-2 rounded-xl border border-amber-200 px-4 py-2 text-sm font-semibold text-amber-800"
            >
              <Plus size={16} /> Add category
            </button>
          </div>

          {showCatForm && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createCat.mutate();
              }}
              className="grid gap-3 rounded-2xl border border-amber-100 bg-white p-4 sm:grid-cols-3"
            >
              <input
                required
                placeholder="Category name (e.g. Breakfast)"
                className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
                value={catForm.name}
                onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))}
              />
              <select
                className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
                value={catForm.mealSlot}
                onChange={(e) => setCatForm((f) => ({ ...f, mealSlot: e.target.value }))}
              >
                {MEAL_SLOTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <button type="submit" className="rounded-xl bg-amber-700 py-2 text-sm font-semibold text-white">
                Save category
              </button>
            </form>
          )}

          {itemFormMode && (
            <form
              id="cafe-item-form"
              onSubmit={onSubmitItemForm}
              className="grid gap-3 rounded-2xl border border-amber-100 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2 lg:col-span-3">
                <h3 className="text-sm font-bold text-amber-950">
                  {itemFormMode === 'edit' ? 'Edit menu item' : 'New menu item'}
                </h3>
                <button
                  type="button"
                  onClick={closeItemForm}
                  className="text-sm font-medium text-stone-500 hover:text-stone-800"
                >
                  Cancel
                </button>
              </div>
              <label className="block sm:col-span-2 lg:col-span-3">
                <span className="text-xs font-medium text-stone-600">Category</span>
                <select
                  required
                  disabled={itemFormMode === 'edit'}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm disabled:bg-stone-50 disabled:text-stone-500"
                  value={itemForm.categoryId}
                  onChange={(e) => setItemForm((f) => ({ ...f, categoryId: e.target.value }))}
                >
                  <option value="">Select category…</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.mealSlot ? `(${c.mealSlot})` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-stone-600">Item name</span>
                <input
                  required
                  placeholder="Idli, Poori, Dosa…"
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                  value={itemForm.name}
                  onChange={(e) => setItemForm((f) => ({ ...f, name: e.target.value }))}
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-stone-600">Price (₹)</span>
                <input
                  required
                  type="number"
                  min={0}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                  value={itemForm.price}
                  onChange={(e) => setItemForm((f) => ({ ...f, price: Number(e.target.value) }))}
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-stone-600">KOT station</span>
                <select
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                  value={itemForm.kotStation}
                  onChange={(e) => setItemForm((f) => ({ ...f, kotStation: e.target.value }))}
                >
                  {KOT_STATIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-stone-600">Pass group</span>
                <select
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                  value={itemForm.passGroup}
                  onChange={(e) => setItemForm((f) => ({ ...f, passGroup: e.target.value }))}
                >
                  {PASS_GROUPS.map((g) => (
                    <option key={g.value || 'none'} value={g.value}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-stone-600">Meal size (pass)</span>
                <select
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                  value={itemForm.mealSize}
                  onChange={(e) =>
                    setItemForm((f) => ({
                      ...f,
                      mealSize: e.target.value as '' | 'MINI' | 'FULL',
                    }))
                  }
                >
                  <option value="">Regular item</option>
                  <option value="MINI">Mini meal</option>
                  <option value="FULL">Full meal</option>
                </select>
              </label>
              <label className="flex items-center gap-2 self-end pb-2 text-sm">
                <input
                  type="checkbox"
                  checked={itemForm.isVeg}
                  onChange={(e) => setItemForm((f) => ({ ...f, isVeg: e.target.checked }))}
                />
                Veg
              </label>
              <label className="flex items-center gap-2 self-end pb-2 text-sm">
                <input
                  type="checkbox"
                  checked={itemForm.passEligible}
                  onChange={(e) => setItemForm((f) => ({ ...f, passEligible: e.target.checked }))}
                />
                Pass eligible
              </label>

              <fieldset className="sm:col-span-2 lg:col-span-3 rounded-xl border border-dashed border-amber-200 bg-amber-50/40 p-4">
                <legend className="px-1 text-xs font-semibold text-stone-700">Food photo</legend>
                <p className="mt-1 text-xs text-stone-500">
                  Upload a file (JPG, PNG, WebP — max 5 MB) or paste an image link (Google Drive,
                  CDN, your shop host).
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  {itemPhotoPreview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={itemPhotoPreview}
                      alt="Selected food"
                      className="h-20 w-20 rounded-xl object-cover ring-2 ring-amber-200"
                    />
                  ) : itemForm.imageUrl.trim() ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={itemForm.imageUrl.trim()}
                      alt="URL preview"
                      className="h-20 w-20 rounded-xl object-cover ring-2 ring-amber-200"
                    />
                  ) : (
                    <div className="flex h-20 w-20 items-center justify-center rounded-xl bg-white text-stone-400 ring-1 ring-stone-200">
                      <Upload size={22} aria-hidden />
                    </div>
                  )}
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-amber-300 bg-white px-4 py-2.5 text-sm font-semibold text-amber-900 hover:bg-amber-50">
                    <Upload size={16} aria-hidden />
                    {itemPhotoFile ? 'Change photo' : 'Upload photo'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => {
                        onPickItemPhoto(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {itemPhotoFile ? (
                    <button
                      type="button"
                      onClick={clearItemPhoto}
                      className="text-sm font-medium text-stone-500 underline-offset-2 hover:underline"
                    >
                      Remove file
                    </button>
                  ) : null}
                </div>
                <label className="mt-3 block">
                  <span className="text-xs font-medium text-stone-600">Or paste image URL</span>
                  <input
                    type="url"
                    inputMode="url"
                    placeholder="https://…"
                    disabled={Boolean(itemPhotoFile)}
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm disabled:bg-stone-100"
                    value={itemForm.imageUrl}
                    onChange={(e) =>
                      setItemForm((f) => ({
                        ...f,
                        imageUrl: e.target.value,
                        autoGenerateImage: false,
                      }))
                    }
                  />
                </label>
              </fieldset>

              {aiQ.data?.enabled && itemFormMode === 'create' && !itemPhotoFile && !itemForm.imageUrl.trim() && (
                <label className="flex items-center gap-2 self-end pb-2 text-sm sm:col-span-2 lg:col-span-3">
                  <input
                    type="checkbox"
                    checked={itemForm.autoGenerateImage}
                    onChange={(e) =>
                      setItemForm((f) => ({ ...f, autoGenerateImage: e.target.checked }))
                    }
                  />
                  <Sparkles size={14} className="text-amber-600" />
                  Auto-generate food photo (Gemini)
                </label>
              )}
              <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-3">
                <button
                  type="submit"
                  disabled={createItem.isPending || updateItem.isPending}
                  className="flex-1 rounded-xl bg-amber-700 py-2.5 text-sm font-semibold text-white min-w-[10rem]"
                >
                  {itemFormMode === 'edit'
                    ? updateItem.isPending
                      ? 'Saving…'
                      : 'Save changes'
                    : createItem.isPending
                      ? 'Adding…'
                      : 'Add to menu'}
                </button>
                {itemFormMode === 'edit' && editItemId ? (
                  <button
                    type="button"
                    onClick={() => confirmDeleteItem(editItemId, itemForm.name)}
                    disabled={deleteItem.isPending}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-800 hover:bg-red-100"
                  >
                    <Trash2 size={16} aria-hidden />
                    Delete item
                  </button>
                ) : null}
              </div>
            </form>
          )}

          <div className="space-y-4">
            {categories.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-amber-200 p-8 text-center text-stone-400">
                No categories yet — add a category first, then items
              </p>
            ) : (
              categories.map((cat) => (
                <div key={cat.id} className="rounded-2xl border border-amber-100 bg-white shadow-sm">
                  <div className="flex items-center justify-between border-b border-amber-50 px-4 py-3">
                    <div>
                      <h2 className="font-bold text-amber-950">{cat.name}</h2>
                      {cat.mealSlot && (
                        <p className="text-2xs uppercase text-stone-400">{cat.mealSlot}</p>
                      )}
                    </div>
                    <span className="text-xs text-stone-400">{(cat.items ?? []).length} items</span>
                  </div>
                  {(cat.items ?? []).length === 0 ? (
                    <p className="px-4 py-6 text-sm text-stone-400">No items in this category</p>
                  ) : (
                    <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-sm">
                      <thead className="bg-amber-50/50 text-left text-xs uppercase text-stone-500">
                        <tr>
                          <th className="px-4 py-2">Item</th>
                          <th className="min-w-[220px] px-4 py-2">Photo</th>
                          <th className="px-4 py-2">Price</th>
                          <th className="px-4 py-2">Station</th>
                          <th className="px-4 py-2">Pass group</th>
                          <th className="px-4 py-2">Meal size</th>
                          <th className="px-4 py-2">Pass</th>
                          <th className="px-4 py-2 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(cat.items ?? []).map((item) => (
                          <tr key={item.id} className="border-t border-stone-50">
                            <td className="px-4 py-2.5 font-medium">{item.name}</td>
                            <td className="px-4 py-2.5 align-top">
                              <div className="flex max-w-[260px] flex-col gap-2">
                                <div className="flex items-center gap-2">
                                  {item.imageUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={item.imageUrl}
                                      alt={item.name}
                                      className="h-12 w-12 shrink-0 rounded-lg object-cover ring-1 ring-stone-200"
                                    />
                                  ) : (
                                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-stone-50 text-stone-400 ring-1 ring-stone-200">
                                      <Upload size={16} aria-hidden />
                                    </div>
                                  )}
                                  <div className="flex flex-wrap gap-1">
                                    <label className="flex cursor-pointer items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-2xs font-semibold text-amber-900 hover:bg-amber-100">
                                      <Upload size={12} aria-hidden />
                                      Upload
                                      <input
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp,image/gif"
                                        className="hidden"
                                        onChange={(e) => {
                                          const file = e.target.files?.[0];
                                          if (!file) return;
                                          if (file.size > 5 * 1024 * 1024) {
                                            toast.error('Photo must be 5 MB or smaller');
                                            return;
                                          }
                                          uploadImage.mutate({ id: item.id, file });
                                          e.target.value = '';
                                        }}
                                      />
                                    </label>
                                    {aiQ.data?.enabled ? (
                                      <button
                                        type="button"
                                        onClick={() => genImage.mutate(item.id)}
                                        disabled={genImage.isPending}
                                        className="flex items-center gap-1 rounded-lg border border-amber-200 px-2 py-1 text-2xs font-medium text-amber-800 hover:bg-amber-50"
                                      >
                                        <Sparkles size={12} aria-hidden /> AI
                                      </button>
                                    ) : null}
                                  </div>
                                </div>
                                <div className="flex gap-1">
                                  <input
                                    type="url"
                                    inputMode="url"
                                    placeholder="Paste image URL…"
                                    className="min-w-0 flex-1 rounded-lg border border-stone-200 px-2 py-1.5 text-2xs"
                                    value={rowImageUrl[item.id] ?? item.imageUrl ?? ''}
                                    onChange={(e) =>
                                      setRowImageUrl((prev) => ({ ...prev, [item.id]: e.target.value }))
                                    }
                                  />
                                  <button
                                    type="button"
                                    onClick={() => saveRowImageUrl(item.id)}
                                    disabled={setImageUrl.isPending}
                                    className="shrink-0 rounded-lg bg-stone-800 px-2 py-1.5 text-2xs font-semibold text-white hover:bg-stone-900"
                                  >
                                    Save
                                  </button>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-2.5">{formatInr(Number(item.price))}</td>
                            <td className="px-4 py-2.5 text-stone-500">{item.kotStation ?? 'KITCHEN'}</td>
                            <td className="px-4 py-2.5">
                              <select
                                className="max-w-40 rounded-lg border border-stone-200 px-2 py-1 text-2xs"
                                value={item.passGroup ?? ''}
                                onChange={(e) =>
                                  updatePassTags.mutate({
                                    id: item.id,
                                    passGroup: e.target.value,
                                    mealSize: item.mealSize ?? '',
                                  })
                                }
                              >
                                {PASS_GROUPS.map((g) => (
                                  <option key={g.value || 'none'} value={g.value}>
                                    {g.label}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-4 py-2.5">
                              <select
                                className="rounded-lg border border-stone-200 px-2 py-1 text-2xs"
                                value={item.mealSize ?? ''}
                                onChange={(e) =>
                                  updatePassTags.mutate({
                                    id: item.id,
                                    passGroup: item.passGroup ?? '',
                                    mealSize: e.target.value,
                                  })
                                }
                              >
                                <option value="">—</option>
                                <option value="MINI">Mini</option>
                                <option value="FULL">Full</option>
                              </select>
                            </td>
                            <td className="px-4 py-2.5">
                              <label className="flex items-center gap-1.5 text-2xs">
                                <input
                                  type="checkbox"
                                  checked={item.passEligible !== false}
                                  onChange={(e) =>
                                    updatePassTags.mutate({
                                      id: item.id,
                                      passGroup: item.passGroup ?? '',
                                      mealSize: item.mealSize ?? '',
                                      passEligible: e.target.checked,
                                    })
                                  }
                                />
                                <span
                                  className={`inline-block h-2 w-2 rounded-full ${item.isVeg ? 'bg-green-600' : 'bg-red-600'}`}
                                />
                                Eligible
                              </label>
                            </td>
                            <td className="px-4 py-2.5 text-right align-top">
                              <div className="flex justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    openEditItemForm(cat.id, item);
                                    document.getElementById('cafe-item-form')?.scrollIntoView({
                                      behavior: 'smooth',
                                      block: 'start',
                                    });
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-2xs font-semibold text-stone-700 hover:bg-stone-50"
                                  title="Edit name, price, photo"
                                >
                                  <Pencil size={13} aria-hidden />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => confirmDeleteItem(item.id, item.name)}
                                  disabled={deleteItem.isPending}
                                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-2xs font-semibold text-red-700 hover:bg-red-50"
                                  title="Remove from menu"
                                >
                                  <Trash2 size={13} aria-hidden />
                                  Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </>
      )}

      {tab === 'tables' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createTable.mutate();
            }}
            className="grid gap-3 rounded-2xl border border-amber-100 bg-white p-4 sm:grid-cols-4"
          >
            <input
              required
              placeholder="Table no (T4)"
              className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={tableForm.tableNo}
              onChange={(e) => setTableForm((f) => ({ ...f, tableNo: e.target.value }))}
            />
            <input
              type="number"
              min={1}
              placeholder="Seats"
              className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={tableForm.seats}
              onChange={(e) => setTableForm((f) => ({ ...f, seats: Number(e.target.value) }))}
            />
            <input
              placeholder="Zone"
              className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={tableForm.zone}
              onChange={(e) => setTableForm((f) => ({ ...f, zone: e.target.value }))}
            />
            <button type="submit" className="flex items-center justify-center gap-1 rounded-xl bg-amber-700 py-2 text-sm font-semibold text-white">
              <UtensilsCrossed size={14} /> Add table
            </button>
          </form>
          <div className="flex flex-wrap gap-2">
            {tables.map((t) => (
              <span key={t.id} className="rounded-xl border border-amber-100 bg-white px-4 py-2 text-sm font-medium">
                {t.tableNo} · {t.seats} seats{t.zone ? ` · ${t.zone}` : ''}
              </span>
            ))}
          </div>
        </div>
      )}

      {tab === 'delivery' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createLoc.mutate();
            }}
            className="grid gap-3 rounded-2xl border border-amber-100 bg-white p-4 sm:grid-cols-4"
          >
            <input
              required
              placeholder="Spot name (HR Desk)"
              className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={locForm.name}
              onChange={(e) => setLocForm((f) => ({ ...f, name: e.target.value }))}
            />
            <input
              placeholder="Building"
              className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={locForm.building}
              onChange={(e) => setLocForm((f) => ({ ...f, building: e.target.value }))}
            />
            <input
              placeholder="Floor"
              className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={locForm.floor}
              onChange={(e) => setLocForm((f) => ({ ...f, floor: e.target.value }))}
            />
            <button type="submit" className="flex items-center justify-center gap-1 rounded-xl bg-amber-700 py-2 text-sm font-semibold text-white">
              <Bike size={14} /> Add spot
            </button>
          </form>
          <div className="grid gap-2 sm:grid-cols-2">
            {locations.map((l) => (
              <div key={l.id} className="rounded-xl border border-amber-100 bg-white px-4 py-3 text-sm">
                <p className="font-medium">{l.name}</p>
                <p className="text-stone-500">
                  {[l.building, l.floor].filter(Boolean).join(' · ') || '—'}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
