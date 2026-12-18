'use client';

import { FormEvent, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';
import { salonApi } from '@/lib/api/salon';
import { formatInr } from '@/lib/utils';

type PublicConfig = {
  salon?: {
    name?: string;
    tagline?: string;
    description?: string;
    phone?: string;
    city?: string;
    openTime?: string;
    closeTime?: string;
    bookingEnabled?: boolean;
    primaryColor?: string;
  };
  categories?: Array<{ id: string; name: string; slug: string }>;
  services?: Array<{
    id: string;
    name: string;
    description?: string;
    durationMins: number;
    price: number;
    categoryId: string;
    isFeatured?: boolean;
  }>;
  staff?: Array<{ id: string; name: string; role: string }>;
};

export default function PublicBookPage() {
  const params = useParams();
  const slug = String(params.slug || 'glowspa');
  const { data, isLoading, error } = useQuery({
    queryKey: ['public-salon', slug],
    queryFn: () => salonApi.publicConfig(slug) as Promise<PublicConfig>,
  });

  const [serviceId, setServiceId] = useState('');
  const [staffId, setStaffId] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('11:00');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [done, setDone] = useState(false);

  const featured = useMemo(
    () => (data?.services ?? []).filter((s) => s.isFeatured).slice(0, 4),
    [data],
  );

  const book = useMutation({
    mutationFn: () =>
      salonApi.publicBook(slug, {
        clientName: name,
        clientMobile: mobile,
        serviceId,
        staffId: staffId || undefined,
        startAt: new Date(`${date}T${time}:00`).toISOString(),
      }),
    onSuccess: () => {
      setDone(true);
      toast.success('Booking confirmed');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Booking failed'),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!serviceId || !name || !mobile) {
      toast.error('Fill name, mobile and service');
      return;
    }
    book.mutate();
  }

  const salon = data?.salon;
  const accent = salon?.primaryColor || '#1F4D3A';

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F3EC] px-4 text-[#5C6B63]">
        Salon not found for slug &quot;{slug}&quot;
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F3EC] text-[#1A2420]">
      <div
        className="relative overflow-hidden"
        style={{
          background: `radial-gradient(1000px 520px at 15% -10%, ${accent}22, transparent 55%), radial-gradient(800px 420px at 90% 0%, rgba(196,164,132,0.25), transparent 50%), #F7F3EC`,
        }}
      >
        <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4 pb-16 pt-16 md:pt-24">
          <header className="max-w-2xl animate-[fadeUp_0.6s_ease]">
            <p className="text-xs font-medium uppercase tracking-[0.22em] text-[#8B6B4A]">
              {salon?.city || 'Book online'}
            </p>
            <h1
              className="mt-3 font-[family-name:var(--font-display)] text-5xl tracking-tight md:text-6xl"
              style={{ color: accent }}
            >
              {isLoading ? '…' : salon?.name || 'Salon'}
            </h1>
            <p className="mt-4 max-w-lg text-lg text-[#5C6B63]">
              {salon?.tagline || 'Calm beauty. Clear glow.'}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href="#book"
                className="rounded-2xl px-6 py-3 text-sm font-semibold text-[#F7F3EC]"
                style={{ background: accent }}
              >
                Book a visit
              </a>
              {salon?.phone && (
                <a
                  href={`tel:${salon.phone}`}
                  className="rounded-2xl border border-[#1F4D3A]/20 bg-white/70 px-6 py-3 text-sm font-semibold"
                  style={{ color: accent }}
                >
                  Call {salon.phone}
                </a>
              )}
            </div>
          </header>

          <section className="grid gap-4 sm:grid-cols-2">
            {featured.map((s, i) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setServiceId(s.id);
                  document.getElementById('book')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="rounded-[1.5rem] border border-[#1F4D3A]/10 bg-white/75 p-5 text-left transition hover:-translate-y-0.5"
                style={{ animationDelay: `${i * 80}ms` }}
              >
                <p className="font-[family-name:var(--font-display)] text-2xl" style={{ color: accent }}>
                  {s.name}
                </p>
                <p className="mt-2 text-sm text-[#5C6B63]">
                  {s.durationMins} min · {formatInr(s.price)}
                </p>
              </button>
            ))}
          </section>
        </div>
      </div>

      <section id="book" className="mx-auto max-w-xl px-4 py-14">
        <h2 className="font-[family-name:var(--font-display)] text-3xl" style={{ color: accent }}>
          Reserve your slot
        </h2>
        <p className="mt-2 text-sm text-[#5C6B63]">
          Open {salon?.openTime} – {salon?.closeTime}
        </p>

        {done ? (
          <div className="mt-8 rounded-[1.5rem] border border-[#1F4D3A]/15 bg-white/80 p-8 text-center">
            <p className="font-[family-name:var(--font-display)] text-3xl" style={{ color: accent }}>
              You&apos;re booked
            </p>
            <p className="mt-2 text-sm text-[#5C6B63]">
              We&apos;ll see you at {salon?.name}. Save the time on your calendar.
            </p>
          </div>
        ) : (
          <form
            onSubmit={onSubmit}
            className="mt-8 space-y-3 rounded-[1.5rem] border border-[#1F4D3A]/10 bg-white/80 p-6"
          >
            <input
              placeholder="Your name"
              className="w-full rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <input
              placeholder="Mobile"
              className="w-full rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              required
            />
            <select
              className="w-full rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5"
              value={serviceId}
              onChange={(e) => setServiceId(e.target.value)}
              required
            >
              <option value="">Choose service</option>
              {(data?.services ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {formatInr(s.price)}
                </option>
              ))}
            </select>
            <select
              className="w-full rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5"
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
            >
              <option value="">Any stylist</option>
              {(data?.staff ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.role}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                className="rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
              <input
                type="time"
                className="rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </div>
            <button
              type="submit"
              disabled={book.isPending || salon?.bookingEnabled === false}
              className="w-full rounded-2xl py-3.5 text-sm font-semibold text-[#F7F3EC] disabled:opacity-60"
              style={{ background: accent }}
            >
              {book.isPending ? 'Booking…' : 'Confirm booking'}
            </button>
          </form>
        )}
      </section>

      <style jsx global>{`
        @keyframes fadeUp {
          from {
            opacity: 0;
            transform: translateY(14px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </div>
  );
}
