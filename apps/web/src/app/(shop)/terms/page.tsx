import type { Metadata } from 'next';
import Link from 'next/link';
import { InfoPage, InfoSection } from '@/components/shop/info-page';
import { serverStoreFacts } from '@/lib/store-facts-server';

export const metadata: Metadata = { title: 'Terms of sale', alternates: { canonical: '/terms' } };

export default async function TermsPage() {
  const f = await serverStoreFacts();
  return (
    <InfoPage title="Terms of sale" intro={`The simple rules for buying from ${f.brand}.`}>
      <InfoSection title="Handmade pieces">
        <p>
          Every bouquet is made by hand, so small differences in shape and shade from the photos
          are normal and are not a defect. Colours can look slightly different on each screen.
        </p>
      </InfoSection>
      <InfoSection title="Prices and payment">
        <p>
          Prices are in Indian rupees and include GST where it applies. The delivery charge is
          shown at checkout before you pay.
        </p>
      </InfoSection>
      <InfoSection title="Cancelling an order">
        <p>
          You can cancel before your order is packed by contacting us. Custom bouquets cannot be
          cancelled once we start making them.
        </p>
      </InfoSection>
      <InfoSection title="Delivery, returns and refunds">
        <p>
          See <Link href="/shipping" className="info-link">Shipping &amp; delivery</Link> and{' '}
          <Link href="/returns" className="info-link">Returns &amp; refunds</Link>.
        </p>
      </InfoSection>
      <InfoSection title="Contact">
        <p>
          {f.brand}
          {f.address ? `, ${f.address}` : ''}
          {f.email ? `. Email ${f.email}` : ''}
          {f.phone ? `, phone ${f.phone}` : ''}.
        </p>
      </InfoSection>
    </InfoPage>
  );
}
