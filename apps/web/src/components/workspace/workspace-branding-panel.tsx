'use client';

import { useRef, useState } from 'react';
import { ImagePlus, Trash2, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { workspaceApi } from '@/lib/api/workspace';
import { ApiError } from '@/lib/api/client';
import { SafeImage } from '@/components/ui/safe-image';
import {
  WorkspaceBtn,
  WorkspaceField,
  WorkspaceInput,
} from '@/components/workspace/workspace-ui';

function absUrl(path: string) {
  if (!path) return '';
  if (path.startsWith('http')) return path;
  if (typeof window !== 'undefined') return `${window.location.origin}${path}`;
  return path;
}

export function WorkspaceBrandingPanel({
  form,
  set,
}: {
  form: {
    logoUrl: string;
    faviconUrl: string;
    galleryImages: string[];
    primaryColor: string;
    accentColor: string;
    propertyName: string;
    tagline: string;
  };
  set: (key: string, value: string | boolean | string[]) => void;
}) {
  const logoRef = useRef<HTMLInputElement>(null);
  const favRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<'logo' | 'favicon' | 'gallery' | null>(null);

  async function uploadFiles(files: FileList | null, kind: 'logo' | 'favicon' | 'gallery') {
    if (!files?.length) return;
    const list = Array.from(files).filter((f) => f.type.startsWith('image/') || f.name.endsWith('.ico'));
    if (!list.length) {
      toast.error('Select image files (JPEG, PNG, WebP, GIF, ICO)');
      return;
    }
    setUploading(kind);
    try {
      const res = await workspaceApi.uploadBrandingImages(list);
      const urls = res.urls ?? [];
      if (!urls.length) throw new Error('No URL returned');

      if (kind === 'logo') {
        set('logoUrl', urls[0]);
        toast.success('Logo uploaded');
      } else if (kind === 'favicon') {
        set('faviconUrl', urls[0]);
        toast.success('Favicon uploaded');
      } else {
        set('galleryImages', [...form.galleryImages, ...urls]);
        toast.success(`${urls.length} image(s) added to gallery`);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Upload failed');
    } finally {
      setUploading(null);
      if (logoRef.current) logoRef.current.value = '';
      if (favRef.current) favRef.current.value = '';
      if (galleryRef.current) galleryRef.current.value = '';
    }
  }

  return (
    <div className="space-y-6">
      {/* Logo */}
      <div>
        <p className="mb-2 text-sm font-semibold text-slate-800">Logo</p>
        <p className="mb-3 text-xs text-slate-500">Invoice header, public site nav · PNG/JPG/WebP recommended</p>
        <input
          ref={logoRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={(e) => uploadFiles(e.target.files, 'logo')}
        />
        {form.logoUrl ? (
          <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="relative h-16 w-40 overflow-hidden rounded-xl bg-white">
              <SafeImage src={absUrl(form.logoUrl)} alt="Logo" fill className="object-contain p-1" />
            </div>
            <div className="flex flex-wrap gap-2">
              <WorkspaceBtn
                type="button"
                size="sm"
                variant="secondary"
                disabled={uploading === 'logo'}
                onClick={() => logoRef.current?.click()}
              >
                {uploading === 'logo' ? 'Uploading…' : 'Replace'}
              </WorkspaceBtn>
              <WorkspaceBtn type="button" size="sm" variant="ghost" onClick={() => set('logoUrl', '')}>
                <X size={14} /> Remove
              </WorkspaceBtn>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={uploading === 'logo'}
            onClick={() => logoRef.current?.click()}
            className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 py-8 text-slate-500 transition hover:border-blue-300 hover:bg-blue-50/50"
          >
            <Upload size={24} />
            <span className="text-sm font-medium">{uploading === 'logo' ? 'Uploading…' : 'Upload logo'}</span>
          </button>
        )}
        <WorkspaceField label="Or paste logo URL" hint="Optional if you host elsewhere">
          <WorkspaceInput
            value={form.logoUrl}
            onChange={(e) => set('logoUrl', e.target.value)}
            placeholder="/uploads/... or https://"
          />
        </WorkspaceField>
      </div>

      {/* Favicon */}
      <div>
        <p className="mb-2 text-sm font-semibold text-slate-800">Favicon & app icon</p>
        <p className="mb-3 text-xs text-slate-500">Browser tab icon · 32×32 or 64×64 PNG/ICO</p>
        <input
          ref={favRef}
          type="file"
          accept="image/png,image/x-icon,image/vnd.microsoft.icon,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => uploadFiles(e.target.files, 'favicon')}
        />
        {form.faviconUrl ? (
          <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="relative h-12 w-12 overflow-hidden rounded-lg bg-white ring-1 ring-slate-200">
              <SafeImage src={absUrl(form.faviconUrl)} alt="Favicon" fill className="object-contain p-0.5" />
            </div>
            <div className="flex flex-wrap gap-2">
              <WorkspaceBtn
                type="button"
                size="sm"
                variant="secondary"
                disabled={uploading === 'favicon'}
                onClick={() => favRef.current?.click()}
              >
                {uploading === 'favicon' ? 'Uploading…' : 'Replace'}
              </WorkspaceBtn>
              <WorkspaceBtn type="button" size="sm" variant="ghost" onClick={() => set('faviconUrl', '')}>
                <X size={14} /> Remove
              </WorkspaceBtn>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={uploading === 'favicon'}
            onClick={() => favRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 py-6 text-slate-500 hover:border-blue-300 hover:bg-blue-50/50"
          >
            <Upload size={20} />
            {uploading === 'favicon' ? 'Uploading…' : 'Upload favicon'}
          </button>
        )}
        <WorkspaceField label="Or paste favicon URL">
          <WorkspaceInput
            value={form.faviconUrl}
            onChange={(e) => set('faviconUrl', e.target.value)}
            placeholder="/uploads/... or https://"
          />
        </WorkspaceField>
      </div>

      {/* Gallery */}
      <div>
        <p className="mb-2 text-sm font-semibold text-slate-800">Gallery images</p>
        <p className="mb-3 text-xs text-slate-500">Public listing · building photos, lobby, floor plans (up to 12)</p>
        <input
          ref={galleryRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          className="hidden"
          onChange={(e) => uploadFiles(e.target.files, 'gallery')}
        />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {form.galleryImages.map((url, i) => (
            <div key={`${url}-${i}`} className="group relative aspect-4/3 overflow-hidden rounded-xl border border-slate-200">
              <SafeImage src={absUrl(url)} alt="" fill className="object-cover" />
              <button
                type="button"
                className="absolute right-1 top-1 rounded-lg bg-black/60 p-1.5 text-white opacity-0 transition group-hover:opacity-100"
                onClick={() =>
                  set(
                    'galleryImages',
                    form.galleryImages.filter((_, idx) => idx !== i),
                  )
                }
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          {form.galleryImages.length < 12 ? (
            <button
              type="button"
              disabled={uploading === 'gallery'}
              onClick={() => galleryRef.current?.click()}
              className="flex aspect-4/3 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-200 text-slate-400 hover:border-blue-300 hover:text-blue-700"
            >
              <ImagePlus size={22} />
              <span className="text-xs font-medium">{uploading === 'gallery' ? '…' : 'Add'}</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Colors */}
      <div className="grid gap-4 sm:grid-cols-2">
        <WorkspaceField label="Brand color">
          <div className="flex gap-2">
            <input
              type="color"
              value={form.primaryColor}
              onChange={(e) => set('primaryColor', e.target.value)}
              className="h-10 w-12 cursor-pointer rounded-lg border"
            />
            <WorkspaceInput value={form.primaryColor} onChange={(e) => set('primaryColor', e.target.value)} />
          </div>
        </WorkspaceField>
        <WorkspaceField label="Accent color">
          <div className="flex gap-2">
            <input
              type="color"
              value={form.accentColor}
              onChange={(e) => set('accentColor', e.target.value)}
              className="h-10 w-12 cursor-pointer rounded-lg border"
            />
            <WorkspaceInput value={form.accentColor} onChange={(e) => set('accentColor', e.target.value)} />
          </div>
        </WorkspaceField>
      </div>

      <div
        className="flex items-center gap-4 rounded-xl p-4 text-white"
        style={{ background: `linear-gradient(135deg, ${form.primaryColor}, ${form.accentColor})` }}
      >
        {form.logoUrl ? (
          <div className="relative h-10 w-24 shrink-0">
            <SafeImage src={absUrl(form.logoUrl)} alt="" fill className="object-contain object-left" />
          </div>
        ) : null}
        <div>
          <p className="font-bold">{form.propertyName || 'Preview'}</p>
          <p className="text-sm opacity-90">{form.tagline || 'Public site & invoice header'}</p>
        </div>
      </div>
    </div>
  );
}
