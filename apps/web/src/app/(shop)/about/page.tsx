import type { Metadata } from 'next';
import { InfoPage, InfoSection } from '@/components/shop/info-page';
import { serverStoreFacts } from '@/lib/store-facts-server';

export async function generateMetadata(): Promise<Metadata> {
  const f = await serverStoreFacts();
  return {
    title: 'About us',
    description: `${f.brand} makes handmade pipe cleaner and crochet flower bouquets that never wilt${f.city ? `, in ${f.city}` : ''}.`,
    alternates: { canonical: '/about' },
  };
}

export default async function AboutPage() {
  const f = await serverStoreFacts();
  return (
    <InfoPage
      title={`About ${f.brand}`}
      intro="Flowers that stay. Made by hand, one stem at a time."
    >
      <InfoSection title="What we make">
        <p>
          We bend soft pipe cleaner (chenille) wire and crochet yarn into roses, tulips, lilies and
          sunflowers, then wrap them into bouquets. Every stem is shaped by hand, so no two
          bouquets are exactly alike.
        </p>
      </InfoSection>
      <InfoSection title="Why flowers that never wilt">
        <p>
          A fresh bouquet is beautiful for a week. Ours stay on a desk, a shelf or a bedside table
          for years, with no water and no pollen. The gift keeps saying what you meant long after
          the day itself.
        </p>
      </InfoSection>
      <InfoSection title="Where we are">
        <p>
          Our studio is in {f.address ?? 'India'}.
          {f.sameDay ? ` In ${f.city ?? 'our city'} we deliver the same day; ` : ' '}
          everywhere else in India, a courier brings your bouquet in {f.india.days} days.
        </p>
      </InfoSection>
    </InfoPage>
  );
}
