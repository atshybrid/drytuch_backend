'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { storeApi } from '@/lib/api/store';
import { HexBeeAppLayout } from './HexBeeAppLayout';
import { HexBeeProductGrid, type HexBeeFilter } from './HexBeeProductGrid';
import { Icon } from './icons';
import { mapStoreProductToHexBee } from './map-product';

const CATEGORY: Record<Exclude<HexBeeFilter, 'all'>, string> = { honey: 'honey', ghee: 'ghee', oil: 'cold-pressed-oils' };
const TITLE: Record<HexBeeFilter, string> = { all: 'The full shelf', honey: 'Honey', ghee: 'Ghee', oil: 'Cold-pressed oils' };

function slugToFilter(category: string): HexBeeFilter {
  const s = category.toLowerCase();
  if (s.includes('honey') || s.includes('hive')) return 'honey';
  if (s.includes('ghee')) return 'ghee';
  if (s.includes('oil')) return 'oil';
  return 'all';
}

export function HexBeeCatalogPage() {
  const router = useRouter();
  const params = useSearchParams();
  const category = params.get('category') ?? '';
  const search = params.get('search') ?? '';
  const featured = params.get('featured') === 'true';
  const find = params.get('find') === '1';
  const filter = slugToFilter(category);
  const [text, setText] = useState(search);
  const box = useRef<HTMLInputElement>(null);

  // All kinds load once, so the filter buttons answer straight away.
  const { data: catalog, isLoading } = useQuery({
    queryKey: ['products', 'hexbee-catalog', search, featured],
    queryFn: () => storeApi.products({ search: search || undefined, featured: featured ? 'true' : undefined, limit: 60 }),
  });
  const products = useMemo(() => (catalog?.products ?? []).map(mapStoreProductToHexBee), [catalog]);

  useEffect(() => setText(search), [search]);
  useEffect(() => {
    if (find) box.current?.focus();
  }, [find]);

  function go(change: Record<string, string>) {
    const q = new URLSearchParams(params.toString());
    q.delete('find');
    for (const [k, v] of Object.entries(change)) {
      if (v) q.set(k, v);
      else q.delete(k);
    }
    const qs = q.toString();
    router.replace(`/products${qs ? `?${qs}` : ''}`, { scroll: false });
  }

  useEffect(() => {
    if (text.trim() === search) return;
    const t = setTimeout(() => go({ search: text.trim() }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  return (
    <HexBeeAppLayout>
      <section className="hb-wrap hb-page">
        <div className="hb-page-head">
          <h1>{search ? `Results for “${search}”` : featured && filter === 'all' ? 'Our picks' : TITLE[filter]}</h1>
          <label className="hb-search">
            <Icon name="search" size={20} />
            <input ref={box} type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search honey, ghee, oils" enterKeyHint="search" aria-label="Search products" />
          </label>
        </div>
        <HexBeeProductGrid
          products={products}
          filter={filter}
          query={search}
          loading={isLoading}
          onFilter={(f) => go({ category: f === 'all' ? '' : CATEGORY[f] })}
        />
      </section>
    </HexBeeAppLayout>
  );
}
