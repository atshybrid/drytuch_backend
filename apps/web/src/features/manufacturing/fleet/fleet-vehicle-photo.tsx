'use client';

import { useState } from 'react';
import { resolveUploadMediaUrl } from '@/lib/api/config';

export function FleetVehiclePhoto({
  photoUrl,
  className = 'h-10 w-14 rounded object-cover border border-stone-200',
}: {
  photoUrl?: string | null;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!photoUrl?.trim() || failed) {
    return <span className="text-stone-400 text-xs">—</span>;
  }
  return (
    <img
      src={resolveUploadMediaUrl(photoUrl)}
      alt=""
      className={className}
      onError={() => setFailed(true)}
    />
  );
}
