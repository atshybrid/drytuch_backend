/** GST state code helpers for web forms (mirrors @gumasta/common). */

const STATE_ALIASES: Record<string, string> = {
  'andhra pradesh': '37',
  'telangana': '36',
  'maharashtra': '27',
  'karnataka': '29',
  'tamil nadu': '33',
  'kerala': '32',
  'delhi': '07',
  'uttar pradesh': '09',
  'west bengal': '19',
  'gujarat': '24',
  'rajasthan': '08',
  'punjab': '03',
  'haryana': '06',
  'bihar': '10',
  'odisha': '21',
  'orissa': '21',
  'madhya pradesh': '23',
  'jharkhand': '20',
  'chhattisgarh': '22',
  'assam': '18',
  'himachal pradesh': '02',
  'uttarakhand': '05',
  'goa': '30',
  'puducherry': '34',
  'pondicherry': '34',
};

export function stateCodeFromGstin(gstin?: string | null): string | null {
  const g = gstin?.trim().toUpperCase();
  return g && g.length >= 2 ? g.slice(0, 2) : null;
}

export function stateNameToCode(stateName?: string | null): string | null {
  if (!stateName?.trim()) return null;
  const key = stateName.trim().toLowerCase();
  return STATE_ALIASES[key] ?? null;
}
