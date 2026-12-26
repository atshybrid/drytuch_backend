'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Eraser, Shuffle, Undo2 } from 'lucide-react';
import { storeApi } from '@/lib/api/store';
import { bookingEnabled, flowersFor, useBloomBooking, whatsappNumber } from '@/components/shop/bloom/bloom-booking';
import { SafeImage } from '@/components/ui/safe-image';
import { cn, formatInr } from '@/lib/utils';
import type { BouquetPainter } from './bouquet-canvas';
import { BouquetView } from './bouquet-view';
import {
  COLOURS, FLOWERS, FLOWER_TYPES, LOOKS, MAX_STEMS, MESSAGE_MAX, PAPERS, RIBBONS,
  decodeDesign, designForProduct, designLines, encodeDesign, makeDesign, nextId,
  type ColourId, type Design, type FlowerType, type PaperId, type RibbonId,
} from './design';

const SAVE_KEY = 'bloom_design_v1';
const WORDS = ['Happy birthday', 'Happy anniversary', 'Thank you, teacher', 'I love you'];
const MOODS: ColourId[][] = [
  ['red', 'white', 'pink'], ['lavender', 'purple', 'white'], ['yellow', 'white', 'orange'],
  ['sky', 'blue', 'white'], ['peach', 'pink', 'rose'], ['maroon', 'peach', 'white'],
];
const TABS = ['Flowers', 'Wrap', 'Card'] as const;
const any = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]!;

/** Build your own bouquet: tap flowers, see it at once, send it to the shop. */
export function BloomStudio() {
  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const openBooking = useBloomBooking((s) => s.openBooking);
  const [design, setDesign] = useState<Design>(() => LOOKS[1]!.make());
  const [selected, setSelected] = useState<number | null>(null);
  const [past, setPast] = useState<Design[]>([]);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Flowers');
  const [say, setSay] = useState('');
  const painter = useRef<BouquetPainter | null>(null);
  const loaded = useRef(false);

  // a shared link wins, then the shop bouquet that was opened, then the last design on this phone
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const from = q.get('from');
    let next = decodeDesign(q.get('d')) ?? (from ? designForProduct(from) : null);
    if (!next) {
      try {
        const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') as { d?: string; m?: string } | null;
        next = decodeDesign(saved?.d);
        if (next && typeof saved?.m === 'string') next.message = saved.m.slice(0, MESSAGE_MAX);
      } catch {
        /* nothing saved */
      }
    }
    if (next?.stems.length) setDesign(next);
    loaded.current = true;
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ d: encodeDesign(design), m: design.message }));
    } catch {
      /* private mode */
    }
  }, [design]);

  const change = (next: Design, words = '') => {
    setPast((p) => [...p.slice(-39), design]);
    setDesign(next);
    setSay(words);
  };

  const stem = design.stems.find((s) => s.id === selected) ?? null;
  const full = design.stems.length >= MAX_STEMS;

  // Prices come from the shop's own flower list, and only when the shop has switched custom orders on.
  const priced = bookingEnabled(store);
  const list = priced ? flowersFor(store) : [];
  const priceOf = (t: FlowerType) => list.find((f) => f.id === t)?.extraPrice || null;
  const allPriced = design.stems.every((s) => priceOf(s.type));
  const total = priced && design.stems.length && allPriced ? design.stems.reduce((n, s) => n + (priceOf(s.type) ?? 0), 0) : null;

  function add(type: FlowerType) {
    if (full) return;
    const last = [...design.stems].reverse().find((s) => s.type === type);
    const s = { id: nextId(), type, color: last?.color ?? FLOWERS[type].colour };
    change({ ...design, stems: [...design.stems, s] }, `${FLOWERS[type].label} added`);
    setSelected(s.id);
  }

  function surprise() {
    const mood = any(MOODS);
    const lead = any(['rose', 'lily', 'sunflower', 'tulip'] as const);
    const rest = any([['daisy', 'loop'], ['rose', 'blossom'], ['tulip', 'daisy'], ['loop', 'lily']] as FlowerType[][]);
    setSelected(null);
    change(
      {
        ...makeDesign(
          [[lead, mood[0]!, 4], [rest[0]!, mood[1]!, 3], [rest[1]!, mood[2]!, 3], [any(['gyp', 'lavender'] as const), 'white', 2]],
          any(Object.keys(PAPERS) as PaperId[]),
          any(Object.keys(RIBBONS) as RibbonId[]),
          Math.random() < 0.5,
        ),
        message: design.message,
      },
      'New bouquet',
    );
  }

  function order() {
    setSelected(null);
    openBooking(null, {
      lines: designLines(design),
      link: `${window.location.origin}/bouquet?d=${encodeURIComponent(encodeDesign(design))}`,
      total,
      stems: design.stems.length,
      image: painter.current?.snapshot() ?? null,
    });
  }

  return (
    <div className="bloom-studio">
      <div className="bloom-stage">
        <BouquetView
          className="h-full"
          design={design}
          selected={selected}
          onPick={(id) => {
            setSelected(id === selected ? null : id);
            if (id != null) setTab('Flowers');
          }}
          onReady={(p) => {
            painter.current = p;
          }}
          tag={stem ? FLOWERS[stem.type].label : null}
          label={`Your bouquet. ${designLines(design).join('. ')}. Use the left and right arrow keys to turn it.`}
        />
        <div className="bloom-stage-tools">
          <button
            type="button"
            disabled={!past.length}
            onClick={() => {
              const prev = past[past.length - 1];
              if (!prev) return;
              setPast(past.slice(0, -1));
              setDesign(prev);
              setSay('Undone');
            }}
          >
            <Undo2 size={16} aria-hidden /> Undo
          </button>
          <button type="button" onClick={surprise}>
            <Shuffle size={16} aria-hidden /> Surprise me
          </button>
          <button type="button" disabled={!design.stems.length} onClick={() => change({ ...design, stems: [] }, 'Cleared')}>
            <Eraser size={16} aria-hidden /> Clear
          </button>
        </div>
        {design.stems.length ? null : <p className="bloom-stage-empty">Tap a flower to begin</p>}
      </div>

      <div className="bloom-panel">
        <div className="bloom-tabs" role="tablist" aria-label="Bouquet parts">
          {TABS.map((t, i) => (
            <button
              key={t}
              type="button"
              role="tab"
              id={`studio-tab-${t}`}
              aria-controls="studio-panel"
              aria-selected={tab === t}
              tabIndex={tab === t ? 0 : -1}
              onClick={() => setTab(t)}
              onKeyDown={(e) => {
                const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? 2 : 0;
                if (!d) return;
                const n = TABS[(i + d) % 3]!;
                setTab(n);
                document.getElementById(`studio-tab-${n}`)?.focus();
              }}
            >
              {t}
            </button>
          ))}
        </div>

        <div id="studio-panel" role="tabpanel" aria-labelledby={`studio-tab-${tab}`}>
          {tab === 'Flowers' ? (
            <>
              <div className="bloom-edit">
                {stem ? (
                  <>
                    <div className="flex items-center gap-4">
                      <strong className="mr-auto">{FLOWERS[stem.type].label}</strong>
                      <button
                        type="button"
                        className="bloom-link min-h-11 text-sm"
                        onClick={() =>
                          change({ ...design, stems: design.stems.map((s) => (s.type === stem.type ? { ...s, color: stem.color } : s)) })
                        }
                      >
                        Use colour for all
                      </button>
                      <button
                        type="button"
                        className="bloom-link min-h-11 text-sm"
                        onClick={() => {
                          change({ ...design, stems: design.stems.filter((s) => s.id !== stem.id) }, `${FLOWERS[stem.type].label} removed`);
                          setSelected(null);
                        }}
                      >
                        Remove
                      </button>
                    </div>
                    <Swatches
                      label={`${FLOWERS[stem.type].label} colour`}
                      items={Object.entries(COLOURS).map(([id, [name, hex]]) => ({ id, name, fill: hex }))}
                      value={stem.color}
                      onPick={(id) =>
                        change({ ...design, stems: design.stems.map((s) => (s.id === stem.id ? { ...s, color: id as ColourId } : s)) })
                      }
                    />
                  </>
                ) : (
                  <p className="text-sm text-[var(--bloom-muted)]">
                    {full
                      ? `That is the full ${MAX_STEMS} stems. Remove one to add another.`
                      : 'Tap a flower here to add it. Tap one in the bouquet to change its colour or remove it.'}
                  </p>
                )}
              </div>
              <div className="bloom-flowers">
                {FLOWER_TYPES.map((t) => {
                  const p = priceOf(t);
                  return (
                    <button key={t} type="button" disabled={full} onClick={() => add(t)} aria-label={`Add ${FLOWERS[t].label}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/bloom/thumbs/${t}.webp`} alt="" width={132} height={132} loading="lazy" />
                      <span>{FLOWERS[t].label}</span>
                      {p ? <small>{formatInr(p)}</small> : null}
                    </button>
                  );
                })}
              </div>
            </>
          ) : null}

          {tab === 'Wrap' ? (
            <>
              <h3 className="bloom-h3">Paper: {PAPERS[design.paper][0]}</h3>
              <Swatches
                label="Paper"
                items={Object.entries(PAPERS).map(([id, [name, hex, edge]]) => ({
                  id,
                  name,
                  fill: `linear-gradient(135deg, ${hex} 0 68%, ${edge} 68%)`,
                }))}
                value={design.paper}
                onPick={(id) => change({ ...design, paper: id as PaperId })}
              />
              <h3 className="bloom-h3">Ribbon: {RIBBONS[design.ribbon][0]}</h3>
              <Swatches
                label="Ribbon"
                items={Object.entries(RIBBONS).map(([id, [name, hex]]) => ({ id, name, fill: hex }))}
                value={design.ribbon}
                onPick={(id) => change({ ...design, ribbon: id as RibbonId })}
              />
              <label className="bloom-check">
                <input type="checkbox" checked={design.net} onChange={(e) => change({ ...design, net: e.target.checked })} />
                <span>
                  <strong>Net frill</strong>
                  <small>A sheer white collar above the ribbon</small>
                </span>
              </label>
            </>
          ) : null}

          {tab === 'Card' ? (
            <>
              <label className="bloom-h3 block" htmlFor="studio-card">
                Words on the card
              </label>
              <textarea
                id="studio-card"
                rows={3}
                maxLength={MESSAGE_MAX}
                value={design.message}
                onChange={(e) => setDesign({ ...design, message: e.target.value })}
                placeholder="Happy birthday Amma"
                className="bloom-input resize-none"
              />
              <p className="mt-1 text-sm text-[var(--bloom-muted)]">{MESSAGE_MAX - design.message.length} characters left. The card is free.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {WORDS.map((w) => (
                  <button key={w} type="button" className="bloom-chip" onClick={() => change({ ...design, message: w })}>
                    {w}
                  </button>
                ))}
              </div>
            </>
          ) : null}
        </div>

        <div className="bloom-order">
          <p>
            <strong>
              {design.stems.length} {design.stems.length === 1 ? 'stem' : 'stems'}
              {total ? `, flowers ${formatInr(total)}` : ''}
            </strong>
            <small>We confirm the price on WhatsApp before making it.</small>
          </p>
          <button type="button" className="bloom-btn" disabled={!design.stems.length || !whatsappNumber(store)} onClick={order}>
            Order this bouquet
          </button>
        </div>
        <p className="sr-only" aria-live="polite">
          {say}
        </p>
      </div>

      <Starters
        onPick={(d, name) => {
          setSelected(null);
          change({ ...d, message: design.message }, `${name} loaded`);
        }}
      />
    </div>
  );
}

function Starters({ onPick }: { onPick: (d: Design, name: string) => void }) {
  const { data } = useQuery({ queryKey: ['products', 'bloom-home'], queryFn: () => storeApi.products({ limit: 40 }) });
  const ready = (data?.products ?? []).filter((p) => p.image && designForProduct(p.slug));
  return (
    <div className="bloom-starters">
      <h3 className="bloom-h3">Or start from one of these</h3>
      <div className="bloom-rail mt-2">
        {LOOKS.map((l) => (
          <button key={l.name} type="button" className="bloom-starter is-look" onClick={() => onPick(l.make(), l.name)}>
            <span className="flex gap-1" aria-hidden>
              {[PAPERS[l.make().paper][1], ...new Set(l.make().stems.map((s) => COLOURS[s.color][1]))].slice(0, 4).map((c) => (
                <i key={c} style={{ background: c }} />
              ))}
            </span>
            {l.name}
          </button>
        ))}
        {ready.map((p) => (
          <button
            key={p.id}
            type="button"
            className="bloom-starter"
            aria-label={`Start from ${p.name.replace(/\*\*/g, '')}`}
            onClick={() => {
              const d = designForProduct(p.slug);
              if (d) onPick(d, 'Bouquet');
            }}
          >
            <SafeImage src={p.image!} alt="" fill />
          </button>
        ))}
      </div>
    </div>
  );
}

function Swatches({
  label,
  items,
  value,
  onPick,
}: {
  label: string;
  items: Array<{ id: string; name: string; fill: string }>;
  value: string;
  onPick: (id: string) => void;
}) {
  return (
    <div className="bloom-swatches" role="group" aria-label={label}>
      {items.map((i) => (
        <button key={i.id} type="button" title={i.name} aria-label={i.name} aria-pressed={i.id === value} onClick={() => onPick(i.id)}>
          <i style={{ background: i.fill }} className={cn(i.id === value && 'is-on')} />
        </button>
      ))}
    </div>
  );
}
