// White + green. amber = needs action (not checked in), grey = locked. No other colors.
export const B = { bg: '#F1F5F0', surface: '#FFFFFF', ink: '#11261A', muted: '#6B7F70', line: '#E1E8DE', green: '#2E5E3E', greenDark: '#1B4128', greenSoft: '#E4EFE6', onGreen: '#FFFFFF', amber: '#B7791F', amberSoft: '#FDF1D3', track: '#E6EDE4', live: '#7FE0A6', copper: '#B9793A', slate: '#5B7C99', red: '#C23B2E', redSoft: '#FBE6E3' };
export const TARGET_RING = { size: 118, stroke: 11 };
export const tabular = { fontVariant: ['tabular-nums'] as ['tabular-nums'] };
export const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
