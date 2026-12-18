'use client';

import Script from 'next/script';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { flushMetaPixelQueue, trackMetaPageView } from '@/lib/meta-pixel-events';

const PIXEL_ID_RE = /^\d{10,20}$/;
/** Ads campaign dataset — never init the retired Nish Crafts Website pixel. */
const NISHCRAFTS_ADS_PIXEL = '1616560050078753';
const NISHCRAFTS_LEGACY_PIXEL = '1405728174822133';

function resolveMetaPixelId(raw: string | null | undefined) {
  const id = raw?.trim() || '';
  if (id === NISHCRAFTS_LEGACY_PIXEL) return NISHCRAFTS_ADS_PIXEL;
  return id;
}

export function MetaPixel({ pixelId }: { pixelId: string | null | undefined }) {
  const id = resolveMetaPixelId(pixelId);
  if (!id || !PIXEL_ID_RE.test(id)) return null;

  return (
    <>
      <Script id={`meta-pixel-${id}`} strategy="afterInteractive" onLoad={flushMetaPixelQueue}>
        {`
          !function(f,b,e,v,n,t,s)
          {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
          n.callMethod.apply(n,arguments):n.queue.push(arguments)};
          if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
          n.queue=[];t=b.createElement(e);t.async=!0;
          t.src=v;s=b.getElementsByTagName(e)[0];
          s.parentNode.insertBefore(t,s)}(window, document,'script',
          'https://connect.facebook.net/en_US/fbevents.js');
          fbq('set', 'autoConfig', false, '${id}');
          fbq('init', '${id}');
          window.__gumastaMetaPixelId = '${id}';
          fbq('track', 'PageView');
        `}
      </Script>
      <MetaPixelPageView />
      <noscript>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          height="1"
          width="1"
          style={{ display: 'none' }}
          src={`https://www.facebook.com/tr?id=${id}&ev=PageView&noscript=1`}
          alt=""
        />
      </noscript>
    </>
  );
}

/** PageView on client-side route changes — initial load handled by pixel script. */
function MetaPixelPageView() {
  const pathname = usePathname();
  const isFirst = useRef(true);

  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      return;
    }
    trackMetaPageView();
  }, [pathname]);

  return null;
}
