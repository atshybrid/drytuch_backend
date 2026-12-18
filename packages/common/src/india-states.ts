/** Indian states / UTs — GST state codes (first 2 digits of GSTIN). */
export const INDIAN_STATES: Array<{ code: string; name: string }> = [
  { code: '01', name: 'Jammu and Kashmir' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' },
  { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' },
  { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu' },
  { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' },
  { code: '35', name: 'Andaman and Nicobar Islands' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '38', name: 'Ladakh' },
];

const NAME_TO_CODE = new Map(
  INDIAN_STATES.flatMap((s) => [
    [s.name.toLowerCase(), s.code],
    [s.name.toLowerCase().replace(/\s+/g, ''), s.code],
  ]),
);

/** Extra aliases from India Post API spellings. */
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
  return STATE_ALIASES[key] ?? NAME_TO_CODE.get(key) ?? NAME_TO_CODE.get(key.replace(/\s+/g, '')) ?? null;
}

export function stateCodeToName(code?: string | null): string | null {
  if (!code?.trim()) return null;
  const c = code.trim().padStart(2, '0').slice(-2);
  return INDIAN_STATES.find((s) => s.code === c)?.name ?? null;
}
