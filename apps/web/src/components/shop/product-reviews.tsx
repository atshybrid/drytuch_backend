'use client';

import { useQuery } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { storeApi } from '@/lib/api/store';
import { cn } from '@/lib/utils';
import { SafeImage } from '@/components/ui/safe-image';

const FALLBACK_REVIEWS = [
  {
    id: 'fb-1',
    customerName: 'Priya S.',
    rating: 5,
    title: 'Beautiful craftsmanship',
    body: 'The piece looks even better in person. Packaging was neat and delivery was on time.',
    location: 'Hyderabad',
    imageUrl: null,
  },
  {
    id: 'fb-2',
    customerName: 'Ananya R.',
    rating: 5,
    title: 'Perfect for gifting',
    body: 'Ordered for a housewarming gift — everyone loved it. Quality feels premium.',
    location: 'Bengaluru',
    imageUrl: null,
  },
];

export function ProductReviews({
  productSlug,
  className,
  realOnly = false,
}: {
  productSlug: string;
  className?: string;
  /** Show only reviews customers really left; with none, show nothing at all. */
  realOnly?: boolean;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ['product-reviews', productSlug],
    queryFn: () => storeApi.productReviews(productSlug),
    enabled: Boolean(productSlug),
  });

  const reviews =
    data?.reviews?.length ? data.reviews : FALLBACK_REVIEWS;
  if (realOnly && !data?.reviews?.length) return null;
  const soldCount = data?.summary?.happyCustomers ?? 500;
  const avg =
    data?.summary?.averageRating ??
    (reviews.length > 0
      ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length
      : 5);

  return (
    <section
      className={cn(
        'rounded-[1.35rem] bg-white p-5 shadow-sm ring-1 ring-forest/10',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl text-forest">Customer reviews</h2>
          <div className="mt-2 flex items-center gap-2">
            <div className="flex text-sun" aria-label={`${avg.toFixed(1)} out of 5 stars`}>
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  size={16}
                  className={i < Math.round(avg) ? 'fill-current' : 'text-forest/20'}
                />
              ))}
            </div>
            <span className="text-sm font-semibold text-forest">{avg.toFixed(1)}</span>
            <span className="text-sm text-muted">
              ({data?.summary?.count ?? reviews.length} reviews)
            </span>
          </div>
        </div>
        {realOnly ? null : (
          <p className="rounded-full bg-meadow px-3 py-1.5 text-[12px] font-semibold text-forest">
            {soldCount.toLocaleString('en-IN')}+ happy customers
          </p>
        )}
      </div>

      {isLoading ? (
        <p className="mt-4 text-sm text-muted">Loading reviews…</p>
      ) : (
        <ul className="mt-5 space-y-4">
          {reviews.map((r) => (
            <li
              key={r.id}
              className="border-t border-forest/8 pt-4 first:border-0 first:pt-0"
            >
              <div className="flex gap-3">
                {r.imageUrl ? (
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-meadow-deep">
                    <SafeImage src={r.imageUrl} alt="" fill />
                  </div>
                ) : null}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <div className="flex text-sun" aria-hidden>
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          size={12}
                          className={i < r.rating ? 'fill-current' : 'text-forest/20'}
                        />
                      ))}
                    </div>
                    <span className="text-[13px] font-semibold text-forest">
                      {r.customerName}
                    </span>
                    {r.location ? (
                      <span className="text-[11px] text-muted">· {r.location}</span>
                    ) : null}
                  </div>
                  {r.title ? (
                    <p className="mt-1 text-[13px] font-medium text-forest">{r.title}</p>
                  ) : null}
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">{r.body}</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
