export type IdCardOrientation = 'vertical' | 'horizontal';

/** ISO/IEC 7810 ID-1 (CR80) — portrait default for employee cards */
export function cr80SizeMm(orientation: IdCardOrientation = 'vertical') {
  const vertical = orientation !== 'horizontal';
  return vertical
    ? { widthMm: 54, heightMm: 85.6 }
    : { widthMm: 85.6, heightMm: 54 };
}

/** Pixel size for expo-print / WebKit HTML→PDF at given DPI (default 72). */
export function cr80PrintPagePixels(orientation: IdCardOrientation = 'vertical', dpi = 72) {
  const { widthMm, heightMm } = cr80SizeMm(orientation);
  return {
    width: Math.round((widthMm / 25.4) * dpi),
    height: Math.round((heightMm / 25.4) * dpi),
  };
}

/** One CR80 page per face — front then back — for printToFile / Save as PDF. */
export function injectIdCardPdfPrintDocument(
  html: string,
  orientation: IdCardOrientation = 'vertical',
): string {
  const vertical = orientation !== 'horizontal';
  const { widthMm, heightMm } = cr80SizeMm(orientation);
  const faceW = vertical ? '54mm' : '85.6mm';
  const faceH = vertical ? '85.6mm' : '54mm';
  const pageCss = `
<style id="gumasta-id-card-pdf">
  .hint, .face-label,
  .mfg-preview-bar, .mfg-preview-page-label, .mfg-preview-canvas { display: none !important; }
  html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
  .mfg-preview-inner, .doc, .sheet {
    display: block !important;
    padding: 0 !important;
    margin: 0 !important;
    width: auto !important;
    min-height: 0 !important;
    box-shadow: none !important;
  }
  .sheet { gap: 0 !important; }
  .face-wrap {
    display: block !important;
    page-break-after: always;
    break-after: page;
    margin: 0 !important;
    padding: 0 !important;
    text-align: center;
  }
  .face-wrap:last-child { page-break-after: auto; break-after: auto; }
  .doc { display: block !important; padding: 0 !important; margin: 0 !important; }
  .sheet {
    display: block !important;
    page-break-after: always;
    break-after: page;
    margin: 0 auto !important;
    box-shadow: none !important;
    width: ${faceW} !important;
    height: ${faceH} !important;
    max-width: ${faceW} !important;
    max-height: ${faceH} !important;
  }
  .sheet:last-child { page-break-after: auto; break-after: auto; }
  .face {
    margin: 0 auto !important;
    box-shadow: none !important;
    overflow: hidden !important;
    width: ${faceW} !important;
    height: ${faceH} !important;
    max-width: ${faceW} !important;
    max-height: ${faceH} !important;
  }
  @page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }
  @media print {
    html, body { width: ${faceW}; height: auto; }
  }
</style>`;
  if (html.includes('</head>')) {
    return html.replace('</head>', `${pageCss}</head>`);
  }
  return pageCss + html;
}
