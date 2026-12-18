/** Map chip keys to GSTR-1 ?from=&to= (IST calendar dates, en-CA). */
export function gstRangeForKey(key: string, now = new Date()): { from: string; to: string; label: string } {
  const ist = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const y = ist.getFullYear();
  const m = ist.getMonth();

  const fmt = (d: Date) =>
    d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

  if (key === 'nov' || key === 'cur') {
    const from = new Date(y, m, 1);
    return { from: fmt(from), to: fmt(ist), label: ist.toLocaleString('en-IN', { month: 'short', year: 'numeric' }) };
  }
  if (key === 'oct' || key === 'prev') {
    const from = new Date(y, m - 1, 1);
    const to = new Date(y, m, 0);
    return {
      from: fmt(from),
      to: fmt(to),
      label: from.toLocaleString('en-IN', { month: 'short', year: 'numeric' }),
    };
  }
  if (key === 'q2') {
    const from = new Date(y, m - 2, 1);
    return { from: fmt(from), to: fmt(ist), label: 'Last 3 months' };
  }
  const fyStart = m >= 3 ? new Date(y, 3, 1) : new Date(y - 1, 3, 1);
  return { from: fmt(fyStart), to: fmt(ist), label: 'FY to date' };
}

export type GstSummaryView = {
  taxable: number;
  outputTax: number;
  igst: number;
  cgstSgst: number;
  invoiceCount: number;
  rates: { rate: string; taxable: number; tax: number }[];
  placeRows: { label: string; amount: number }[];
};

export function mapGstr1Response(raw: Record<string, unknown>): GstSummaryView {
  const summary = (raw.summary as Record<string, number>) ?? {};
  const taxable = Number(summary.taxable ?? 0);
  const outputTax =
    Number(summary.outputTax ?? 0) ||
    Number(summary.cgst ?? 0) + Number(summary.sgst ?? 0) + Number(summary.igst ?? 0);
  const igst = Number(summary.igst ?? 0);
  const cgst = Number(summary.cgst ?? 0);
  const sgst = Number(summary.sgst ?? 0);
  return {
    taxable,
    outputTax,
    igst,
    cgstSgst: cgst + sgst,
    invoiceCount: Number(summary.invoiceCount ?? 0),
    rates: [{ rate: 'Blended', taxable, tax: outputTax }],
    placeRows: [],
  };
}
