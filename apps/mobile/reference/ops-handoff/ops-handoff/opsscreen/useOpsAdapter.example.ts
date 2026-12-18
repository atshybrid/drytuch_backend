// ONE adapter. Load tasks + this month's logs (+ latest log before the month for each task, needed for next-due on weekly/monthly tasks) in one go.
import { useCallback, useEffect, useState } from 'react';
import { OpsData, SaveLog } from './types';

export function useOpsAdapter(api: { tasks: (branch: string) => Promise<any[]>; logs: (branch: string, month: string) => Promise<any[]>; saveLog: (p: SaveLog) => Promise<void> }, branchCode: string) {
  const [data, setData] = useState<OpsData | null>(null);
  const load = useCallback(async () => {
    const now = new Date(), iso = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }), hhmm = now.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
    const [ts, ls] = await Promise.all([api.tasks(branchCode), api.logs(branchCode, iso.slice(0, 7))]);
    setData({ branchCode, todayISO: iso, nowHHmm: hhmm, monthLabel: now.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
      tasks: ts.map(t => ({ id: String(t.id), name: t.displayName ?? t.name, category: t.type === 'hygiene' ? 'Hygiene' : 'Tools & service', frequency: t.everyDays === 1 ? 'Daily' : t.everyDays === 7 ? 'Weekly' : 'Monthly', everyDays: t.everyDays, dueTime: t.dueTime, checklist: t.checklist, icon: t.icon ?? 'other' })),
      logs: ls.map(l => ({ id: String(l.id), taskId: String(l.taskId), date: l.date, time: l.time, by: l.byName, photoCount: l.photos?.length ?? 0, photoUris: l.photos, checklistDone: l.checklistDone, amount: l.amount, note: l.note })) });
  }, [branchCode]);
  useEffect(() => { load(); }, [load]);
  return { data, reload: load, save: async (p: SaveLog) => { await api.saveLog(p); await load(); } };
}
