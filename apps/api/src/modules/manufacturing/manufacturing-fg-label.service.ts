import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as net from 'net';
import {
  buildFgUnitLabelEscPosBuffer,
  type FgUnitLabelPayload,
} from './manufacturing-fg-label-escpos.util';

export type FgUnitLabelData = FgUnitLabelPayload;

@Injectable()
export class ManufacturingFgLabelService {
  private readonly logger = new Logger(ManufacturingFgLabelService.name);

  constructor(private readonly config: ConfigService) {}

  private get defaultPort() {
    return Number(this.config.get('MFG_LABEL_PRINTER_PORT') ?? this.config.get('CAFE_PRINTER_PORT') ?? 9100);
  }

  private get timeoutMs() {
    return Number(this.config.get('MFG_LABEL_PRINTER_TIMEOUT_MS') ?? 8000);
  }

  parsePrinterUrl(raw?: string | null): { host: string; port: number } | null {
    if (!raw?.trim()) return null;
    let s = raw.trim().replace(/^tcp:\/\//i, '').replace(/^https?:\/\//i, '');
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

  buildEscPos(label: FgUnitLabelData, copies = 1) {
    return buildFgUnitLabelEscPosBuffer(label, copies);
  }

  async printThermal(printerUrl: string, label: FgUnitLabelData, copies = 1) {
    const data = this.buildEscPos(label, copies);
    try {
      await this.sendRaw(printerUrl, data);
      return { ok: true as const, printer: printerUrl };
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Print failed';
      this.logger.warn(`FG label print → ${printerUrl}: ${message}`);
      return { ok: false as const, printer: printerUrl, error: message };
    }
  }
}
