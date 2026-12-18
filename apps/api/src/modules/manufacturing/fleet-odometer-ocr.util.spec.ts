import { extractOdometerCandidates, parseOdometerKmFromOcrText } from './fleet-odometer-ocr.util';

describe('fleet-odometer-ocr', () => {
  it('extracts grouped and plain digits', () => {
    const c = extractOdometerCandidates('TRIP 45,230 km total 123');
    expect(c).toContain(45230);
  });

  it('ranks near last known km', () => {
    const c = extractOdometerCandidates('speed 120 time 45280 fuel 45230', 45200);
    expect(c[0]).toBe(45230);
  });

  it('returns null when no digits', () => {
    expect(parseOdometerKmFromOcrText('no numbers').km).toBeNull();
  });
});
