'use client';

import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

export const FG_CASE_LABEL_PRINT_STYLE = `
@media print {
  body * { visibility: hidden; }
  #fg-case-label-print, #fg-case-label-print * { visibility: visible; }
  #fg-case-label-print {
    position: absolute;
    left: 0;
    top: 0;
    width: 100mm;
    padding: 4mm;
  }
}
`;

type FgCaseLabelProps = {
  productName: string;
  productCode: string;
  sku?: string | null;
  barcode?: string | null;
  caseQty: number;
  unitsPerCase: number;
  batchNo?: string | null;
  mrp?: number | null;
  hsnCode?: string | null;
  labelPrefix?: string | null;
  id?: string;
};

export function FgCaseLabel({
  productName,
  productCode,
  sku,
  barcode,
  caseQty,
  unitsPerCase,
  batchNo,
  mrp,
  hsnCode,
  labelPrefix,
  id = 'fg-case-label-print',
}: FgCaseLabelProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const barCode = (barcode || sku || productCode).replace(/\s/g, '');
  const totalUnits = caseQty * unitsPerCase;

  useEffect(() => {
    if (!svgRef.current || !barCode) return;
    try {
      JsBarcode(svgRef.current, barCode, {
        format: barCode.length === 13 ? 'EAN13' : 'CODE128',
        displayValue: false,
        width: 1.8,
        height: 56,
        margin: 6,
        background: '#ffffff',
        lineColor: '#000000',
      });
    } catch {
      svgRef.current.innerHTML = '';
    }
  }, [barCode]);

  return (
    <div
      id={id}
      className="mx-auto w-full max-w-sm border-2 border-black bg-white p-4 text-black print:border-black"
    >
      <p className="text-center text-xs font-bold uppercase tracking-wide text-stone-600">
        {labelPrefix || 'Vedic Hivery'} · FG Case
      </p>
      <h2 className="mt-1 text-center text-lg font-bold leading-tight">{productName}</h2>
      <p className="text-center font-mono text-sm text-stone-700">{productCode}</p>
      <div className="my-3 flex justify-center">
        {barCode ? (
          <svg ref={svgRef} className="w-full max-w-[240px]" aria-label={`Barcode ${barCode}`} />
        ) : (
          <p className="text-xs text-stone-500">No barcode</p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 border-t border-black pt-2 text-sm">
        <div>
          <p className="text-2xs uppercase text-stone-500">Cases</p>
          <p className="text-2xl font-bold tabular-nums">{caseQty}</p>
        </div>
        <div>
          <p className="text-2xs uppercase text-stone-500">Units / case</p>
          <p className="text-2xl font-bold tabular-nums">{unitsPerCase}</p>
        </div>
        <div className="col-span-2 rounded bg-stone-100 px-2 py-1 text-center">
          <span className="text-xs text-stone-600">Total units in case pack: </span>
          <span className="font-bold tabular-nums">{totalUnits}</span>
        </div>
      </div>
      <dl className="mt-2 space-y-0.5 text-xs">
        {sku ? (
          <div className="flex justify-between">
            <dt className="text-stone-500">SKU</dt>
            <dd className="font-mono font-semibold">{sku}</dd>
          </div>
        ) : null}
        {batchNo ? (
          <div className="flex justify-between">
            <dt className="text-stone-500">Batch</dt>
            <dd className="font-mono">{batchNo}</dd>
          </div>
        ) : null}
        {mrp != null ? (
          <div className="flex justify-between">
            <dt className="text-stone-500">MRP</dt>
            <dd className="font-semibold">₹{mrp}</dd>
          </div>
        ) : null}
        {hsnCode ? (
          <div className="flex justify-between">
            <dt className="text-stone-500">HSN</dt>
            <dd>{hsnCode}</dd>
          </div>
        ) : null}
      </dl>
      <p className="mt-2 text-center font-mono text-xs tracking-wider">{barCode}</p>
    </div>
  );
}

export function printFgCaseLabel(elementId = 'fg-case-label-print') {
  const style = document.createElement('style');
  style.textContent = FG_CASE_LABEL_PRINT_STYLE;
  document.head.appendChild(style);
  window.print();
  setTimeout(() => style.remove(), 1000);
}
