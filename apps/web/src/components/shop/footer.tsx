'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Instagram, Facebook } from 'lucide-react';
import { storeApi } from '@/lib/api/store';
import { planesFromCategories, themeIdForStore, homeCopy } from '@/lib/store-theme';
import { BrandLogo } from './brand-logo';

export function ShopFooter() {
  const { data: store } = useQuery({
    queryKey: ['store-config'],
    queryFn: storeApi.config,
  });
  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: storeApi.categories,
  });

  const theme = themeIdForStore(store);
  const copy = homeCopy(store, theme);
  const planes = useMemo(
    () => planesFromCategories(categories, theme),
    [categories, theme],
  );
  const social = store?.socialLinks ?? {};

  return (
    <footer className="mt-auto hidden border-t border-leaf/20 bg-forest-deep text-sand md:block">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:grid-cols-3 sm:px-6">
        <div>
          <BrandLogo
            heightClass="h-10"
            light={!store?.logoUrl}
            className={!store?.logoUrl ? 'text-sand' : undefined}
          />
          <p className="mt-4 max-w-xs text-sm text-sand/65">{copy.tagline}</p>
          <div className="mt-4 flex gap-3">
            {social.instagram ? (
              <a
                href={social.instagram}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-sand hover:bg-white/20"
                aria-label="Instagram"
              >
                <Instagram size={16} />
              </a>
            ) : null}
            {social.facebook ? (
              <a
                href={social.facebook}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-sand hover:bg-white/20"
                aria-label="Facebook"
              >
                <Facebook size={16} />
              </a>
            ) : null}
          </div>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-caps text-leaf-soft/70">
            Shop
          </p>
          <ul className="mt-3 space-y-2 text-sm text-sand/80">
            {planes.slice(0, 6).map((c) => (
              <li key={c.slug}>
                <Link href={`/products?category=${c.slug}`} className="hover:text-leaf-soft">
                  {c.title}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/products" className="hover:text-leaf-soft">
                All products
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-caps text-leaf-soft/70">
            Help
          </p>
          <ul className="mt-3 space-y-2 text-sm text-sand/80">
            <li>
              <Link href="/track" className="hover:text-leaf-soft">
                Track order
              </Link>
            </li>
            <li>
              <Link href="/returns" className="hover:text-leaf-soft">
                Returns &amp; exchanges
              </Link>
            </li>
            {store?.supportEmail && <li>{store.supportEmail}</li>}
            {store?.supportPhone && <li>{store.supportPhone}</li>}
            {store?.address && <li className="max-w-xs">{store.address}</li>}
          </ul>
        </div>
      </div>
      <div className="border-t border-sand/10 py-4 text-center text-xs text-sand/45">
        © {new Date().getFullYear()} {store?.brandName || store?.name || 'Store'}. All rights
        reserved.
      </div>
    </footer>
  );
}
