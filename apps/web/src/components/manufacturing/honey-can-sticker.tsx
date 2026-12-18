'use client';

import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

function formatEan13(code: string) {
  const digits = code.replace(/\D/g, '');
  if (digits.length !== 13) return code;
  return `${digits[0]} ${digits.slice(1, 7)} ${digits.slice(7)}`;
}

type HoneyCanStickerProps = {
  code: string;
  id?: string;
  className?: string;
};

/** Minimal print sticker: scannable EAN-13 bars + code number only. */
export function HoneyCanSticker({ code, id, className }: HoneyCanStickerProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const digits = code.replace(/\D/g, '');

  useEffect(() => {
    if (!svgRef.current || digits.length !== 13) return;
    try {
      JsBarcode(svgRef.current, digits, {
        format: 'EAN13',
        displayValue: false,
        width: 2,
        height: 72,
        margin: 10,
        background: '#ffffff',
        lineColor: '#000000',
      });
    } catch {
      svgRef.current.innerHTML = '';
    }
  }, [digits]);

  return (
    <div
      id={id}
      className={`honey-can-sticker mx-auto flex w-full max-w-xs flex-col items-center justify-center bg-white px-4 py-5 text-black ${className ?? ''}`}
    >
      <svg ref={svgRef} className="w-full" aria-label={`EAN-13 ${digits}`} />
      <p className="mt-2 font-mono text-lg font-bold tracking-[0.18em] text-black">
        {formatEan13(digits)}
      </p>
    </div>
  );
}
