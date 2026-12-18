'use client';

import Link from 'next/link';
import Script from 'next/script';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  Car,
  CheckCircle2,
  ChevronRight,
  Clock,
  Coffee,
  FileText,
  Layers,
  Mail,
  MapPin,
  Phone,
  Printer,
  Shield,
  Sparkles,
  Star,
  Users,
  Wifi,
  Zap,
} from 'lucide-react';
import { formatInr, cn } from '@/lib/utils';
import { SafeImage } from '@/components/ui/safe-image';
import { shopMediaUrl } from '@/lib/video';
import {
  parseUnitAmenities,
  summarizeUnitAmenities,
} from '@/lib/workspace-unit-amenities';

export type WorkspacePublicConfig = {
  propertyName?: string;
  slug?: string;
  tagline?: string | null;
  description?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  primaryColor?: string | null;
  accentColor?: string | null;
  logoUrl?: string | null;
  faviconUrl?: string | null;
  galleryImages?: string[];
  metaPixelId?: string | null;
  googleAdsId?: string | null;
  vacantAdsEnabled?: boolean;
  vacantUnits?: Array<{
    id: string;
    unitNo: string;
    floor: number;
    unitType: string;
    areaSft: number;
    rentPerSft: number;
    rentBillingMode?: string;
    rentMonthlyLumpsum?: number;
    maintenanceMode?: string;
    maintenancePerSft?: number;
    maintenanceLumpsum?: number;
    building: string;
    city?: string;
    estMonthlyRent: number;
    estMonthlyBill?: number;
    images?: string[];
    amenities?: Record<string, unknown>;
  }>;
};

const AMENITIES = [
  { icon: Wifi, label: '1 Gbps Wi‑Fi', desc: 'Dedicated lease line + guest network' },
  { icon: Shield, label: '24×7 security', desc: 'CCTV, access cards & front desk' },
  { icon: Zap, label: 'Power backup', desc: 'DG + metered billing per SFT' },
  { icon: Coffee, label: 'Pantry & lounge', desc: 'Breakout zones on every floor' },
  { icon: Car, label: 'Visitor parking', desc: 'Basement + valet on request' },
  { icon: Printer, label: 'Print & scan', desc: 'Shared business centre desk' },
];

const SPACE_TYPES = [
  {
    title: 'Coworking desks',
    desc: 'Flexible seats for freelancers & small teams. Month-to-month.',
    icon: Users,
    from: '₹32',
  },
  {
    title: 'Private cabins',
    desc: 'Lockable offices with glass fronts — 4 to 12 seats.',
    icon: Building2,
    from: '₹38',
  },
  {
    title: 'Meeting rooms',
    desc: 'Hourly or monthly — AV, whiteboard, video conferencing.',
    icon: CalendarCheck,
    from: '₹58',
  },
  {
    title: 'Full-floor lease',
    desc: 'Enterprise blocks with custom fit-out & signage rights.',
    icon: Layers,
    from: 'Custom',
  },
];

const LEASE_STEPS = [
  {
    step: '01',
    title: 'Book a tour',
    desc: 'Walk through vacant units with our property team — same-day slots.',
    icon: MapPin,
  },
  {
    step: '02',
    title: 'Pick your space',
    desc: 'Choose SFT, CAM, and power plan. Get a transparent rent estimate.',
    icon: FileText,
  },
  {
    step: '03',
    title: 'Sign & move in',
    desc: 'Digital lease, GST invoice from day one. Keys in 48 hours.',
    icon: CheckCircle2,
  },
];

const UNIT_LABEL: Record<string, string> = {
  PRIVATE_OFFICE: 'Private office',
  CABIN: 'Private cabin',
  DESK: 'Dedicated desk',
  OPEN_SEAT: 'Open workspace',
  MEETING_ROOM: 'Meeting room',
};

const UNIT_BADGE: Record<string, string> = {
  PRIVATE_OFFICE: 'Dedicated team',
  CABIN: 'Best for teams',
  DESK: 'Solo & startup',
  OPEN_SEAT: 'Coworking',
  MEETING_ROOM: 'On demand',
};

function BrandLogo({
  logoUrl,
  propertyName,
  accent,
  gold,
  variant = 'nav',
}: {
  logoUrl?: string;
  propertyName?: string;
  accent: string;
  gold: string;
  variant?: 'nav' | 'footer';
}) {
  if (logoUrl) {
    return (
      // Native img — tall logos need height auto, not fixed fill box
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={shopMediaUrl(logoUrl)}
        alt={propertyName ?? 'Logo'}
        className={cn(
          'w-auto object-contain object-left',
          variant === 'nav' ? 'h-14 max-h-[72px] max-w-[min(220px,55vw)] md:h-16 md:max-w-[260px]' : 'h-12 max-w-[200px]',
        )}
      />
    );
  }

  return (
    <div className="flex items-center gap-3">
      <div
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-md"
        style={{ background: `linear-gradient(135deg, ${accent}, ${gold})` }}
      >
        <Building2 size={20} className="text-white" />
      </div>
      {propertyName ? (
        <div>
          <p className="text-sm font-bold tracking-tight text-slate-900">{propertyName}</p>
          <p className="text-xs text-slate-500">Office lease · Coworking</p>
        </div>
      ) : null}
    </div>
  );
}

export function WorkspacePublicLanding({ data }: { data: WorkspacePublicConfig }) {
  const accent = data.primaryColor ?? '#072962';
  const gold = data.accentColor ?? '#D4AF37';
  const vacant = data.vacantUnits ?? [];
  const location = [data.address, data.city, data.state].filter(Boolean).join(', ');
  const city = data.city ?? 'Hyderabad';
  const minRent = vacant.length
    ? Math.min(
        ...vacant.map((u) =>
          u.rentBillingMode === 'MONTHLY_FLAT'
            ? u.estMonthlyRent / Math.max(u.areaSft, 1)
            : u.rentPerSft,
        ),
      )
    : null;
  const gallery = data.galleryImages?.filter(Boolean) ?? [];
  const heroImage = gallery[0];

  return (
    <div className="min-h-dvh bg-[#FAFBFC] text-slate-800 antialiased">
      {data.metaPixelId ? (
        <>
          <Script id="ws-meta-pixel" strategy="afterInteractive">{`
            !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
            n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
            document,'script','https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', '${data.metaPixelId}');
            fbq('track', 'PageView');
          `}</Script>
          <noscript>
            <img
              height="1"
              width="1"
              style={{ display: 'none' }}
              src={`https://www.facebook.com/tr?id=${data.metaPixelId}&ev=PageView&noscript=1`}
              alt=""
            />
          </noscript>
        </>
      ) : null}
      {data.googleAdsId ? (
        <Script
          src={`https://www.googletagmanager.com/gtag/js?id=${data.googleAdsId}`}
          strategy="afterInteractive"
        />
      ) : null}
      {data.googleAdsId ? (
        <Script id="ws-google-ads" strategy="afterInteractive">{`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', '${data.googleAdsId}');
        `}</Script>
      ) : null}
      {/* ── Nav ── */}
      <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/95 shadow-sm backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 md:px-8 md:py-4">
          <Link href="/" className="flex min-w-0 shrink items-center">
            <BrandLogo logoUrl={data.logoUrl ?? undefined} propertyName={data.propertyName} accent={accent} gold={gold} />
          </Link>
          <nav className="hidden items-center gap-8 text-sm font-medium text-slate-600 md:flex">
            <a href="#spaces" className="transition hover:text-slate-900">
              Space types
            </a>
            <a href="#units" className="transition hover:text-slate-900">
              Availability
            </a>
            <a href="#gallery" className="transition hover:text-slate-900">
              Gallery
            </a>
            <a href="#lease" className="transition hover:text-slate-900">
              How it works
            </a>
            <a href="#contact" className="transition hover:text-slate-900">
              Contact
            </a>
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            {data.phone ? (
              <a
                href={`tel:${data.phone}`}
                className="hidden rounded-full border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 lg:inline-flex"
              >
                {data.phone}
              </a>
            ) : null}
            <Link
              href="/workspace/login"
              className="rounded-full px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:opacity-95 active:scale-[0.98]"
              style={{ backgroundColor: accent }}
            >
              Admin
            </Link>
          </div>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className="relative overflow-hidden border-b border-slate-100 bg-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            background: `
              radial-gradient(ellipse 80% 60% at 0% 0%, ${accent}12, transparent 55%),
              radial-gradient(ellipse 60% 50% at 100% 20%, ${gold}18, transparent 50%)
            `,
          }}
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 md:px-8 md:py-16 lg:grid-cols-2 lg:gap-16 lg:py-20">
          <div>
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-4 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              <Sparkles size={14} style={{ color: gold }} />
              {data.tagline || `Premium workspaces in ${city}`}
            </motion.p>

            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 }}
              className="font-display text-4xl font-bold leading-[1.1] tracking-tight text-slate-900 md:text-5xl lg:text-[3.25rem]"
            >
              {data.propertyName ?? 'DaxinSpace'} — coworking & office lease in{' '}
              <span style={{ color: accent }}>{city}</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 md:text-lg"
            >
              {data.description ||
                `${data.propertyName ?? 'DaxinSpace'} offers coworking, private cabins, and commercial office lease — transparent SFT billing, CAM, power metering, and GST-ready invoices.`}
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.14 }}
              className="mt-8 flex flex-wrap gap-3"
            >
              <a
                href="#units"
                className="inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold text-white shadow-lg transition hover:opacity-95 active:scale-[0.98]"
                style={{ backgroundColor: accent }}
              >
                View {vacant.length} available units <ArrowRight size={16} />
              </a>
              {data.phone ? (
                <a
                  href={`tel:${data.phone}`}
                  className="inline-flex items-center gap-2 rounded-full border-2 px-6 py-3.5 text-sm font-semibold transition hover:bg-slate-50"
                  style={{ borderColor: gold, color: accent }}
                >
                  <Phone size={16} /> Book a tour
                </a>
              ) : null}
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.2 }}
              className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-500"
            >
              {['No hidden CAM', 'GST invoices', 'Move-in 48 hrs'].map((t) => (
                <span key={t} className="flex items-center gap-2">
                  <CheckCircle2 size={15} style={{ color: accent }} /> {t}
                </span>
              ))}
            </motion.div>
          </div>

          {/* Hero visual */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.5 }}
            className="relative"
          >
            {heroImage ? (
              <div className="relative overflow-hidden rounded-3xl shadow-2xl ring-1 ring-slate-200/80">
                <div className="relative aspect-4/3 w-full">
                  <SafeImage src={heroImage} alt={data.propertyName ?? 'Property'} fill priority className="object-cover" />
                </div>
                <div
                  className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/75 via-black/40 to-transparent p-6 pt-16 text-white"
                >
                  <p className="text-xs font-semibold uppercase tracking-widest text-white/80">Live availability</p>
                  <p className="mt-1 text-2xl font-bold">{vacant.length} units ready now</p>
                  {minRent ? (
                    <p className="mt-1 text-sm text-white/85">From {formatInr(minRent)} / SFT · {city}</p>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
                <div className="border-b border-slate-100 bg-slate-50 px-6 py-4">
                  <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Live availability</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{vacant.length} units open</p>
                </div>
                <div className="space-y-2 p-4">
                  {vacant.slice(0, 3).map((u) => (
                    <div
                      key={u.id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-3"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">{u.unitNo}</p>
                        <p className="text-xs text-slate-500">
                          {UNIT_LABEL[u.unitType] ?? u.unitType} · {u.areaSft} SFT
                        </p>
                      </div>
                      <p className="text-sm font-bold" style={{ color: accent }}>
                        {formatInr(u.estMonthlyRent)}
                        <span className="block text-2xs font-normal text-slate-400">/ month</span>
                      </p>
                    </div>
                  ))}
                  {vacant.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">Fully occupied — join waitlist</p>
                  ) : null}
                </div>
              </div>
            )}
          </motion.div>
        </div>

        {/* Stats strip — Regus / WeWork style */}
        <div className="border-t border-slate-100 bg-slate-50/80">
          <div className="mx-auto grid max-w-7xl grid-cols-2 divide-x divide-slate-200 md:grid-cols-4">
            {[
              { label: 'Available units', value: String(vacant.length) },
              { label: 'From / SFT', value: minRent ? formatInr(minRent) : '—' },
              { label: 'Location', value: city },
              { label: 'Move-in', value: '48 hours' },
            ].map((s) => (
              <div key={s.label} className="px-4 py-5 text-center md:py-6">
                <p className="text-xl font-bold text-slate-900 md:text-2xl">{s.value}</p>
                <p className="mt-1 text-xs font-medium uppercase tracking-wide text-slate-500">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Space types ── */}
      <section id="spaces" className="py-16 md:py-20">
        <div className="mx-auto max-w-7xl px-4 md:px-8">
          <div className="mb-10 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">What we offer</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 md:text-4xl">
              Spaces for every stage of growth
            </h2>
            <p className="mt-3 text-slate-600">
              From a single desk to a full floor — lease terms that scale with your business.
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {SPACE_TYPES.map((s, i) => (
              <motion.div
                key={s.title}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.05 }}
                className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div
                  className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl"
                  style={{ background: `${accent}12` }}
                >
                  <s.icon size={22} style={{ color: accent }} />
                </div>
                <h3 className="font-semibold text-slate-900">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{s.desc}</p>
                <p className="mt-4 text-sm font-bold" style={{ color: gold }}>
                  From {s.from}
                  <span className="font-normal text-slate-400"> / SFT</span>
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Amenities ── */}
      <section className="border-y border-slate-100 bg-white py-16 md:py-20">
        <div className="mx-auto max-w-7xl px-4 md:px-8">
          <div className="mb-10 text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Amenities</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900">
              Enterprise-grade from day one
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {AMENITIES.map(({ icon: Icon, label, desc }) => (
              <div key={label} className="flex gap-4 rounded-2xl border border-slate-100 bg-slate-50/50 p-5">
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm"
                  style={{ color: gold }}
                >
                  <Icon size={20} />
                </div>
                <div>
                  <p className="font-semibold text-slate-900">{label}</p>
                  <p className="mt-1 text-sm text-slate-600">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Gallery ── */}
      <section id="gallery" className="py-16 md:py-20">
        <div className="mx-auto max-w-7xl px-4 md:px-8">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Gallery</p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900">
                Inside {data.propertyName}
              </h2>
            </div>
            <div className="flex items-center gap-1 text-sm text-slate-500">
              <Star size={14} style={{ color: gold, fill: gold }} />
              Grade-A fit-out · Plug & play
            </div>
          </div>
          {gallery.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {gallery.map((url, i) => (
                <div
                  key={`${url}-${i}`}
                  className={cn(
                    'relative overflow-hidden rounded-2xl bg-slate-100 shadow-md ring-1 ring-slate-200/80',
                    i === 0 && gallery.length >= 3 ? 'sm:col-span-2 sm:row-span-2 aspect-4/3 sm:aspect-auto sm:min-h-[320px]' : 'aspect-4/3',
                  )}
                >
                  <SafeImage src={url} alt="" fill className="object-cover transition duration-500 hover:scale-[1.03]" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="flex aspect-4/3 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 text-slate-400"
                >
                  <Building2 size={32} className="opacity-40" />
                  <p className="mt-2 text-xs">Upload photos in admin settings</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── How leasing works ── */}
      <section id="lease" className="border-y border-slate-100 bg-slate-50 py-16 md:py-20">
        <div className="mx-auto max-w-7xl px-4 md:px-8">
          <div className="mb-12 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Simple process</p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 md:text-4xl">
                Lease in three steps
              </h2>
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Clock size={16} /> Typical onboarding: under 1 week
            </div>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {LEASE_STEPS.map((s, i) => (
              <motion.div
                key={s.step}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.07 }}
                className="relative rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <span className="text-4xl font-black opacity-15" style={{ color: accent }}>
                  {s.step}
                </span>
                <div
                  className="mt-2 flex h-10 w-10 items-center justify-center rounded-xl"
                  style={{ background: `${accent}12` }}
                >
                  <s.icon size={18} style={{ color: accent }} />
                </div>
                <h3 className="mt-4 text-lg font-bold text-slate-900">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{s.desc}</p>
                {i < LEASE_STEPS.length - 1 ? (
                  <ChevronRight
                    size={20}
                    className="absolute right-4 top-1/2 hidden -translate-y-1/2 text-slate-300 md:block"
                  />
                ) : null}
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Available units ── */}
      <section id="units" className="py-16 md:py-24">
        <div className="mx-auto max-w-7xl px-4 md:px-8">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Availability</p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 md:text-4xl">
                Ready-to-move offices
              </h2>
              <p className="mt-2 text-slate-600">
                {vacant.length} unit{vacant.length === 1 ? '' : 's'} available · rent estimate excl. CAM
              </p>
            </div>
            {location ? (
              <p className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600 shadow-sm">
                <MapPin size={16} style={{ color: accent }} /> {location}
              </p>
            ) : null}
          </div>

          {vacant.length === 0 ? (
            <div className="rounded-3xl border-2 border-dashed border-slate-200 bg-slate-50 px-8 py-16 text-center">
              <Building2 size={40} className="mx-auto text-slate-300" />
              <p className="mt-4 text-lg text-slate-600">All units are currently leased.</p>
              {data.phone ? (
                <a
                  href={`tel:${data.phone}`}
                  className="mt-8 inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white shadow-md"
                  style={{ backgroundColor: accent }}
                >
                  <Phone size={16} /> Call {data.phone}
                </a>
              ) : null}
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {vacant.map((u, idx) => {
                const unitImage = u.images?.[0]
                  ? shopMediaUrl(u.images[0])
                  : gallery[idx % Math.max(gallery.length, 1)] || heroImage;
                return (
                <motion.article
                  key={u.id}
                  id={`unit-${u.unitNo}`}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: idx * 0.04 }}
                  className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-lg"
                >
                  {unitImage ? (
                    <div className="relative aspect-video w-full bg-slate-100">
                      <SafeImage src={unitImage} alt={`Unit ${u.unitNo}`} fill className="object-cover" />
                    </div>
                  ) : (
                  <div className="h-1.5 w-full" style={{ background: `linear-gradient(90deg, ${accent}, ${gold})` }} />
                  )}
                  {!unitImage ? null : (
                  <div className="h-1 w-full" style={{ background: `linear-gradient(90deg, ${accent}, ${gold})` }} />
                  )}
                  <div className="flex flex-1 flex-col p-6">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-2xs font-semibold uppercase tracking-wider text-slate-500">{u.building}</p>
                        <h3 className="mt-1 text-2xl font-bold text-slate-900">{u.unitNo}</h3>
                        <p className="text-sm text-slate-500">Floor {u.floor}</p>
                      </div>
                      <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                        Vacant
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      <span
                        className="rounded-full px-2.5 py-1 text-xs font-medium"
                        style={{ background: `${accent}10`, color: accent }}
                      >
                        {UNIT_LABEL[u.unitType] ?? u.unitType.replace(/_/g, ' ')}
                      </span>
                      {UNIT_BADGE[u.unitType] ? (
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
                          {UNIT_BADGE[u.unitType]}
                        </span>
                      ) : null}
                    </div>

                    {summarizeUnitAmenities(parseUnitAmenities(u.amenities), 4).length > 0 && (
                      <ul className="mt-3 space-y-1 text-xs text-slate-600">
                        {summarizeUnitAmenities(parseUnitAmenities(u.amenities), 4).map((line) => (
                          <li key={line} className="flex items-start gap-1.5">
                            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-500" />
                            {line}
                          </li>
                        ))}
                      </ul>
                    )}

                    <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
                      <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100">
                        <dt className="text-2xs text-slate-500">Carpet area</dt>
                        <dd className="mt-0.5 text-lg font-bold text-slate-900">{u.areaSft} SFT</dd>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100">
                        <dt className="text-2xs text-slate-500">
                          {u.rentBillingMode === 'MONTHLY_FLAT' ? 'Monthly rent' : 'Rent / SFT'}
                        </dt>
                        <dd className="mt-0.5 text-lg font-bold text-slate-900">
                          {u.rentBillingMode === 'MONTHLY_FLAT'
                            ? formatInr(u.rentMonthlyLumpsum ?? u.estMonthlyRent)
                            : formatInr(u.rentPerSft)}
                        </dd>
                      </div>
                    </dl>

                    {u.maintenanceMode ? (
                      <p className="mt-3 text-xs text-slate-500">
                        CAM:{' '}
                        {u.maintenanceMode === 'LUMPSUM'
                          ? `${formatInr(u.maintenanceLumpsum ?? 0)} / mo`
                          : `${formatInr(u.maintenancePerSft ?? 0)}/SFT`}
                      </p>
                    ) : null}

                    <div className="mt-5 border-t border-slate-100 pt-5">
                      <p className="text-2xs text-slate-500">Estimated monthly rent</p>
                      <p className="text-3xl font-bold tracking-tight" style={{ color: accent }}>
                        {formatInr(u.estMonthlyRent)}
                      </p>
                    </div>

                    {data.phone ? (
                      <a
                        href={`tel:${data.phone}`}
                        className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-semibold text-white shadow-md transition active:scale-[0.98]"
                        style={{ backgroundColor: accent }}
                      >
                        Enquire · {data.phone}
                      </a>
                    ) : null}
                  </div>
                </motion.article>
              );
              })}
            </div>
          )}
        </div>
      </section>

      {/* ── Contact CTA ── */}
      <section id="contact" className="border-t border-slate-200 bg-white py-16 md:py-20">
        <div className="mx-auto max-w-7xl px-4 md:px-8">
          <div
            className="overflow-hidden rounded-3xl border border-slate-200 shadow-xl"
            style={{
              background: `linear-gradient(135deg, ${accent}08 0%, white 40%, ${gold}10 100%)`,
            }}
          >
            <div className="grid gap-10 p-8 md:grid-cols-2 md:p-12 lg:items-center">
              <div>
                <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 md:text-4xl">
                  Ready to see your next office?
                </h2>
                <p className="mt-4 leading-relaxed text-slate-600">
                  Book a guided tour at {data.propertyName}. We&apos;ll walk you through fit-out options, CAM & power
                  billing, and share a GST rent estimate on the spot.
                </p>
                <ul className="mt-8 space-y-3">
                  {[
                    'Transparent per-SFT rent & CAM',
                    'GST invoices & GSTR-1 ready',
                    'Digital lease & payment records',
                    'Dedicated property manager',
                  ].map((t) => (
                    <li key={t} className="flex items-center gap-3 text-sm text-slate-700">
                      <CheckCircle2 size={16} style={{ color: gold }} /> {t}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <p className="mb-2 text-sm font-semibold text-slate-800">Get in touch</p>
                {data.phone ? (
                  <a
                    href={`tel:${data.phone}`}
                    className="flex items-center gap-4 rounded-xl border border-slate-100 bg-slate-50 px-5 py-4 transition hover:bg-slate-100"
                  >
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-xl bg-white shadow-sm"
                      style={{ color: accent }}
                    >
                      <Phone size={18} />
                    </div>
                    <div>
                      <p className="text-2xs text-slate-500">Call / WhatsApp</p>
                      <p className="font-semibold text-slate-900">{data.phone}</p>
                    </div>
                  </a>
                ) : null}
                {data.email ? (
                  <a
                    href={`mailto:${data.email}?subject=Office%20enquiry%20-%20${encodeURIComponent(data.propertyName ?? 'DaxinSpace')}`}
                    className="flex items-center gap-4 rounded-xl border border-slate-100 bg-slate-50 px-5 py-4 transition hover:bg-slate-100"
                  >
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-xl bg-white shadow-sm"
                      style={{ color: gold }}
                    >
                      <Mail size={18} />
                    </div>
                    <div>
                      <p className="text-2xs text-slate-500">Email</p>
                      <p className="text-sm font-medium text-slate-900">{data.email}</p>
                    </div>
                  </a>
                ) : null}
                {location ? (
                  <div className="flex items-start gap-4 rounded-xl px-5 py-4">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-50"
                      style={{ color: gold }}
                    >
                      <MapPin size={18} />
                    </div>
                    <div>
                      <p className="text-2xs text-slate-500">Address</p>
                      <p className="text-sm text-slate-700">{location}</p>
                    </div>
                  </div>
                ) : null}
                <a
                  href="#units"
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-semibold text-white shadow-md"
                  style={{ backgroundColor: accent }}
                >
                  Browse available units <ArrowRight size={16} />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="border-t border-slate-200 bg-slate-50 py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 md:flex-row md:px-8">
          <BrandLogo logoUrl={data.logoUrl ?? undefined} propertyName={data.propertyName} accent={accent} gold={gold} variant="footer" />
          <p className="text-center text-xs text-slate-500 md:text-right">
            © {new Date().getFullYear()} {data.propertyName}. Property management by{' '}
            <Link href="/platform" className="text-slate-700 underline-offset-2 hover:underline">
              Gumasta
            </Link>
          </p>
        </div>
      </footer>

      {data.phone ? (
        <a
          href={`https://wa.me/91${data.phone.replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(`Hi, I'd like to enquire about office space at ${data.propertyName}`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="fixed bottom-6 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-full shadow-2xl transition hover:scale-105 active:scale-95"
          style={{ background: '#25D366' }}
          aria-label="WhatsApp enquiry"
        >
          <svg viewBox="0 0 24 24" className="h-7 w-7 fill-white" aria-hidden>
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.881 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
          </svg>
        </a>
      ) : null}
    </div>
  );
}
