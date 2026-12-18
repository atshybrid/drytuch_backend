import Script from 'next/script';
import { VisitAttributionCapture } from '@/components/shop/visit-attribution-capture';

const GA_ID_RE = /^G-[A-Z0-9]+$/i;
const ADS_ID_RE = /^AW-\d+$/i;
const LABEL_RE = /^[A-Za-z0-9_-]+$/;

/** GA4 + Google Ads tag (one gtag.js), and the visit-source capture used for order attribution. */
export function GoogleAnalytics({
  gaId,
  adsId,
  adsPurchaseLabel,
}: {
  gaId: string | null | undefined;
  adsId?: string | null;
  adsPurchaseLabel?: string | null;
}) {
  const ga = gaId?.trim() && GA_ID_RE.test(gaId.trim()) ? gaId.trim() : '';
  const ads = adsId?.trim() && ADS_ID_RE.test(adsId.trim()) ? adsId.trim().toUpperCase() : '';
  const label = adsPurchaseLabel?.trim() && LABEL_RE.test(adsPurchaseLabel.trim()) ? adsPurchaseLabel.trim() : '';
  const first = ga || ads;
  if (!first) return <VisitAttributionCapture />;

  return (
    <>
      <VisitAttributionCapture />
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${first}`} strategy="afterInteractive" />
      <Script id={`gtag-${first}`} strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          window.gtag = gtag;
          gtag('js', new Date());
          ${ga ? `gtag('config', '${ga}');` : ''}
          ${ads ? `gtag('config', '${ads}');` : ''}
          ${ads && label ? `window.__gumastaAdsSendTo = '${ads}/${label}';` : ''}
        `}
      </Script>
    </>
  );
}
