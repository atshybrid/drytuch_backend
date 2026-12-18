import type { Metadata } from 'next';
import Link from 'next/link';
import { fetchStoreConfig, tenantBrandLabel } from '@/lib/api/server';

export async function generateMetadata(): Promise<Metadata> {
  try {
    const store = await fetchStoreConfig();
    const brand = tenantBrandLabel(store);
    return {
      title: 'Returns & Exchanges',
      description: `Return and exchange policy for ${brand}.`,
    };
  } catch {
    return { title: 'Returns & Exchanges' };
  }
}

export default async function ReturnsPage() {
  let brand = 'Store';
  let email = '';
  let phone = '';

  try {
    const store = await fetchStoreConfig();
    brand = tenantBrandLabel(store);
    email = store.supportEmail?.trim() ?? '';
    phone = store.supportPhone?.trim() ?? '';
  } catch {
    /* use defaults */
  }

  return (
    <div className="info-page mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="font-display text-2xl text-forest sm:text-4xl">Returns &amp; Exchanges</h1>
      <p className="mt-2 text-sm text-muted">
        Last updated: {new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}
      </p>

      <div className="prose-shop mt-8 space-y-6 text-sm leading-relaxed text-forest/90">
        <section>
          <h2 className="font-display text-lg text-forest">Overview</h2>
          <p>
            At {brand}, we want you to love every handcrafted piece. If something isn&apos;t
            right, you may return or exchange eligible items within <strong>7 days</strong> of
            delivery.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg text-forest">Eligible returns</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Defective, damaged, or wrong item received</li>
            <li>Unused items in original packaging with tags intact</li>
            <li>Custom or personalized items only if damaged or incorrect</li>
          </ul>
        </section>

        <section>
          <h2 className="font-display text-lg text-forest">Non-returnable</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Items used, washed, or altered after delivery</li>
            <li>Missing original packaging or accessories</li>
            <li>Custom orders made to your specifications (unless defective)</li>
          </ul>
        </section>

        <section>
          <h2 className="font-display text-lg text-forest">Exchanges</h2>
          <p>
            Exchanges are accepted within 7 days for the same product (different variant) or
            another item of equal or higher value. Contact us before sending anything back.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg text-forest">How to return</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>
              Email us at{' '}
              {email ? (
                <a href={`mailto:${email}`} className="text-forest underline">
                  {email}
                </a>
              ) : (
                'our support email'
              )}{' '}
              or WhatsApp {phone || 'our support number'} with your order number and photos (if
              damaged).
            </li>
            <li>We will confirm eligibility and share return instructions.</li>
            <li>Ship the item back in secure packaging within 3 days of approval.</li>
            <li>
              Refunds are processed within <strong>7–10 business days</strong> after we receive
              and inspect the return.
            </li>
          </ol>
        </section>

        <section>
          <h2 className="font-display text-lg text-forest">Return shipping</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              <strong>Defective / wrong item:</strong> we cover return shipping (reverse pickup
              where available).
            </li>
            <li>
              <strong>Change of mind:</strong> return shipping is paid by the customer.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="font-display text-lg text-forest">Refunds</h2>
          <p>
            Approved refunds are credited to your original payment method. Cash on Delivery orders
            are refunded via UPI or bank transfer.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg text-forest">Contact</h2>
          <p>
            {email && (
              <>
                Email:{' '}
                <a href={`mailto:${email}`} className="text-forest underline">
                  {email}
                </a>
                <br />
              </>
            )}
            {phone && <>Phone / WhatsApp: {phone}</>}
          </p>
        </section>
      </div>

      <p className="mt-10 text-sm text-muted">
        <Link href="/track" className="text-forest underline">
          Track your order
        </Link>
      </p>
    </div>
  );
}
