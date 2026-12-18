#!/usr/bin/env node
/**
 * Counter-PC helper: browser on cofoods.amoghnya.in cannot open TCP to 192.168.x printers.
 * Run on the same laptop as the web UI (same WiFi as the thermal printer).
 *
 *   node scripts/gumasta-lan-print-bridge.mjs
 *
 * Env: GUMASTA_PRINT_BRIDGE_PORT (default 9277), GUMASTA_PRINT_BRIDGE_HOST (default 127.0.0.1)
 */
import http from 'node:http';
import net from 'node:net';

const HOST = process.env.GUMASTA_PRINT_BRIDGE_HOST ?? '127.0.0.1';
const PORT = Number(process.env.GUMASTA_PRINT_BRIDGE_PORT ?? 9277);
const TIMEOUT_MS = Number(process.env.GUMASTA_PRINT_BRIDGE_TIMEOUT_MS ?? 8000);

function parsePrinterUrl(raw) {
  if (!raw?.trim()) return null;
  let s = raw.trim().replace(/^tcp:\/\//i, '').replace(/^https?:\/\//i, '');
  if (s.includes('/')) s = s.split('/')[0];
  const [host, portStr] = s.split(':');
  if (!host) return null;
  const port = portStr ? Number(portStr) : 9100;
  if (!Number.isFinite(port) || port <= 0) return null;
  return { host, port };
}

function sendRaw(host, port, data) {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      if (err) reject(err);
      else resolve();
    };
    const timer = setTimeout(() => finish(new Error('Printer timeout')), TIMEOUT_MS);
    socket.connect(port, host, () => {
      socket.write(data, (writeErr) => {
        if (writeErr) return finish(writeErr);
        socket.end();
      });
    });
    socket.on('close', () => finish());
    socket.on('error', (e) => finish(e));
  });
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const send = (status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };

  if (req.method === 'GET' && req.url === '/health') {
    send(200, { ok: true, service: 'gumasta-lan-print-bridge', port: PORT });
    return;
  }

  if (req.method === 'POST' && req.url === '/v1/raw') {
    try {
      const body = await readJson(req);
      const printerUrl = String(body.printerUrl ?? '');
      const dataBase64 = String(body.dataBase64 ?? '');
      const parsed = parsePrinterUrl(printerUrl);
      if (!parsed) {
        send(400, { ok: false, error: `Invalid printer address: ${printerUrl}` });
        return;
      }
      const data = Buffer.from(dataBase64, 'base64');
      if (!data.length) {
        send(400, { ok: false, error: 'Empty print data' });
        return;
      }
      await sendRaw(parsed.host, parsed.port, data);
      send(200, { ok: true, printer: printerUrl, bytes: data.length });
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Print failed';
      send(502, { ok: false, error: message });
    }
    return;
  }

  send(404, { ok: false, error: 'Not found' });
});

server.listen(PORT, HOST, () => {
  console.log(`Gumasta LAN print bridge listening on http://${HOST}:${PORT}`);
  console.log('Keep this running while printing from cofoods / cloud web to a local WiFi printer.');
});
