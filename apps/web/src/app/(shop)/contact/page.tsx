import type { Metadata } from 'next';
import { InfoPage, InfoSection } from '@/components/shop/info-page';
import { serverStoreFacts } from '@/lib/store-facts-server';

export async function generateMetadata(): Promise<Metadata> {
  const f = await serverStoreFacts();
  return {
    title: 'Contact us',
    description: `Reach ${f.brand} on WhatsApp, phone or email for orders, custom bouquets and delivery questions.`,
    alternates: { canonical: '/contact' },
  };
}

export default async function ContactPage() {
  const f = await serverStoreFacts();
  return (
    <InfoPage title="Contact us" intro="Questions about an order, a custom bouquet or delivery? We reply fastest on WhatsApp.">
      <InfoSection title="Reach us">
        <ul className="space-y-2">
          {f.whatsapp ? (
            <li>
              WhatsApp:{' '}
              <a className="info-link" href={`https://wa.me/${f.whatsapp}`} target="_blank" rel="noopener noreferrer">
                Chat with us
              </a>
            </li>
          ) : null}
          {f.phone ? (
            <li>
              Phone: <a className="info-link" href={`tel:${f.phone.replace(/\s/g, '')}`}>{f.phone}</a>
            </li>
          ) : null}
          {f.email ? (
            <li>
              Email: <a className="info-link" href={`mailto:${f.email}`}>{f.email}</a>
            </li>
          ) : null}
          {f.address ? <li>Studio: {f.address}</li> : null}
        </ul>
      </InfoSection>
      <InfoSection title="About an existing order">
        <p>
          Keep the order number from your confirmation handy. You can also check the status
          yourself on the Track order page.
        </p>
      </InfoSection>
    </InfoPage>
  );
}
