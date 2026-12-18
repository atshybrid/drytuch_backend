'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { resolveUploadMediaUrl } from '@/lib/api/config';
import { MfgBtn } from '@/components/manufacturing/manufacturing-ui';

export function MfgSettingsAssetUpload({
  label,
  hint,
  url,
  onUploaded,
  onClear,
}: {
  label: string;
  hint?: string;
  url: string;
  onUploaded: (url: string) => void;
  onClear: () => void;
}) {
  const [busy, setBusy] = useState(false);

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const { urls } = await manufacturingApi.uploadInvoiceAssets([file]);
      if (urls[0]) {
        onUploaded(urls[0]);
        toast.success(`${label} uploaded — click Save profile below to keep it`);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-stone-800">{label}</p>
      {hint ? <p className="text-2xs text-stone-500">{hint}</p> : null}
      {url ? (
        <div className="flex items-center gap-3">
          <div className="relative h-16 w-28 rounded-lg border border-stone-200 bg-white overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={resolveUploadMediaUrl(url)} alt="" className="h-full w-full object-contain" />
          </div>
          <MfgBtn size="sm" variant="secondary" onClick={onClear}>
            Remove
          </MfgBtn>
        </div>
      ) : (
        <label className="inline-flex cursor-pointer items-center rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-sm font-medium text-stone-800 hover:bg-stone-50">
          {busy ? 'Uploading…' : 'Upload image'}
          <input type="file" accept="image/*" className="hidden" onChange={onPick} disabled={busy} />
        </label>
      )}
    </div>
  );
}
