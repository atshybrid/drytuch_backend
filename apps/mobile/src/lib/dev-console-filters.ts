import { LogBox } from 'react-native';

const RNSVG_CODEGEN = /Codegen didn't run for RNSVG/i;

function shouldSuppressLog(args: unknown[]): boolean {
  const text = args
    .map((a) => {
      if (typeof a === 'string') return a;
      if (a instanceof Error) return a.message;
      return '';
    })
    .join(' ');
  return RNSVG_CODEGEN.test(text);
}

/**
 * Dev-only: react-native-svg + New Architecture logs noisy "Codegen didn't run for RNSVG*"
 * in Metro and LogBox. Harmless when native SVG is linked; rebuild android after svg upgrades.
 */
export function installDevConsoleFilters() {
  if (!__DEV__) return;

  LogBox.ignoreLogs([RNSVG_CODEGEN]);

  const origWarn = console.warn.bind(console);
  const origError = console.error.bind(console);

  console.warn = (...args: unknown[]) => {
    if (shouldSuppressLog(args)) return;
    origWarn(...args);
  };

  console.error = (...args: unknown[]) => {
    if (shouldSuppressLog(args)) return;
    origError(...args);
  };
}
