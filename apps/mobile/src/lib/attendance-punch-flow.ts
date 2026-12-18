export type TodayNextPunch = 'CHECK_IN' | 'CHECK_OUT' | 'DONE';

export function nextPunchFromTodayPunches(
  punches: Array<{ punchType: string }>,
): TodayNextPunch {
  const ins = punches.filter((p) => p.punchType === 'CHECK_IN');
  const outs = punches.filter((p) => p.punchType === 'CHECK_OUT');
  if (!ins.length) return 'CHECK_IN';
  if (!outs.length) return 'CHECK_OUT';
  return 'DONE';
}
