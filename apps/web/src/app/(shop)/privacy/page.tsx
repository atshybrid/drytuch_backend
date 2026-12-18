import type { Metadata } from 'next';
import { InfoPage, InfoSection } from '@/components/shop/info-page';
import { serverStoreFacts } from '@/lib/store-facts-server';

export const metadata: Metadata = { title: 'Privacy policy', alternates: { canonical: '/privacy' } };

export default async function PrivacyPage() {
  const f = await serverStoreFacts();
  return (
    <InfoPage title="Privacy policy" intro={`How ${f.brand} uses the details you share with us.`}>
      <InfoSection title="What we collect">
        <p>
          Your name, phone number, email and delivery address when you place an order, and what
          you ordered. If you sign in with Google we receive your name and email.
        </p>
      </InfoSection>
      <InfoSection title="How we use it">
        <p>
          To make and deliver your order, send order and delivery updates (including on WhatsApp),
          answer your questions and handle returns. Your address and phone are shared with the
          courier or rider only to deliver the parcel.
        </p>
      </InfoSection>
      <InfoSection title="Payments">
        <p>
          Online payments are handled by our payment partner. We never see or store your card or
          UPI PIN.
        </p>
      </InfoSection>
      <InfoSection title="Cookies and measurement">
        <p>
          We use cookies from Google Analytics, Google Ads and Meta to understand which pages and
          ads help people find us. They do not tell us who you are. You can block them in your
          browser settings.
        </p>
      </InfoSection>
      <InfoSection title="Your choices">
        <p>
          We do not sell your details. To see, correct or delete what we hold about you, contact us
          {f.email ? ` at ${f.email}` : ''}.
        </p>
      </InfoSection>
    </InfoPage>
  );
}
