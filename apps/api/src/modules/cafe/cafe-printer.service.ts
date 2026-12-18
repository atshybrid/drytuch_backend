import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as net from 'net';

export type PrinterTarget = 'kot' | 'bill';

export interface PrintJobResult {
  target: PrinterTarget;
  printer: string;
  ok: boolean;
  error?: string;
}

@Injectable()
export class CafePrinterService {
  private readonly logger = new Logger(CafePrinterService.name);

  constructor(private readonly config: ConfigService) {}

  get defaultPort() {
    return Number(this.config.get('CAFE_PRINTER_PORT') ?? 9100);
  }

  get timeoutMs() {
    return Number(this.config.get('CAFE_PRINTER_TIMEOUT_MS') ?? 8000);
  }

  /** Parse 192.168.1.101, 192.168.1.101:9100, tcp://host:9100 */
  parsePrinterUrl(raw?: string | null): { host: string; port: number } | null {
    if (!raw?.trim()) return null;
    let s = raw.trim();
    s = s.replace(/^tcp:\/\//i, '').replace(/^https?:\/\//i, '');
    if (s.includes('/')) s = s.split('/')[0];
    const [host, portStr] = s.split(':');
    if (!host) return null;
    const port = portStr ? Number(portStr) : this.defaultPort;
    if (!Number.isFinite(port) || port <= 0) return null;
    return { host, port };
  }

  async sendRaw(printerUrl: string, data: Buffer): Promise<void> {
    const parsed = this.parsePrinterUrl(printerUrl);
    if (!parsed) throw new Error(`Invalid printer address: ${printerUrl}`);

    await new Promise<void>((resolve, reject) => {
      const socket = new net.Socket();
      let settled = false;

      const finish = (err?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        socket.destroy();
        if (err) reject(err);
        else resolve();
      };

      const timer = setTimeout(() => finish(new Error('Printer timeout')), this.timeoutMs);

      socket.connect(parsed.port, parsed.host, () => {
        socket.write(data, (writeErr) => {
          if (writeErr) return finish(writeErr);
          socket.end();
        });
      });

      socket.on('close', () => finish());
      socket.on('error', (e) => finish(e));
    });
  }

  async trySend(printerUrl: string, data: Buffer, target: PrinterTarget): Promise<PrintJobResult> {
    try {
      await this.sendRaw(printerUrl, data);
      return { target, printer: printerUrl, ok: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Print failed';
      this.logger.warn(`Print ${target} → ${printerUrl}: ${message}`);
      return { target, printer: printerUrl, ok: false, error: message };
    }
  }
}
