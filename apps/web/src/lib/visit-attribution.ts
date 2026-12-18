/**
 * Remembers where a shopper came from (ad click, campaign link, search, social) so the order
 * can be credited to it. Paid/campaign clicks win for 30 days; otherwise the first external
 * referrer of a visit is kept. Stored in localStorage only — nothing personal.
 */
export type VisitAttribution = {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  gclid?: string;
  landingPage?: string;
  referrer?: string;
};

const KEY = 'gm_visit_attr_v1';
const TTL_MS = 30 * 24 * 60 * 60 * 1000;

type Stored = VisitAttribution & { at: number; campaign: boolean };

function read(): Stored | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Stored;
    return Date.now() - v.at > TTL_MS ? null : v;
  } catch {
    return null;
  }
}

const cut = (v: string | null | undefined, n: number) => (v ? v.trim().slice(0, n) || undefined : undefined);

/** Call once per page load on the storefront. */
export function captureVisitAttribution() {
  if (typeof window === 'undefined') return;
  const q = new URLSearchParams(window.location.search);
  const gclid = q.get('gclid') || q.get('gbraid') || q.get('wbraid');
  const fbclid = q.get('fbclid');
  const utmSource = q.get('utm_source');
  let externalRef = '';
  try {
    if (document.referrer && new URL(document.referrer).host !== window.location.host) {
      externalRef = document.referrer;
    }
  } catch {
    /* bad referrer */
  }

  const isCampaign = Boolean(utmSource || gclid || fbclid);
  const prev = read();
  // A plain visit or a new referrer must not overwrite a recent ad/campaign click.
  if (!isCampaign && prev && (prev.campaign || !externalRef)) return;

  const next: Stored = {
    at: Date.now(),
    campaign: isCampaign,
    utmSource: cut(utmSource || (gclid ? 'google' : fbclid ? 'facebook' : undefined), 100),
    utmMedium: cut(q.get('utm_medium') || (gclid ? 'cpc' : undefined), 100),
    utmCampaign: cut(q.get('utm_campaign'), 150),
    utmContent: cut(q.get('utm_content'), 150),
    utmTerm: cut(q.get('utm_term'), 150),
    gclid: cut(gclid, 255),
    landingPage: cut(window.location.pathname + (q.toString() ? `?${q}` : ''), 500),
    referrer: cut(externalRef, 500),
  };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private mode */
  }
}

/** Fields to send with the order (empty object when nothing is known). */
export function getVisitAttribution(): VisitAttribution {
  if (typeof window === 'undefined') return {};
  const v = read();
  if (!v) return {};
  const { at: _at, campaign: _c, ...rest } = v;
  return Object.fromEntries(Object.entries(rest).filter(([, x]) => x)) as VisitAttribution;
}
