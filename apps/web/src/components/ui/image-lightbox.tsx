'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X, ZoomIn } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SafeImage } from '@/components/ui/safe-image';

export type LightboxImage = {
  src: string;
  alt?: string;
  caption?: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  images: LightboxImage[];
  initialIndex?: number;
};

export function ImageLightbox({ open, onClose, images, initialIndex = 0 }: Props) {
  const [index, setIndex] = useState(initialIndex);

  useEffect(() => {
    if (open) setIndex(initialIndex);
  }, [open, initialIndex]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const go = useCallback(
    (delta: number) => {
      if (images.length <= 1) return;
      setIndex((i) => (i + delta + images.length) % images.length);
    },
    [images.length],
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, go]);

  if (!open || !images.length) return null;

  const current = images[index] ?? images[0];

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col bg-[#1a1512]/92 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Image preview"
    >
      <header className="flex shrink-0 items-center justify-between gap-3 px-4 py-3 text-sand">
        <div className="min-w-0 flex-1">
          {current.caption ? (
            <p className="truncate text-sm font-semibold">{current.caption}</p>
          ) : (
            <p className="text-sm font-semibold">Product image</p>
          )}
          {images.length > 1 ? (
            <p className="text-xs text-sand/60">
              {index + 1} of {images.length} · ← → to browse
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex size-10 items-center justify-center rounded-full bg-white/10 ring-1 ring-white/15 transition hover:bg-white/20"
          aria-label="Close preview"
        >
          <X size={20} />
        </button>
      </header>

      <div
        className="relative flex min-h-0 flex-1 items-center justify-center px-4 pb-4"
        onClick={onClose}
      >
        {images.length > 1 ? (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                go(-1);
              }}
              className="absolute left-2 z-10 inline-flex size-11 items-center justify-center rounded-full bg-white/10 text-sand ring-1 ring-white/15 transition hover:bg-white/20 sm:left-4"
              aria-label="Previous image"
            >
              <ChevronLeft size={22} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                go(1);
              }}
              className="absolute right-2 z-10 inline-flex size-11 items-center justify-center rounded-full bg-white/10 text-sand ring-1 ring-white/15 transition hover:bg-white/20 sm:right-4"
              aria-label="Next image"
            >
              <ChevronRight size={22} />
            </button>
          </>
        ) : null}

        <div
          className="relative flex max-h-[min(78dvh,900px)] w-full max-w-4xl items-center justify-center rounded-2xl bg-[#F2EEE8]/95 p-3 ring-1 ring-white/10 sm:p-6"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="relative aspect-[4/3] w-full max-h-[min(72dvh,820px)]">
            <SafeImage
              src={current.src}
              alt={current.alt ?? current.caption ?? 'Product'}
              fill
              fit="contain"
              priority
              className="object-contain"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

type ZoomableThumbProps = {
  src: string;
  alt: string;
  caption?: string;
  size?: 'sm' | 'md' | 'lg';
  gallery?: LightboxImage[];
  galleryIndex?: number;
  className?: string;
  onOpen?: () => void;
};

const thumbSizes = {
  sm: 'size-10',
  md: 'size-16 sm:size-20',
  lg: 'size-24 sm:size-28',
};

export function ZoomableProductThumb({
  src,
  alt,
  caption,
  size = 'md',
  gallery,
  galleryIndex = 0,
  className,
  onOpen,
}: ZoomableThumbProps) {
  const [open, setOpen] = useState(false);
  const images =
    gallery?.length ? gallery : [{ src, alt, caption: caption ?? alt }];

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
          onOpen?.();
        }}
        className={cn(
          'group relative shrink-0 overflow-hidden rounded-xl bg-[#F2EEE8] ring-1 ring-forest/10 transition hover:ring-forest/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/40',
          thumbSizes[size],
          className,
        )}
        aria-label={`View ${alt}`}
      >
        <SafeImage src={src} alt={alt} fill fit="contain" />
        <span className="pointer-events-none absolute inset-0 flex items-end justify-end bg-linear-to-t from-forest/25 to-transparent p-1 opacity-0 transition group-hover:opacity-100">
          <span className="inline-flex size-6 items-center justify-center rounded-md bg-white/90 text-forest shadow-sm">
            <ZoomIn size={13} />
          </span>
        </span>
      </button>
      <ImageLightbox
        open={open}
        onClose={() => setOpen(false)}
        images={images}
        initialIndex={galleryIndex}
      />
    </>
  );
}
