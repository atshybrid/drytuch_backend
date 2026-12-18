/** Fallback SVG product art from reference/hexbee/hexbee-store.html */
export type HexBeeArtKind = 'honey' | 'ghee' | 'oil';

export function hexbeeProductArt(kind: HexBeeArtKind, color?: string): string {
  const c = color ?? (kind === 'honey' ? '#E89A10' : kind === 'ghee' ? '#F2CD5C' : '#D9A520');
  if (kind === 'honey') {
    return `<svg viewBox="0 0 100 120"><rect x="24" y="14" width="52" height="12" rx="4" fill="#6B3F1D"/><path d="M20 30h60q6 0 6 6v58q0 14-14 14H28q-14 0-14-14V36q0-6 6-6z" fill="${c}"/><path d="M50 52l12 7v14l-12 7-12-7V59z" fill="#3A2210"/><path d="M22 40q-2 20 0 46" stroke="#fff" stroke-width="4" opacity=".45" stroke-linecap="round"/></svg>`;
  }
  if (kind === 'ghee') {
    return `<svg viewBox="0 0 100 120"><rect x="18" y="20" width="64" height="14" rx="5" fill="#B7472A"/><rect x="16" y="34" width="68" height="74" rx="10" fill="${c}"/><g fill="#E3A51C" opacity=".6"><circle cx="30" cy="44" r="1.5"/><circle cx="66" cy="96" r="1.5"/><circle cx="72" cy="46" r="1.3"/></g><rect x="16" y="56" width="68" height="28" fill="#FFF7E0"/><text x="50" y="75" text-anchor="middle" font-family="Manrope" font-weight="800" font-size="11" fill="#6B3F1D">GHEE</text></svg>`;
  }
  return `<svg viewBox="0 0 100 120"><rect x="42" y="4" width="16" height="12" rx="3" fill="#4E7A2A"/><path d="M42 16h16v12q14 6 14 20v58q0 8-8 8H36q-8 0-8-8V48q0-14 14-20z" fill="${c}"/><rect x="28" y="62" width="44" height="26" fill="#FFF7E0"/><path d="M50 68q8 6 0 14-8-8 0-14z" fill="#4E7A2A"/></svg>`;
}

export function hexbeeLogoSvg(): string {
  return `<svg viewBox="0 0 40 40"><path d="M20 2l16 9v18l-16 9-16-9V11z" fill="#F4A916"/><path d="M20 10l8 4.5v9L20 28l-8-4.5v-9z" fill="#3A2210"/></svg>`;
}
