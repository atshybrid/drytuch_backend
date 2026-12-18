'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { motion, useScroll, useTransform } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  Globe2,
  KeyRound,
  Layers,
  Package,
  Shield,
  Sparkles,
  Truck,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { INDUSTRY_PRODUCTS } from '@/lib/portal-routing';
import { PlatformBackdrop } from '@/components/platform/platform-backdrop';
import { PlatformSignInCard } from '@/components/platform/platform-sign-in-card';
import { cn } from '@/lib/utils';

const ease = [0.22, 1, 0.36, 1] as const;

const STATS = [
  { value: '5+', label: 'Industry desks' },
  { value: 'GST', label: 'India ready' },
  { value: '1', label: 'Unified login' },
  { value: '24/7', label: 'Cloud access' },
];

const STEPS = [
  {
    n: '01',
    title: 'Sign in once',
    desc: 'Mobile + MPIN for staff, email for owners. Gumasta detects your tenant and role.',
  },
  {
    n: '02',
    title: 'Land on your desk',
    desc: 'Cafe counter, salon billing, store admin, workspace lease — opened automatically.',
  },
  {
    n: '03',
    title: 'Your domain for customers',
    desc: 'Shoppers use drytuch.com; staff can still use Gumasta portal — no subdomains.',
  },
];

const PRODUCT_ACCENTS = [
  'from-emerald-500/20 via-emerald-500/5 to-transparent',
  'from-violet-500/20 via-violet-500/5 to-transparent',
  'from-amber-500/20 via-amber-500/5 to-transparent',
  'from-sky-500/20 via-sky-500/5 to-transparent',
  'from-rose-500/20 via-rose-500/5 to-transparent',
];

function scrollTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export function GumastaLanding() {
  const [orderNumber, setOrderNumber] = useState('');
  const [orderEmail, setOrderEmail] = useState('');
  const [shopDomain, setShopDomain] = useState('');
  const [navScrolled, setNavScrolled] = useState(false);
  const { scrollY } = useScroll();
  const heroY = useTransform(scrollY, [0, 400], [0, 80]);

  useEffect(() => {
    const onScroll = () => setNavScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (window.location.hash === '#sign-in') {
      requestAnimationFrame(() => scrollTo('sign-in'));
    }
  }, []);

  function onTrackOrder(e: FormEvent) {
    e.preventDefault();
    const domain = shopDomain.trim().replace(/^https?:\/\//, '').split('/')[0];
    const q = new URLSearchParams({
      orderNumber: orderNumber.trim(),
      email: orderEmail.trim(),
    });
    if (domain) {
      window.location.href = `https://${domain}/track?${q.toString()}`;
      return;
    }
    toast.message('Add your shop domain', {
      description: 'Orders track on your store website (e.g. drytuch.com), not on Gumasta portal.',
    });
  }

  const marqueeItems = [...INDUSTRY_PRODUCTS, ...INDUSTRY_PRODUCTS];

  return (
    <PlatformBackdrop>
      {/* Nav */}
      <header
        className={cn(
          'sticky top-0 z-50 transition-all duration-300',
          navScrolled
            ? 'border-b border-white/5 bg-[#08080a]/80 backdrop-blur-xl'
            : 'bg-transparent',
        )}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <button
            type="button"
            onClick={() => scrollTo('top')}
            className="flex items-center gap-2.5 text-left"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-linear-to-br from-emerald-500 to-emerald-700 text-lg font-bold text-white shadow-lg shadow-emerald-500/20">
              G
            </span>
            <div>
              <p className="font-display text-base font-semibold leading-none text-white">Gumasta</p>
              <p className="text-2xs text-zinc-500">AI Powered ERP</p>
            </div>
          </button>

          <nav className="hidden items-center gap-1 md:flex">
            {[
              { id: 'products', label: 'Products' },
              { id: 'how-it-works', label: 'How it works' },
              { id: 'track', label: 'Track order' },
            ].map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => scrollTo(id)}
                className="rounded-lg px-3.5 py-2 text-sm text-zinc-400 transition hover:bg-white/5 hover:text-white"
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="hidden rounded-xl px-3.5 py-2 text-sm font-medium text-zinc-400 transition hover:text-white sm:inline-flex"
            >
              Full login
            </Link>
            <button
              type="button"
              onClick={() => scrollTo('sign-in')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-zinc-900 shadow-lg transition hover:bg-zinc-100"
            >
              <KeyRound size={15} />
              Sign in
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section id="top" className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12 lg:pb-24">
        <div className="grid items-start gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
          <motion.div style={{ y: heroY }}>
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease }}
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-caption font-medium text-zinc-300 backdrop-blur-sm"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              Parampara se Pragati tak
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.08, ease }}
              className="mt-6 font-display text-[2.75rem] leading-[1.05] tracking-tight sm:text-6xl lg:text-[4rem]"
            >
              Run every business
              <br />
              <span className="bg-linear-to-r from-emerald-300 via-amber-200 to-violet-300 bg-clip-text text-transparent">
                from one desk.
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.16, ease }}
              className="mt-5 max-w-xl text-base leading-relaxed text-zinc-400 sm:text-lg"
            >
              Store, salon, office cafe, workspace — multi-tenant ERP built for India.{' '}
              <span className="text-zinc-200">Your domain</span> for customers;{' '}
              <span className="text-zinc-200">Gumasta portal</span> for your team.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.24, ease }}
              className="mt-8 flex flex-wrap gap-3"
            >
              <button
                type="button"
                onClick={() => scrollTo('sign-in')}
                className="group inline-flex items-center gap-2 rounded-xl bg-linear-to-r from-emerald-600 to-emerald-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-500/25 transition hover:shadow-emerald-500/40"
              >
                Open my desk
                <ArrowRight size={16} className="transition group-hover:translate-x-0.5" />
              </button>
              <button
                type="button"
                onClick={() => scrollTo('products')}
                className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-semibold text-zinc-200 backdrop-blur-sm transition hover:bg-white/10"
              >
                Explore products
              </button>
            </motion.div>

            {/* Stats */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.32, ease }}
              className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4"
            >
              {STATS.map((s, i) => (
                <motion.div
                  key={s.label}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.38 + i * 0.06, ease }}
                  className="rounded-2xl border border-white/8 bg-white/4 p-4 backdrop-blur-sm"
                >
                  <p className="font-display text-2xl font-semibold text-white">{s.value}</p>
                  <p className="mt-0.5 text-2xs text-zinc-500">{s.label}</p>
                </motion.div>
              ))}
            </motion.div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 32, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.12, ease }}
            className="lg:sticky lg:top-24 space-y-4"
          >
            <div className="rounded-2xl border border-white/8 bg-zinc-900/40 p-4 text-xs text-zinc-400">
              <p className="font-semibold text-zinc-200">Two ways to sign in</p>
              <ul className="mt-2 list-inside list-disc space-y-1.5">
                <li>
                  <span className="text-zinc-300">Gumasta portal</span> — staff mobile + MPIN below;
                  industry &amp; desk open automatically (cafe, ecommerce admin, manufacturing…).
                </li>
                <li>
                  <span className="text-zinc-300">Your own domain (white-label)</span> — open your
                  shop or desk URL, e.g.{' '}
                  <Link href="https://drytuch.com/admin/login" className="text-emerald-400 underline">
                    drytuch.com/admin/login
                  </Link>
                  ,{' '}
                  <Link href="/cafe/login" className="text-emerald-400 underline">
                    /cafe/login
                  </Link>{' '}
                  on a mapped cafe domain — branded login, same accounts.
                </li>
              </ul>
            </div>
            <PlatformSignInCard id="sign-in" />
          </motion.div>
        </div>
      </section>

      {/* Marquee */}
      <div className="relative border-y border-white/5 bg-zinc-950/40 py-4">
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-24 bg-linear-to-r from-[#08080a] to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-24 bg-linear-to-l from-[#08080a] to-transparent" />
        <motion.div
          className="flex w-max gap-8"
          animate={{ x: ['0%', '-50%'] }}
          transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
        >
          {marqueeItems.map((p, i) => (
            <span
              key={`${p.code}-${i}`}
              className="inline-flex shrink-0 items-center gap-2 text-sm text-zinc-500"
            >
              <span className="text-lg">{p.emoji}</span>
              {p.name}
              <ChevronRight size={14} className="opacity-40" />
            </span>
          ))}
        </motion.div>
      </div>

      {/* Products — bento grid */}
      <section id="products" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-20 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.6, ease }}
          className="max-w-2xl"
        >
          <p className="text-caption font-semibold uppercase tracking-[0.2em] text-emerald-400">
            Products
          </p>
          <h2 className="mt-2 font-display text-3xl text-white sm:text-4xl">
            One platform, every industry desk
          </h2>
          <p className="mt-3 text-zinc-400">
            Each tenant gets a tailored workspace. Staff sign in here; customers use your own domain
            when you have one.
          </p>
        </motion.div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {INDUSTRY_PRODUCTS.map((p, i) => (
            <motion.article
              key={p.code}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ delay: i * 0.07, duration: 0.5, ease }}
              whileHover={{ y: -4 }}
              className={cn(
                'group relative overflow-hidden rounded-2xl border border-white/8 bg-zinc-900/60 p-6 backdrop-blur-sm transition-shadow hover:border-white/15 hover:shadow-[0_20px_48px_-24px_rgba(16,185,129,0.25)]',
                i === 0 && 'sm:col-span-2 lg:col-span-1 lg:row-span-1',
              )}
            >
              <div
                className={cn(
                  'pointer-events-none absolute inset-0 bg-linear-to-br opacity-0 transition-opacity group-hover:opacity-100',
                  PRODUCT_ACCENTS[i % PRODUCT_ACCENTS.length],
                )}
                aria-hidden
              />
              <span className="relative text-4xl">{p.emoji}</span>
              <h3 className="relative mt-3 font-display text-xl font-semibold text-white">
                {p.name}
              </h3>
              <p className="relative mt-2 text-sm leading-relaxed text-zinc-400">{p.desc}</p>
              <div className="relative mt-4 flex flex-wrap gap-2">
                <span className="rounded-full bg-white/8 px-2.5 py-1 text-2xs font-medium text-zinc-300 ring-1 ring-white/10">
                  Desk {p.desk}
                </span>
                <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-2xs font-medium text-emerald-300/90 ring-1 ring-emerald-500/20">
                  {p.public}
                </span>
              </div>
              <div className="relative mt-4 flex items-center gap-1 text-xs font-medium text-zinc-500 opacity-0 transition group-hover:opacity-100">
                Sign in to open
                <ArrowRight size={12} />
              </div>
            </motion.article>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-24 border-t border-white/5 bg-zinc-950/30 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, ease }}
            className="text-center"
          >
            <p className="text-caption font-semibold uppercase tracking-[0.2em] text-emerald-400">
              How it works
            </p>
            <h2 className="mt-2 font-display text-3xl text-white sm:text-4xl">
              Domain for customers, portal for team
            </h2>
          </motion.div>

          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            {STEPS.map((step, i) => (
              <motion.div
                key={step.n}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1, duration: 0.5, ease }}
                className="relative rounded-2xl border border-white/8 bg-zinc-900/50 p-6 backdrop-blur-sm"
              >
                <span className="font-display text-4xl font-bold text-white/10">{step.n}</span>
                <h3 className="mt-2 font-display text-lg font-semibold text-white">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">{step.desc}</p>
                {i < STEPS.length - 1 && (
                  <div className="absolute -right-3 top-1/2 hidden h-px w-6 bg-linear-to-r from-white/20 to-transparent lg:block" />
                )}
              </motion.div>
            ))}
          </div>

          {/* Feature tiles */}
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Globe2, title: 'Custom domain', text: 'drytuch.com → your storefront' },
              { icon: Layers, title: 'Multi-tenant', text: 'Isolated data per business' },
              { icon: Shield, title: 'RBAC', text: 'Role-based desk access' },
              { icon: BarChart3, title: 'GST reports', text: 'Billing & compliance ready' },
            ].map(({ icon: Icon, title, text }, i) => (
              <motion.div
                key={title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.06, ease }}
                className="flex gap-3 rounded-xl border border-white/6 bg-white/3 p-4"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/20">
                  <Icon size={18} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">{title}</p>
                  <p className="mt-0.5 text-2xs text-zinc-500">{text}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Track + domain explainer */}
      <section id="track" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-20 sm:px-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, ease }}
            className="rounded-2xl border border-white/8 bg-zinc-900/60 p-6 backdrop-blur-sm sm:p-8"
          >
            <div className="flex items-center gap-2 text-emerald-400">
              <Truck size={20} />
              <h2 className="font-display text-xl font-semibold text-white">Track store order</h2>
            </div>
            <p className="mt-2 text-sm text-zinc-400">
              Order tracking lives on <strong className="text-zinc-200">your shop domain</strong> — we
              redirect you there with order number and email.
            </p>
            <form onSubmit={onTrackOrder} className="mt-5 space-y-3">
              <input
                placeholder="Shop domain (e.g. drytuch.com)"
                value={shopDomain}
                onChange={(e) => setShopDomain(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-zinc-950/60 px-4 py-3 text-sm text-white outline-hidden placeholder:text-zinc-600 focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/20"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Order #"
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                  className="rounded-xl border border-white/10 bg-zinc-950/60 px-4 py-3 text-sm text-white outline-hidden placeholder:text-zinc-600 focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/20"
                />
                <input
                  required
                  type="email"
                  placeholder="Email"
                  value={orderEmail}
                  onChange={(e) => setOrderEmail(e.target.value)}
                  className="rounded-xl border border-white/10 bg-zinc-950/60 px-4 py-3 text-sm text-white outline-hidden placeholder:text-zinc-600 focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                <Package size={16} />
                Track on shop site
              </button>
            </form>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, ease }}
            className="flex flex-col justify-between rounded-2xl border border-emerald-500/20 bg-linear-to-br from-emerald-500/10 via-zinc-900/80 to-zinc-900/80 p-6 sm:p-8"
          >
            <div>
              <div className="flex items-center gap-2 text-emerald-400">
                <Zap size={20} />
                <h2 className="font-display text-xl font-semibold text-white">Why Gumasta?</h2>
              </div>
              <ul className="mt-5 space-y-3">
                {[
                  'No *.gumasta subdomains — your brand, your domain',
                  'Mobile + MPIN for counter & field staff',
                  'Cafe KOT, salon billing, store GST in one stack',
                  'Super admin for platform operators',
                ].map((line) => (
                  <li key={line} className="flex gap-2.5 text-sm text-zinc-300">
                    <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-400" />
                    {line}
                  </li>
                ))}
              </ul>
            </div>
            <Link
              href="/login"
              className="mt-8 inline-flex w-fit items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-100"
            >
              <Sparkles size={16} />
              Advanced login page
              <ArrowRight size={14} />
            </Link>
          </motion.div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, ease }}
          className="relative overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/80 px-6 py-12 text-center sm:px-12"
        >
          <div className="pointer-events-none absolute inset-0 bg-linear-to-r from-emerald-500/10 via-transparent to-violet-500/10" aria-hidden />
          <h2 className="relative font-display text-3xl text-white sm:text-4xl">
            Ready for your desk?
          </h2>
          <p className="relative mx-auto mt-3 max-w-lg text-sm text-zinc-400">
            Sign in with mobile + MPIN or email. We open cafe, salon, store, workspace, or super admin
            — instantly.
          </p>
          <div className="relative mt-8 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => scrollTo('sign-in')}
              className="inline-flex items-center gap-2 rounded-xl bg-linear-to-r from-emerald-600 to-emerald-500 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-emerald-500/25"
            >
              <KeyRound size={16} />
              Sign in now
            </button>
            <button
              type="button"
              onClick={() => scrollTo('top')}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-6 py-3.5 text-sm font-semibold text-zinc-200 transition hover:bg-white/5"
            >
              Back to top
            </button>
          </div>
        </motion.div>
      </section>

      <footer className="border-t border-white/5 py-10 text-center">
        <p className="text-xs text-zinc-600">
          © {new Date().getFullYear()} Gumasta · Amoghnya Technologies
        </p>
        <p className="mt-1 text-2xs text-zinc-700">Multi-tenant ERP · India GST ready</p>
      </footer>
    </PlatformBackdrop>
  );
}
