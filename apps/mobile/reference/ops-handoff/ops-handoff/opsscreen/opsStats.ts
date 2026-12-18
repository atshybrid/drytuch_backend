// Pure functions: ALL status and report numbers come from here so the UI, report and exports agree.
import { OpsData, OpsLog, OpsTask } from './types';
export type Status = { kind: 'done' | 'late' | 'due' | 'overdue' | 'upcoming'; tone: 'green' | 'red' | 'amber' | 'grey'; text: string };
const dayMs = 86400000, d0 = (iso: string) => new Date(iso + 'T00:00:00').getTime();
export const daysBetween = (a: string, b: string) => Math.round((d0(b) - d0(a)) / dayMs);
export const addDays = (iso: string, n: number) => new Date(d0(iso) + n * dayMs).toISOString().slice(0, 10);
export const logsOf = (d: OpsData, taskId: string) => d.logs.filter(l => l.taskId === taskId).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
export const lastLog = (d: OpsData, t: OpsTask) => logsOf(d, t.id).slice(-1)[0];
export const nextDue = (d: OpsData, t: OpsTask) => { const l = lastLog(d, t); return l ? addDays(l.date, t.everyDays) : d.todayISO; };
export function statusOf(d: OpsData, t: OpsTask): Status {
  const l = lastLog(d, t);
  if (l && l.date === d.todayISO) return { kind: 'done', tone: 'green', text: 'Done ' + l.time };
  if (t.everyDays === 1) return t.dueTime && t.dueTime < d.nowHHmm ? { kind: 'late', tone: 'red', text: 'Late · due by ' + t.dueTime } : { kind: 'due', tone: 'amber', text: 'Due by ' + (t.dueTime ?? 'today') };
  const nd = nextDue(d, t), diff = daysBetween(nd, d.todayISO);
  if (diff > 0) return { kind: 'overdue', tone: 'red', text: `Overdue ${diff}d` };
  if (diff === 0) return { kind: 'due', tone: 'amber', text: 'Due today' };
  return { kind: 'upcoming', tone: 'grey', text: `In ${-diff} days` };
}
export const needsAction = (s: Status) => s.kind === 'late' || s.kind === 'due' || s.kind === 'overdue';
/** Expected due dates inside the month, up to yesterday. Daily = every day. Weekly/Monthly = previous log + every N days, repeated. */
export function expectedDates(d: OpsData, t: OpsTask): string[] {
  const monthStart = d.todayISO.slice(0, 8) + '01', out: string[] = [];
  if (t.everyDays === 1) { for (let x = monthStart; x < d.todayISO; x = addDays(x, 1)) out.push(x); return out; }
  const first = logsOf(d, t.id)[0]; if (!first) return out;
  for (let x = addDays(first.date, t.everyDays); x < d.todayISO; x = addDays(x, t.everyDays)) if (x >= monthStart) out.push(x);
  return out;
}
export const doneOn = (d: OpsData, t: OpsTask, date: string) => logsOf(d, t.id).some(l => t.everyDays === 1 ? l.date === date : daysBetween(date, l.date) >= -1 && daysBetween(date, l.date) <= 3);
export function taskStats(d: OpsData, t: OpsTask) {
  const e = expectedDates(d, t), done = e.filter(x => doneOn(d, t, x)).length, today = t.everyDays === 1 && lastLog(d, t)?.date === d.todayISO ? 1 : 0;
  return { expected: e.length + today, done: done + today, missed: e.length - done };
}
export const monthLogs = (d: OpsData, tasks = d.tasks) => d.logs.filter(l => l.date.startsWith(d.todayISO.slice(0, 7)) && tasks.some(t => t.id === l.taskId));
