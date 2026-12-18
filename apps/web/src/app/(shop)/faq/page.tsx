import type { Metadata } from 'next';
import { InfoPage } from '@/components/shop/info-page';
import { StoreFaqList } from '@/components/shop/store-faq-list';
import { serverStoreFacts } from '@/lib/store-facts-server';
import { storeFaq } from '@/lib/store-facts';

export async function generateMetadata(): Promise<Metadata> {
  const f = await serverStoreFacts();
  return {
    title: 'Frequently asked questions',
    description: `Delivery, care, payment and returns for ${f.brand} handmade flower bouquets.`,
    alternates: { canonical: '/faq' },
  };
}

export default async function FaqPage() {
  const f = await serverStoreFacts();
  const items = storeFaq(f);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((i) => ({
      '@type': 'Question',
      name: i.q,
      acceptedAnswer: { '@type': 'Answer', text: i.a },
    })),
  };
  return (
    <InfoPage title="Questions, answered" intro="Still unsure? Tap the help button at the bottom of the page.">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <StoreFaqList items={items} />
    </InfoPage>
  );
}
