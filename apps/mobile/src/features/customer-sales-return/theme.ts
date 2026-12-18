import { formatInr } from '../../lib/format';

export const B = {
  bg: '#F1F5F0',
  surface: '#FFFFFF',
  ink: '#11261A',
  muted: '#6B7F70',
  line: '#E1E8DE',
  green: '#2E5E3E',
  greenDark: '#1B4128',
  greenSoft: '#E4EFE6',
  onGreen: '#FFFFFF',
  amber: '#B7791F',
  amberSoft: '#FDF1D3',
  track: '#E6EDE4',
  slate: '#5B7C99',
  red: '#C23B2E',
  redSoft: '#FBE6E3',
};

export const tabular = { fontVariant: ['tabular-nums'] as ['tabular-nums'] };
export const inr = (n: number) => formatInr(n);
