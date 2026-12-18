import Script from 'next/script';

const GA_ID_RE = /^G-[A-Z0-9]+$/i;

export function GoogleAnalytics({ gaId }: { gaId: string | null | undefined }) {
  const id = gaId?.trim();
  if (!id || !GA_ID_RE.test(id)) return null;

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${id}`}
        strategy="afterInteractive"
      />
      <Script id={`ga4-${id}`} strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', '${id}');
        `}
      </Script>
    </>
  );
}
