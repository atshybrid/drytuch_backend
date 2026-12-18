import { slugCodeToken } from './mfg-entity-code.util';

/** Visible ID on card: `{org}-{site}-{seq}` — not the internal EMP-* login code. */
export function formatIdCardDisplayNumber(opts: {
  employeeCode: string;
  legalEntityName?: string;
  companyName?: string;
  branchCode?: string;
  workPlacement?: string;
}): string {
  const org = slugCodeToken(opts.legalEntityName || opts.companyName || 'CO', 8);
  let site = opts.branchCode?.trim() ? slugCodeToken(opts.branchCode, 12) : '';
  if (!site) {
    if (opts.workPlacement === 'PLANT') site = 'FACTORY';
    else if (opts.workPlacement === 'FIELD') site = 'FIELD';
    else site = 'HQ';
  }

  const raw = opts.employeeCode.trim();
  const parts = raw.split('-').filter(Boolean);
  let seq = parts.length ? parts[parts.length - 1]! : raw;

  const trailingDigits = raw.match(/(\d{2,8})$/);
  if (trailingDigits) {
    const n = trailingDigits[1]!;
    seq = n.length >= 4 ? n : n.padStart(4, '0');
  } else if (/^\d+$/.test(seq)) {
    seq = seq.padStart(4, '0');
  }

  return `${org}-${site}-${seq}`.replace(/-+/g, '-').slice(0, 32);
}
