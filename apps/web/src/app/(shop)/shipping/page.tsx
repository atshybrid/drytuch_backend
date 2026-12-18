import type { Metadata } from 'next';
import { InfoPage, InfoSection } from '@/components/shop/info-page';
import { serverStoreFacts } from '@/lib/store-facts-server';

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

export async function generateMetadata(): Promise<Metadata> {
  const f = await serverStoreFacts();
  return {
    title: 'Shipping & delivery',
    description: `${f.sameDay ? `Same-day delivery${f.city ? ` in ${f.city}` : ''} and ` : ''}delivery all over India from ${f.brand}.`,
    alternates: { canonical: '/shipping' },
  };
}

export default async function ShippingPage() {
  const f = await serverStoreFacts();
  return (
    <InfoPage title="Shipping & delivery" intro="Every bouquet is boxed so the petals keep their shape on the way.">
      {f.sameDay ? (
        <InfoSection title={`Same-day delivery${f.city ? ` in ${f.city}` : ''}`}>
          <p>
            Order before {f.sameDay.cutoff} and pick Same-day at checkout. {f.sameDay.eta}.
            {f.sameDay.fee != null ? ` It costs ${inr(f.sameDay.fee)} and is paid online.` : ''} Orders placed after{' '}
            {f.sameDay.cutoff} go out the next day. Checkout tells you if your address is inside our same-day area.
          </p>
        </InfoSection>
      ) : null}
      <InfoSection title="Delivery across India">
        <p>
          We ship to almost every pincode in India with a tracked courier. Most orders arrive in{' '}
          {f.india.days} days after dispatch; remote areas can take a little longer.
        </p>
        <p>
          The delivery charge depends on the parcel weight and your pincode
          {f.india.fee > 0 ? `, starting at ${inr(f.india.fee)}` : ''}.
          {f.india.freeAbove > 0 ? ` Orders above ${inr(f.india.freeAbove)} ship free.` : ''} You see the exact
          amount at checkout before you pay.
        </p>
      </InfoSection>
      <InfoSection title="Payment">
        <p>
          UPI, cards and net banking are accepted.
          {f.india.cod ? ' Cash on delivery is available for courier orders.' : ''}
        </p>
      </InfoSection>
      <InfoSection title="Tracking">
        <p>
          Once your order is packed you get a tracking link. You can also check the status any
          time on the Track order page with your order number and email.
        </p>
      </InfoSection>
    </InfoPage>
  );
}
