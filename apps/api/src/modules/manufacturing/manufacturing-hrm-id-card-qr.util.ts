import QRCode from 'qrcode';

export async function qrPngDataUrl(text: string, size = 200): Promise<string> {
  return QRCode.toDataURL(text, { width: size, margin: 1, errorCorrectionLevel: 'M' });
}
