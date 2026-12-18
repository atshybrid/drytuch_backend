#!/usr/bin/env node
/**
 * Stream React Native / fatal logs (zsh-safe — no *:S glob issues).
 */
import { spawnSync } from 'node:child_process';

const args = ['logcat', '*:S', 'ReactNativeJS:V', 'ReactNative:V', 'AndroidRuntime:E'];
console.error('→ adb', args.join(' '), '\n(Ctrl+C to stop)\n');
const r = spawnSync('adb', args, { stdio: 'inherit' });
process.exit(r.status ?? 1);
