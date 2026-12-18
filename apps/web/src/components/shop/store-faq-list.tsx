import type { FaqItem } from '@/lib/store-facts';

/** Native <details> accordion: works without JavaScript and on server-rendered pages. */
export function StoreFaqList({ items, className }: { items: FaqItem[]; className?: string }) {
  return (
    <div className={className ?? 'store-faq'}>
      {items.map((f) => (
        <details key={f.id} className="store-faq-item" id={`faq-${f.id}`}>
          <summary>{f.q}</summary>
          <p>{f.a}</p>
        </details>
      ))}
    </div>
  );
}
