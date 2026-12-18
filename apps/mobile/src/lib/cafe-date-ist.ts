export function todayIst(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export function monthRangeIst(): { from: string; to: string } {
  const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const from = new Date(d.getFullYear(), d.getMonth(), 1).toLocaleDateString('en-CA', {
    timeZone: 'Asia/Kolkata',
  });
  const to = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return { from, to };
}

export function daysAgoIst(days: number): string {
  const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  d.setDate(d.getDate() - days);
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}
