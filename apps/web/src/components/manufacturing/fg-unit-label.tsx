'use client';

export const FG_UNIT_LABEL_PRINT_STYLE = `
@page {
  size: 50mm 25mm;
  margin: 0;
}
@media print {
  html, body {
    width: 50mm;
    height: 25mm;
    margin: 0;
    padding: 0;
  }
  body * { visibility: hidden; }
  #fg-unit-label-print, #fg-unit-label-print * { visibility: visible; }
  #fg-unit-label-print {
    position: absolute;
    left: 0;
    top: 0;
    width: 50mm;
    height: 25mm;
    box-sizing: border-box;
    padding: 1.2mm 1.5mm;
    overflow: hidden;
  }
}
`;

export type FgUnitLabelProps = {
  productName: string;
  batchNo: string;
  mrp?: number | null;
  mfgDate?: string | null;
  expiryDate?: string | null;
  id?: string;
};

export function FgUnitLabel({
  productName,
  batchNo,
  mrp,
  mfgDate,
  expiryDate,
  id = 'fg-unit-label-print',
}: FgUnitLabelProps) {
  return (
    <div
      id={id}
      className="mx-auto border border-black bg-white text-black"
      style={{ width: '50mm', height: '25mm', padding: '1.2mm 1.5mm', fontSize: '7pt', lineHeight: 1.15 }}
    >
      <p className="font-bold leading-tight text-center" style={{ fontSize: '7.5pt' }}>
        {productName.slice(0, 36)}
      </p>
      {mrp != null ? (
        <p className="text-center font-bold tabular-nums" style={{ fontSize: '8pt' }}>
          MRP ₹{mrp.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
        </p>
      ) : null}
      <p className="text-center font-mono" style={{ fontSize: '6.5pt' }}>
        Batch {batchNo}
      </p>
      <div className="flex justify-between gap-1 mt-0.5 font-mono" style={{ fontSize: '6pt' }}>
        {mfgDate ? <span>MFG {mfgDate}</span> : <span />}
        {expiryDate ? <span>EXP {expiryDate}</span> : null}
      </div>
    </div>
  );
}

export function printFgUnitLabel(elementId = 'fg-unit-label-print') {
  const style = document.createElement('style');
  style.textContent = FG_UNIT_LABEL_PRINT_STYLE;
  document.head.appendChild(style);
  window.print();
  setTimeout(() => style.remove(), 1000);
}
