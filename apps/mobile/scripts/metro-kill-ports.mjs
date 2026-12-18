#!/usr/bin/env node
/** Free Metro ports 8081/8082 (stale background expo processes). */
import { execSync } from 'node:child_process';
import { printWirelessAttachFlow } from './metro-hint.mjs';

const PORTS = [8081, 8082];

for (const port of PORTS) {
  try {
    const pids = execSync(`lsof -ti tcp:${port}`, { encoding: 'utf8' }).trim();
    if (!pids) continue;
    for (const pid of pids.split(/\s+/)) {
      if (!pid) continue;
      console.log(`→ Stopping stale Metro (pid ${pid}) on port ${port}`);
      try {
        execSync(`kill -9 ${pid}`, { stdio: 'ignore' });
      } catch {
        /* already dead */
      }
    }
  } catch {
    /* nothing listening */
  }
}

printWirelessAttachFlow();
