/**
 * Metro + pnpm sometimes fails bare `socket.io-client` resolution.
 * Load the CJS entry from this app's node_modules (symlink → .pnpm store).
 */

export type VoiceIoSocket = {
  connected: boolean;
  emit: <T = unknown>(event: string, payload?: unknown, ack?: (res: T) => void) => void;
  on: <T extends unknown[]>(event: string, handler: (...args: T) => void) => void;
  off: (event: string) => void;
  once: <T extends unknown[]>(event: string, handler: (...args: T) => void) => void;
  removeAllListeners: () => void;
  disconnect: () => void;
};

type IoFactory = (url: string, opts?: Record<string, unknown>) => VoiceIoSocket;

// Browser UMD bundle — avoids Node-only deps (debug/tty) from the CJS build.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const mod = require('../../node_modules/socket.io-client/dist/socket.io.js') as
  IoFactory & { io?: IoFactory; default?: IoFactory };

const ioImpl = mod.io ?? mod.default ?? mod;
if (!ioImpl) {
  throw new Error('socket.io-client CJS bundle missing io() export');
}

export const io: IoFactory = ioImpl;
