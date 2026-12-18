import { resolveUploadMediaUrl } from '@/lib/api/config';

/** Open print preview in a new tab (must call window.open synchronously from a click handler). */

function absolutizeUploadUrls(html: string): string {
  return html.replace(
    /(\s(?:src|href)=["'])(\/uploads\/[^"']+)(["'])/gi,
    (_, pre, path, post) => `${pre}${resolveUploadMediaUrl(path)}${post}`,
  );
}

export type PrintLayout =
  | 'A4_PORTRAIT'
  | 'A4_LANDSCAPE'
  | 'A5_PORTRAIT'
  | 'A5_LANDSCAPE';

const PREVIEW_BAR = `
<div class="mfg-preview-bar" style="position:sticky;top:0;z-index:99999;display:flex;align-items:center;gap:10px;padding:10px 14px;background:#1c1917;color:#fafaf9;font-family:system-ui,sans-serif;font-size:14px;box-shadow:0 2px 8px rgba(0,0,0,.15)">
  <strong class="mfg-preview-title" style="flex:1">Print preview</strong>
  <button type="button" onclick="window.print()" style="padding:8px 18px;border-radius:10px;border:none;background:#047857;color:#fff;font-weight:600;cursor:pointer">Print</button>
  <button type="button" onclick="window.close()" style="padding:8px 14px;border-radius:10px;border:1px solid #57534e;background:transparent;color:#fafaf9;cursor:pointer">Close</button>
</div>
`;

function layoutMeta(layout?: string) {
  switch (layout) {
    case 'A5_LANDSCAPE':
      return { w: '210mm', h: '148mm', label: 'A5 Landscape', short: '210 × 148 mm' };
    case 'A5_PORTRAIT':
      return { w: '148mm', h: '210mm', label: 'A5 Portrait', short: '148 × 210 mm' };
    case 'A4_LANDSCAPE':
      return { w: '297mm', h: '210mm', label: 'A4 Landscape', short: '297 × 210 mm' };
    case 'ID_CR80_VERTICAL':
      return { w: 'auto', h: 'auto', label: 'Employee ID card', short: 'Front + back · CR80 portrait (54×85.6 mm)' };
    case 'ID_CR80':
      return { w: '210mm', h: '72mm', label: 'Employee ID card', short: 'Front + back · CR80 landscape' };
    default:
      return { w: '210mm', h: '297mm', label: 'A4 Portrait', short: '210 × 297 mm' };
  }
}

function previewPad(layout?: string) {
  return layout?.startsWith('A5') ? '6mm' : '12mm';
}

function previewScreenCss(layout?: string) {
  const { w, h, label, short } = layoutMeta(layout);
  const pad = previewPad(layout);
  const isIdCard = layout === 'ID_CR80' || layout === 'ID_CR80_VERTICAL';
  const sheetScreenRules = isIdCard
    ? `width: auto !important;
    min-height: auto !important;
    height: auto !important;
    max-width: none !important;
    overflow: visible !important;`
    : `width: ${w} !important;
    min-height: ${h} !important;
    height: auto !important;
    max-width: none !important;
    margin: 0 !important;
    padding: 0 !important;
    background: #fff !important;
    box-shadow: none !important;
    box-sizing: border-box !important;
    overflow: visible !important;`;
  const docScreenRules = isIdCard
    ? `width: auto !important;
    min-height: auto !important;
    height: auto !important;
    max-width: none !important;
    margin: 0 auto !important;
    padding: 8mm !important;
    overflow: visible !important;`
    : `width: ${w} !important;
    min-height: ${h} !important;
    height: auto !important;
    max-width: none !important;
    margin: 0 !important;
    padding: ${pad} !important;
    background: #fff !important;
    box-shadow: 0 0 0 1px rgba(0,0,0,.08) !important;
    box-sizing: border-box !important;
    overflow: visible !important;`;
  return `<style id="mfg-preview-screen">
@media screen {
  html, body { height: auto !important; min-height: 100% !important; margin: 0 !important; }
  body {
    background: #fff !important;
    padding: 0 !important;
    display: block !important;
  }
  .mfg-preview-canvas {
    display: flex;
    justify-content: center;
    align-items: flex-start;
    padding: 28px 20px 48px;
    min-height: calc(100vh - 52px);
    overflow: auto;
    background: #fff !important;
  }
  .mfg-preview-inner { flex-shrink: 0; max-width: 100%; }
  .mfg-preview-page-label {
    text-align: center;
    color: #78716c;
    font: 600 11px/1.4 system-ui, sans-serif;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    margin-bottom: 10px;
  }
  .mfg-preview-page-label span {
    display: block;
    font-weight: 400;
    font-size: 10px;
    opacity: 0.85;
    text-transform: none;
    letter-spacing: 0;
    margin-top: 2px;
  }
  .doc {
    ${docScreenRules}
    background: #fff !important;
    box-sizing: border-box !important;
  }
  .sheet {
    ${sheetScreenRules}
    background: #fff !important;
    box-sizing: border-box !important;
  }
  .face-wrap { overflow: visible !important; }
  .face.horizontal { overflow: visible !important; }
  .face.vertical {
    overflow: hidden !important;
    width: 54mm !important;
    height: 85.6mm !important;
    max-width: 54mm !important;
    max-height: 85.6mm !important;
  }
  .doc.single-page { min-height: ${h} !important; }
}
@media print {
  .mfg-preview-bar, .mfg-preview-page-label { display: none !important; }
  .mfg-preview-canvas, .mfg-preview-inner {
    display: block !important;
    padding: 0 !important;
    margin: 0 !important;
    background: transparent !important;
    min-height: 0 !important;
    overflow: visible !important;
  }
  html, body { background: #fff !important; padding: 0 !important; height: auto !important; }
  .doc, .sheet {
    width: auto !important;
    min-height: unset !important;
    height: auto !important;
    max-width: none !important;
    box-shadow: none !important;
    margin: 0 !important;
    padding: 0 !important;
    overflow: visible !important;
  }
}
</style>
<script>
document.addEventListener('DOMContentLoaded', function() {
  var t = document.querySelector('.mfg-preview-title');
  if (t) t.textContent = 'Print preview · ${label}';
});
</script>`;
}

export function injectPrintPreviewToolbar(html: string, layout?: string): string {
  if (!html) return html;
  if (html.includes('mfg-preview-bar')) return html;

  const { label, short } = layoutMeta(layout);
  let out = absolutizeUploadUrls(html);

  if (out.includes('</head>')) {
    out = out.replace('</head>', `${previewScreenCss(layout)}</head>`);
  } else {
    out = previewScreenCss(layout) + out;
  }

  const pageLabel = `<div class="mfg-preview-page-label">${label}<span>${short}</span></div>`;
  const match = out.match(/<body[^>]*>/i);
  if (match) {
    out = out.replace(
      match[0],
      `${match[0]}${PREVIEW_BAR}<div class="mfg-preview-canvas"><div class="mfg-preview-inner">${pageLabel}`,
    );
    out = out.replace(/<\/body>/i, '</div></div></body>');
  } else {
    out = `${PREVIEW_BAR}${pageLabel}${out}`;
  }
  return out;
}

export function openPrintPreviewWindow(title = 'Print preview'): Window | null {
  const w = window.open('', '_blank');
  if (!w) return null;
  w.document.write(
    `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${title}</title>
    <style>body{margin:0;background:#fff;font-family:system-ui;color:#57534e;display:flex;align-items:center;justify-content:center;min-height:100vh}</style>
    </head><body><p>Loading preview…</p></body></html>`,
  );
  w.document.close();
  return w;
}

export function writePrintPreview(
  win: Window | null,
  html: string,
  title?: string,
  layout?: string,
) {
  if (!win || win.closed) return false;
  try {
    if (title) win.document.title = title;
    win.document.open();
    win.document.write(injectPrintPreviewToolbar(html, layout));
    win.document.close();
    win.focus();
    return true;
  } catch {
    return false;
  }
}

export async function fetchAndShowPrintPreview(
  win: Window | null,
  fetchHtml: () => Promise<{ html?: string; billNo?: string; layout?: string }>,
  fallbackTitle = 'Print preview',
) {
  if (!win) return false;
  try {
    const data = await fetchHtml();
    if (!data.html) {
      win.close();
      return false;
    }
    return writePrintPreview(win, data.html, data.billNo ?? fallbackTitle, data.layout);
  } catch {
    if (!win.closed) win.close();
    return false;
  }
}
