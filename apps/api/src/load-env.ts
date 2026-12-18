import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';

/**
 * Load monorepo `.env` into process.env with override.
 * Nest ConfigModule / dotenv skip keys already set in the shell — that left
 * stale JWT_ACCESS_EXPIRES_IN=15m winning over root .env's 8h.
 *
 * Preserves PORT / NODE_ENV when already set (e.g. `PORT=3001 pnpm dev`).
 */
export function loadRootEnv(): void {
  const preserve = {
    PORT: process.env.PORT,
    NODE_ENV: process.env.NODE_ENV,
  };

  const candidates = [
    resolve(process.cwd(), '.env'),
    resolve(process.cwd(), '../../.env'),
    resolve(__dirname, '../../../.env'),
  ];

  for (const file of candidates) {
    if (!existsSync(file)) continue;
    for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  }

  if (preserve.PORT != null) process.env.PORT = preserve.PORT;
  if (preserve.NODE_ENV != null) process.env.NODE_ENV = preserve.NODE_ENV;
}
