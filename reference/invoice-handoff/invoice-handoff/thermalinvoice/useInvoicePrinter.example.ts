// Printer adapter. Pick ONE transport. All of them take the bytes from encode().
// Bluetooth classic (most 58 mm / 80 mm shop printers): react-native-thermal-receipt-printer-image-qr or react-native-bluetooth-escpos-printer
// LAN (80 mm with ethernet): TCP socket to port 9100 (react-native-tcp-socket)
import { InvoiceData, InvoiceOptions } from './types';
import { buildInvoice } from './layout';
import { encode, toBase64 } from './escpos';

export type Transport = { write: (base64: string) => Promise<void> };
export async function printInvoice(data: InvoiceData, options: InvoiceOptions, transport: Transport) {
  const ops = buildInvoice(data, options);
  await transport.write(toBase64(encode(ops, options.paper)));
}
// Example transport for react-native-tcp-socket (80 mm LAN printer):
// import TcpSocket from 'react-native-tcp-socket';
// const lan = (host: string): Transport => ({ write: b64 => new Promise((res, rej) => { const s = TcpSocket.createConnection({ host, port: 9100 }, () => s.write(Buffer.from(b64, 'base64'), undefined, e => { s.destroy(); e ? rej(e) : res(); })); s.on('error', rej); }) });
// Branch settings the app should store per device: paper (58|80), printer id/host, useLegalName per branch type (child company -> true), logo bitmaps.
