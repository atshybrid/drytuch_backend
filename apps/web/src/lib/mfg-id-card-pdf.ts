import {
  cr80SizeMm,
  type IdCardOrientation,
  injectIdCardPdfPrintDocument,
} from '@gumasta/common';
import { resolveUploadMediaUrl } from '@/lib/api/config';

function absolutizeUploadUrls(html: string): string {
  return html.replace(
    /(\s(?:src|href)=["'])(\/uploads\/[^"']+)(["'])/gi,
    (_, pre, path, post) => `${pre}${resolveUploadMediaUrl(path)}${post}`,
  );
}

async function waitForImages(root: ParentNode, timeoutMs = 8000) {
  const imgs = [...root.querySelectorAll('img')];
  await Promise.all(
    imgs.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete && img.naturalWidth > 0) {
            resolve();
            return;
          }
          const done = () => {
            clearTimeout(t);
            resolve();
          };
          const t = setTimeout(done, timeoutMs);
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
        }),
    ),
  );
}

/**
 * Renders each CR80 face to PNG and builds a PDF with exact 54×85.6 mm pages (portrait).
 */
export async function downloadEmployeeIdCardPdf(
  html: string,
  fileName: string,
  orientation: IdCardOrientation = 'vertical',
): Promise<void> {
  const { widthMm, heightMm } = cr80SizeMm(orientation);
  const readyHtml = injectIdCardPdfPrintDocument(absolutizeUploadUrls(html), orientation);

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText =
    'position:fixed;left:-12000px;top:0;width:400px;height:900px;border:0;visibility:hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument;
  const win = iframe.contentWindow;
  if (!doc || !win) {
    iframe.remove();
    throw new Error('Could not prepare PDF renderer');
  }

  doc.open();
  doc.write(readyHtml);
  doc.close();

  await new Promise<void>((resolve) => {
    if (doc.readyState === 'complete') resolve();
    else iframe.addEventListener('load', () => resolve(), { once: true });
  });
  await waitForImages(doc);

  const faces = [...doc.querySelectorAll('.face')];
  if (!faces.length) {
    iframe.remove();
    throw new Error('ID card layout missing');
  }

  const html2canvas = (await import('html2canvas')).default;
  const { jsPDF } = await import('jspdf');

  const pdf = new jsPDF({
    unit: 'mm',
    format: [widthMm, heightMm],
    orientation: widthMm < heightMm ? 'portrait' : 'landscape',
    compress: true,
  });

  for (let i = 0; i < faces.length; i++) {
    const face = faces[i] as HTMLElement;
    const canvas = await html2canvas(face, {
      scale: 4,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: face.offsetWidth,
      windowHeight: face.offsetHeight,
    });
    const img = canvas.toDataURL('image/png');
    if (i > 0) {
      pdf.addPage([widthMm, heightMm], widthMm < heightMm ? 'portrait' : 'landscape');
    }
    pdf.addImage(img, 'PNG', 0, 0, widthMm, heightMm, undefined, 'FAST');
  }

  iframe.remove();
  const name = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  pdf.save(name);
}
