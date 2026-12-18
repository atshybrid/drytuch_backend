/** Read Meta browser cookies for CAPI deduplication (pass with order create). */
export function getMetaAttributionCookies(): { metaFbc?: string; metaFbp?: string } {
  if (typeof document === 'undefined') return {};

  const readCookie = (name: string) => {
    const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
    return match?.[1] ? decodeURIComponent(match[1]) : undefined;
  };

  let fbp = readCookie('_fbp');
  let fbc = readCookie('_fbc');

  if (!fbc && typeof window !== 'undefined') {
    const fbclid = new URLSearchParams(window.location.search).get('fbclid');
    if (fbclid) {
      fbc = `fb.1.${Date.now()}.${fbclid}`;
    }
  }

  return {
    ...(fbc ? { metaFbc: fbc } : {}),
    ...(fbp ? { metaFbp: fbp } : {}),
  };
}

export function metaPurchaseEventId(orderId: string): string {
  return `purchase_${orderId}`;
}
