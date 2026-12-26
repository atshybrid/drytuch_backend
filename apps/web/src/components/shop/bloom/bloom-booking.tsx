'use client';

import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, Minus, Plus, X } from 'lucide-react';
import { storeApi } from '@/lib/api/store';
import type { StoreConfig } from '@/lib/api/types';
import {
  DEFAULT_FLOWER_CATALOG,
  activeFlowers,
  parseCustomOrderConfig,
  type CustomOrderFlower,
} from '@/lib/custom-order-config';
import { cn, formatInr } from '@/lib/utils';
import { ChenilleFlower, ChenilleStem } from '@/components/shop/bloom/chenille-stem';

/** A bouquet made in the studio, ready to send. */
export type BookedDesign = {
  lines: string[];
  link: string;
  total: number | null;
  stems: number;
  image: string | null;
};

type BookingState = {
  open: boolean;
  occasion: string | null;
  design: BookedDesign | null;
  openBooking: (occasion?: string | null, design?: BookedDesign | null) => void;
  close: () => void;
};

export const useBloomBooking = create<BookingState>((set) => ({
  open: false,
  occasion: null,
  design: null,
  openBooking: (occasion = null, design = null) => set({ open: true, occasion, design }),
  close: () => set({ open: false }),
}));

export type BloomOccasion = { id: string; label: string; emoji: string };

export const DEFAULT_OCCASIONS: BloomOccasion[] = [
  { id: 'birthday', label: 'Birthday', emoji: '🎂' },
  { id: 'anniversary', label: 'Anniversary', emoji: '💞' },
  { id: 'pooja', label: 'Pooja & festivals', emoji: '🪔' },
  { id: 'valentine', label: "Valentine's", emoji: '🌹' },
  { id: 'thanks', label: 'Thank you', emoji: '🙏' },
  { id: 'getwell', label: 'Get well soon', emoji: '🌼' },
  { id: 'just', label: 'Just because', emoji: '💐' },
];

const COLOURS = [
  { id: 'Red', hex: '#D7263D' },
  { id: 'Pink', hex: '#F27BA4' },
  { id: 'Purple', hex: '#8E5CC2' },
  { id: 'Lavender', hex: '#C3A6E6' },
  { id: 'Yellow', hex: '#F6C343' },
  { id: 'Orange', hex: '#F28C38' },
  { id: 'White', hex: '#FFFFFF' },
  { id: 'Blue', hex: '#4D8FE0' },
];

const WRAPS = [
  { id: 'Paper wrap', note: 'Classic hand bouquet' },
  { id: 'Flower pot', note: 'Stands on a table' },
  { id: 'Gift box', note: 'Ready to hand over' },
];

const STEPS = ['Occasion', 'Flowers', 'Details'] as const;
const DRAFT_KEY = 'bloom-booking-contact';

export function themeConfigOf(store?: StoreConfig | null): Record<string, unknown> {
  return (store?.themeConfig && typeof store.themeConfig === 'object' ? store.themeConfig : {}) as Record<
    string,
    unknown
  >;
}

export function occasionsFor(store?: StoreConfig | null): BloomOccasion[] {
  const raw = themeConfigOf(store).occasions;
  if (Array.isArray(raw)) {
    const list = raw
      .filter((o): o is BloomOccasion => !!o && typeof o === 'object' && 'id' in o && 'label' in o)
      .map((o) => ({ id: String(o.id), label: String(o.label), emoji: String(o.emoji ?? '💐') }));
    if (list.length) return list;
  }
  return DEFAULT_OCCASIONS;
}

export function flowersFor(store?: StoreConfig | null): CustomOrderFlower[] {
  const cfg = parseCustomOrderConfig(store?.customOrderConfig);
  return cfg ? activeFlowers(cfg) : DEFAULT_FLOWER_CATALOG;
}

/** Custom bouquet booking (flower picker) is on only when the store turned on bouquet custom orders. */
export function bookingEnabled(store?: StoreConfig | null): boolean {
  const cfg = parseCustomOrderConfig(store?.customOrderConfig);
  return Boolean(cfg?.enabled && cfg.bouquetEnabled !== false);
}

/** WhatsApp number: socialLinks.whatsapp, else support phone; 10-digit Indian numbers get +91. */
export function whatsappNumber(store?: StoreConfig | null): string | null {
  const raw = store?.socialLinks?.whatsapp || store?.supportPhone || '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  return digits.length === 10 ? `91${digits}` : digits;
}

function tomorrowIso() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function BloomBookingSheet() {
  const { open, occasion: presetOccasion, design, close } = useBloomBooking();
  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const occasions = occasionsFor(store);
  const flowers = flowersFor(store);
  const wa = whatsappNumber(store);

  const [step, setStep] = useState(0);
  const [occasion, setOccasion] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [colours, setColours] = useState<string[]>([]);
  const [wrap, setWrap] = useState(WRAPS[0].id);
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep(design ? 2 : presetOccasion ? 1 : 0);
    setOccasion(presetOccasion);
    setTried(false);
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}') as Record<string, string>;
      if (saved.name) setName(saved.name);
      if (saved.phone) setPhone(saved.phone);
      if (saved.city) setCity(saved.city);
    } catch {
      /* ignore */
    }
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, presetOccasion, design, close]);

  const stems = Object.values(counts).reduce((a, b) => a + b, 0);
  const flowerTotal = useMemo(
    () => flowers.reduce((sum, f) => sum + (counts[f.id] ?? 0) * (f.extraPrice ?? 0), 0),
    [flowers, counts],
  );
  const phoneOk = /^\d{10}$/.test(phone.replace(/\D/g, '').slice(-10)) && phone.replace(/\D/g, '').length >= 10;
  const detailsOk = name.trim().length > 1 && phoneOk && !!date;

  if (!open) return null;

  const occasionLabel = design ? undefined : occasions.find((o) => o.id === occasion)?.label;

  function bump(id: string, delta: number) {
    setCounts((c) => ({ ...c, [id]: Math.max(0, Math.min(24, (c[id] ?? 0) + delta)) }));
  }

  function send() {
    setTried(true);
    if (!detailsOk || !wa) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ name, phone, city }));
    } catch {
      /* ignore */
    }
    const picks = flowers
      .filter((f) => (counts[f.id] ?? 0) > 0)
      .map((f) => `${f.emoji ?? ''} ${f.label} × ${counts[f.id]}`.trim());
    const lines = [
      `Hi ${store?.brandName || store?.name || ''}, I'd like to book a custom bouquet.`,
      '',
      occasionLabel ? `Occasion: ${occasionLabel}` : null,
      ...(design ? [...design.lines, `See it: ${design.link}`] : []),
      !design && picks.length ? `Flowers: ${picks.join(', ')}` : null,
      !design && colours.length ? `Colours: ${colours.join(', ')}` : null,
      design ? null : `Style: ${wrap}`,
      `Needed by: ${new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`,
      `Name: ${name.trim()}`,
      `Phone: ${phone.trim()}`,
      city.trim() ? `City / pincode: ${city.trim()}` : null,
      note.trim() ? `Note: ${note.trim()}` : null,
      (design ? design.total : flowerTotal) ? `Flower picks (estimate): ${formatInr(design?.total ?? flowerTotal)}` : null,
    ].filter((l) => l !== null);
    const url = `https://wa.me/${wa}?text=${encodeURIComponent(lines.join('\n'))}`;
    window.open(url, '_blank', 'noopener');
    close();
  }

  const canNext = step === 0 ? true : step === 1 ? stems > 0 || colours.length > 0 : detailsOk;

  return (
    <div className="bloom-skin fixed inset-0 z-[80] flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-labelledby="bloom-booking-title">
      <button type="button" aria-label="Close booking" className="bloom-scrim absolute inset-0" onClick={close} />
      <div className="bloom-sheet relative flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-[28px] md:rounded-[28px]">
        <div className="mx-auto mt-2.5 h-1.5 w-11 rounded-full bg-[var(--bloom-line-strong)] md:hidden" />
        <header className="flex items-center gap-2 px-5 pb-2 pt-3">
          {step > 0 && !design ? (
            <button type="button" onClick={() => setStep(step - 1)} className="bloom-icon-btn" aria-label="Back">
              <ChevronLeft size={20} />
            </button>
          ) : (
            <span className="w-10" />
          )}
          <h2 id="bloom-booking-title" className="bloom-display flex-1 text-center text-[1.25rem] leading-tight">
            {design ? 'Send your bouquet' : 'Custom bouquet'}
          </h2>
          <button type="button" onClick={close} className="bloom-icon-btn" aria-label="Close">
            <X size={20} />
          </button>
        </header>

        {design ? null : <StemProgress step={step} />}

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-4">
          {step === 0 && (
            <section>
              <p className="bloom-lead">What's the occasion? Pick one, then choose your flowers.</p>
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                {occasions.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => {
                      setOccasion(o.id);
                      setStep(1);
                    }}
                    className={cn('bloom-choice', occasion === o.id && 'is-on')}
                  >
                    <span className="text-2xl" aria-hidden>
                      {o.emoji}
                    </span>
                    <span className="font-semibold">{o.label}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {step === 1 && (
            <section>
              <p className="bloom-lead">Choose flowers and how many stems of each. Every stem is bent by hand.</p>
              <ul className="mt-4 divide-y divide-[var(--bloom-line)] rounded-2xl border border-[var(--bloom-line)] bg-white">
                {flowers.map((f) => {
                  const n = counts[f.id] ?? 0;
                  return (
                    <li key={f.id} className="flex items-center gap-3 px-3.5 py-2.5">
                      <span className="text-2xl" aria-hidden>
                        {f.emoji ?? '🌸'}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold leading-tight">{f.label}</p>
                        {f.extraPrice ? (
                          <p className="text-xs text-[var(--bloom-muted)]">{formatInr(f.extraPrice)} a stem</p>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          className="bloom-step-btn"
                          onClick={() => bump(f.id, -1)}
                          disabled={n === 0}
                          aria-label={`One less ${f.label}`}
                        >
                          <Minus size={15} />
                        </button>
                        <span className={cn('w-7 text-center font-bold tabular-nums', n === 0 && 'text-[var(--bloom-muted)]')} aria-live="polite">
                          {n}
                        </span>
                        <button type="button" className="bloom-step-btn is-add" onClick={() => bump(f.id, 1)} aria-label={`One more ${f.label}`}>
                          <Plus size={15} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <h3 className="mt-6 font-semibold">Colours</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {COLOURS.map((c) => {
                  const on = colours.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setColours((list) => (on ? list.filter((x) => x !== c.id) : [...list, c.id]))}
                      className={cn('bloom-chip', on && 'is-on')}
                    >
                      <span className="h-4 w-4 rounded-full border border-black/10" style={{ background: c.hex }} />
                      {c.id}
                    </button>
                  );
                })}
              </div>

              <h3 className="mt-6 font-semibold">Style</h3>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {WRAPS.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    aria-pressed={wrap === w.id}
                    onClick={() => setWrap(w.id)}
                    className={cn('bloom-choice !min-h-0 !py-3 text-left', wrap === w.id && 'is-on')}
                  >
                    <span className="text-sm font-semibold">{w.id}</span>
                    <span className="text-[11px] leading-tight text-[var(--bloom-muted)]">{w.note}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {step === 2 && (
            <section className="space-y-3.5">
              {design ? (
                <div className="flex items-center gap-3 rounded-2xl bg-[var(--bloom-petal)] p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {design.image ? <img src={design.image} alt="Your bouquet" className="h-32 w-28 shrink-0 object-contain" /> : null}
                  <ul className="space-y-1 text-sm">
                    {design.lines.map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <p className="bloom-lead">Where should we reach you? We confirm the final price and delivery on WhatsApp.</p>
              <Field label="Needed by" error={tried && !date ? 'Pick a date' : null}>
                <input type="date" min={tomorrowIso()} value={date} onChange={(e) => setDate(e.target.value)} className="bloom-input" />
              </Field>
              <Field label="Your name" error={tried && name.trim().length < 2 ? 'Enter your name' : null}>
                <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className="bloom-input" placeholder="Sravani" />
              </Field>
              <Field label="WhatsApp number" error={tried && !phoneOk ? 'Enter a 10-digit mobile number' : null}>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  inputMode="tel"
                  autoComplete="tel"
                  className="bloom-input"
                  placeholder="98xxxxxx21"
                />
              </Field>
              <Field label="City or pincode (optional)">
                <input value={city} onChange={(e) => setCity(e.target.value)} autoComplete="postal-code" className="bloom-input" placeholder="Hyderabad 500072" />
              </Field>
              <Field label={design ? 'Anything else we should know (optional)' : 'Card message or idea (optional)'}>
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className="bloom-input resize-none" placeholder={design ? 'Please call before delivery' : 'Happy birthday Amma — her favourite is lavender'} />
              </Field>
            </section>
          )}
        </div>

        <footer className="border-t border-[var(--bloom-line)] px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <div className="mb-2.5 flex items-baseline justify-between text-sm">
            <span className="text-[var(--bloom-muted)]">
              {step === 0 && !occasionLabel ? 'Takes about a minute' : null}
              {occasionLabel ? `${occasionLabel}, ` : ''}
              {design ? `${design.stems} ${design.stems === 1 ? 'stem' : 'stems'}` : step > 0 || stems > 0 ? `${stems} ${stems === 1 ? 'stem' : 'stems'}` : null}
              {!design && colours.length ? `, ${colours.length} colour${colours.length > 1 ? 's' : ''}` : ''}
            </span>
            {(design ? design.total : flowerTotal) ? <span className="font-semibold">Flowers {formatInr(design?.total ?? flowerTotal)}</span> : null}
          </div>
          {step < 2 ? (
            <button type="button" className="bloom-btn w-full" disabled={!canNext} onClick={() => setStep(step + 1)}>
              {step === 0 ? 'Skip, choose flowers' : stems === 0 && colours.length === 0 ? 'Add a flower or colour' : 'Continue to details'}
            </button>
          ) : wa ? (
            <button type="button" className="bloom-btn is-wa w-full" onClick={send}>
              Send booking on WhatsApp
            </button>
          ) : (
            <p className="text-center text-sm text-[var(--bloom-muted)]">Booking needs a WhatsApp number in store settings.</p>
          )}
        </footer>
      </div>
    </div>
  );
}

function Field({ label, error, children }: { label: string; error?: string | null; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs font-semibold text-[var(--bloom-rose-deep)]">{error}</span> : null}
    </label>
  );
}

const PROGRESS_PATH = 'M8 22 C 60 -4, 90 44, 150 20 S 240 2, 300 22';

function StemProgress({ step }: { step: number }) {
  const progress = step / (STEPS.length - 1);
  const nodes = [8, 150, 300];
  return (
    <div className="px-6 pb-3">
      <div className="relative">
        <ChenilleStem d={PROGRESS_PATH} viewBox="0 0 308 44" color="var(--bloom-line-strong)" width={2} progress={1} className="h-9 w-full" />
        <ChenilleStem d={PROGRESS_PATH} viewBox="0 0 308 44" progress={progress} width={5} className="absolute inset-0 h-9 w-full" />
        {nodes.map((x, i) => (
          <span
            key={x}
            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${(x / 308) * 100}%` }}
          >
            <ChenilleFlower
              className={cn('h-7 w-7 transition-transform duration-300', i <= step ? 'scale-100' : 'scale-50 opacity-40')}
              color={i <= step ? 'var(--bloom-rose)' : 'var(--bloom-muted)'}
            />
          </span>
        ))}
      </div>
      <ol className="mt-1 grid grid-cols-3 text-xs font-semibold">
        {STEPS.map((s, i) => (
          <li key={s} className={cn(i === 0 ? 'text-left' : i === 1 ? 'text-center' : 'text-right', i <= step ? 'text-[var(--bloom-ink)]' : 'text-[var(--bloom-muted)]')}>
            {s}
          </li>
        ))}
      </ol>
    </div>
  );
}
