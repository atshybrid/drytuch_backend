'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Facebook, Instagram, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { storeApi } from '@/lib/api/store';
import { storeFacts } from '@/lib/store-facts';
import { flowerPages } from '@/lib/flower-pages';
import { ChenilleFlower } from '@/components/shop/bloom/chenille-stem';

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** Site footer for the Bloom skin, on every page except checkout. */
export function BloomFooter() {
  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: storeApi.categories,
  });
  const f = storeFacts(store);
  const cats = categories.filter((c) => (c._count?.products ?? 0) > 0).slice(0, 5);

  return (
    <footer className="bloom-skin bloom-footer mt-16">
      <div className="mx-auto max-w-6xl px-4 pb-28 pt-10 md:px-8 md:pb-10">
        <div className="grid gap-8 md:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
          <div>
            <p className="flex items-center gap-2">
              <ChenilleFlower className="h-8 w-8" />
              <span className="bloom-display text-[1.5rem] leading-none">{f.brand}</span>
            </p>
            <p className="mt-3 max-w-[32ch] text-sm text-[var(--bloom-muted)]">
              Flowers made by hand from soft pipe cleaner, one stem at a time. They never wilt, so
              the gift stays.
            </p>
            <ul className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
              {f.sameDay ? (
                <li className="bloom-foot-pill">Same-day{f.city ? ` in ${f.city}` : ''}</li>
              ) : null}
              <li className="bloom-foot-pill">All-India delivery</li>
              {f.india.cod ? <li className="bloom-foot-pill">Cash on delivery</li> : null}
              {f.india.freeAbove > 0 ? (
                <li className="bloom-foot-pill">Free above {inr(f.india.freeAbove)}</li>
              ) : null}
            </ul>
          </div>

          <FootCol title="Shop">
            <FootLink href="/products">All bouquets</FootLink>
            {flowerPages(f, null).map((fp) => (
              <FootLink key={fp.slug} href={`/flowers/${fp.slug}`}>
                {fp.slug === 'forever-flowers' ? 'Forever flowers' : `Flower delivery${f.city ? ` in ${f.city}` : ''}`}
              </FootLink>
            ))}
            {cats.map((c) => (
              <FootLink key={c.slug} href={`/products?category=${c.slug}`}>
                {c.name}
              </FootLink>
            ))}
          </FootCol>

          <FootCol title="Help">
            <FootLink href="/track">Track your order</FootLink>
            <FootLink href="/shipping">Shipping &amp; delivery</FootLink>
            <FootLink href="/returns">Returns &amp; refunds</FootLink>
            <FootLink href="/faq">FAQ</FootLink>
            <FootLink href="/contact">Contact us</FootLink>
          </FootCol>

          <FootCol title="Talk to us">
            {f.whatsapp ? (
              <FootLink href={`https://wa.me/${f.whatsapp}`} external icon={<MessageCircle size={15} />}>
                WhatsApp
              </FootLink>
            ) : null}
            {f.phone ? (
              <FootLink href={`tel:${f.phone.replace(/\s/g, '')}`} icon={<Phone size={15} />}>
                {f.phone}
              </FootLink>
            ) : null}
            {f.email ? (
              <FootLink href={`mailto:${f.email}`} icon={<Mail size={15} />}>
                {f.email}
              </FootLink>
            ) : null}
            {f.address ? (
              <li className="flex items-start gap-2 text-sm text-[var(--bloom-muted)]">
                <MapPin size={15} className="mt-0.5 shrink-0" aria-hidden />
                {f.address}
              </li>
            ) : null}
            <li className="mt-1 flex gap-2">
              {f.instagram ? (
                <a href={f.instagram} target="_blank" rel="noopener noreferrer" className="bloom-icon-btn" aria-label="Instagram">
                  <Instagram size={18} />
                </a>
              ) : null}
              {f.facebook ? (
                <a href={f.facebook} target="_blank" rel="noopener noreferrer" className="bloom-icon-btn" aria-label="Facebook">
                  <Facebook size={18} />
                </a>
              ) : null}
            </li>
          </FootCol>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-[var(--bloom-line)] pt-5 text-xs text-[var(--bloom-muted)] md:flex-row md:items-center md:justify-between">
          <p>
            © {new Date().getFullYear()} {f.brand}. Handmade in {f.city ?? 'India'}.
          </p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            <li>
              <Link href="/about" className="hover:text-[var(--bloom-ink)]">About</Link>
            </li>
            <li>
              <Link href="/privacy" className="hover:text-[var(--bloom-ink)]">Privacy</Link>
            </li>
            <li>
              <Link href="/terms" className="hover:text-[var(--bloom-ink)]">Terms</Link>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}

function FootCol({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-sm font-semibold">{title}</p>
      <ul className="mt-3 space-y-2">{children}</ul>
    </div>
  );
}

function FootLink({
  href,
  children,
  external,
  icon,
}: {
  href: string;
  children: React.ReactNode;
  external?: boolean;
  icon?: React.ReactNode;
}) {
  const cls = 'inline-flex items-center gap-2 text-sm text-[var(--bloom-muted)] hover:text-[var(--bloom-ink)]';
  return (
    <li>
      {external || /^(mailto|tel):/.test(href) ? (
        <a href={href} className={cls} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
          {icon}
          {children}
        </a>
      ) : (
        <Link href={href} className={cls}>
          {icon}
          {children}
        </Link>
      )}
    </li>
  );
}
