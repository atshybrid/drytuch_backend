import Link from 'next/link';

/** Shared shell for policy / info pages. `.info-page` clears fixed app bars (see globals.css). */
export function InfoPage({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="info-page mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="info-title">{title}</h1>
      {intro ? <p className="info-intro">{intro}</p> : null}
      <div className="info-body mt-8 space-y-7 text-[0.95rem] leading-relaxed">{children}</div>
      <p className="mt-10 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <Link href="/products" className="info-link">Shop bouquets</Link>
        <Link href="/track" className="info-link">Track your order</Link>
        <Link href="/contact" className="info-link">Contact us</Link>
      </p>
    </div>
  );
}

export function InfoSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="info-h2">{title}</h2>
      <div className="mt-2 space-y-2">{children}</div>
    </section>
  );
}
