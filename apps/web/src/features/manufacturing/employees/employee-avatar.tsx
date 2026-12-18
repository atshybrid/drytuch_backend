'use client';

import { useEffect, useState } from 'react';
import { User } from 'lucide-react';
import { normalizeUploadMediaUrl } from '@/lib/api/config';
import { cn } from '@/lib/utils';

type Props = {
  name: string;
  photoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
};

const SIZES = {
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-base',
};

export function EmployeeAvatar({ name, photoUrl, size = 'md', className }: Props) {
  const [imgFailed, setImgFailed] = useState(false);
  const src = photoUrl && !imgFailed ? normalizeUploadMediaUrl(photoUrl) : null;

  useEffect(() => {
    setImgFailed(false);
  }, [photoUrl]);
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  if (src) {
    return (
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setImgFailed(true)}
        className={cn(
          'rounded-xl object-cover border border-emerald-200/80 bg-stone-100 shadow-sm shrink-0',
          SIZES[size],
          className,
        )}
      />
    );
  }

  return (
    <div
      className={cn(
        'rounded-xl border border-stone-200 bg-gradient-to-br from-emerald-50 to-stone-100 flex items-center justify-center font-bold text-emerald-900 shrink-0',
        SIZES[size],
        className,
      )}
      aria-hidden
    >
      {initials || <User className="h-4 w-4 text-stone-400" />}
    </div>
  );
}
