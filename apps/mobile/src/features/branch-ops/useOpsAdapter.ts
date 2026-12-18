import { useCallback, useEffect, useState } from 'react';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import type { Category, Frequency, OpsData, OpsLog, OpsTask, SaveLog } from './types';

export const EMPTY_OPS_DATA: OpsData = {
  branchCode: '—',
  todayISO: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
  nowHHmm: '00:00',
  monthLabel: '',
  tasks: [],
  logs: [],
};

type DeskItem = {
  id: string;
  kind: 'MAINTENANCE' | 'HYGIENE';
  name: string;
  description?: string | null;
  intervalDays?: number | null;
  requiresAmount?: boolean;
  requiresPhoto?: boolean;
};

type LogRow = {
  id: string;
  catalogItemId: string;
  eventDate: string;
  createdAt: string;
  vendorName?: string | null;
  description?: string | null;
  amountInr?: number | null;
  photoUrls?: string[];
  loggedByName?: string | null;
};

function kolkataParts() {
  const now = new Date();
  const todayISO = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const nowHHmm = now.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const monthLabel = new Date(`${todayISO}T12:00:00`).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
  return { todayISO, nowHHmm, monthLabel };
}

function shiftMonths(iso: string, delta: number): string {
  const [y, m] = iso.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 10);
}

function titleCaseName(raw: string): string {
  let s = raw.trim().replace(/\s+/g, ' ');
  s = s.replace(/CLAENING/gi, 'cleaning');
  if (s === s.toUpperCase() && s.length > 3) {
    return s
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

function inferIcon(name: string): OpsTask['icon'] {
  const n = name.toLowerCase();
  if (n.includes('generator')) return 'generator';
  if (n.includes('sim') || n.includes('recharge')) return 'sim';
  if (n.includes('bike')) return 'bike';
  if (n.includes('cctv') || n.includes('cc tv') || (n.includes('camera') && !n.includes('clean'))) return 'tv';
  if (n.includes('clean') || n.includes('washroom') || n.includes('hygiene') || n.includes('farm')) return 'spray';
  return 'other';
}

function everyDaysFrom(intervalDays: number | null | undefined, kind: string): number {
  if (intervalDays != null && intervalDays > 0) return intervalDays;
  return kind === 'HYGIENE' ? 1 : 7;
}

function frequencyFromEveryDays(d: number): Frequency {
  if (d === 1) return 'Daily';
  if (d === 7) return 'Weekly';
  return 'Monthly';
}

function parseChecklist(description: string | null | undefined): string[] | undefined {
  if (!description?.trim()) return undefined;
  const lines = description
    .split('\n')
    .map((l) => l.replace(/^[-•*]\s*/, '').trim())
    .filter((l) => l.length > 1 && l.length < 120);
  if (lines.length >= 2) return lines.slice(0, 10);
  return undefined;
}

function mapDeskItem(item: DeskItem): OpsTask {
  const everyDays = everyDaysFrom(item.intervalDays, item.kind);
  const category: Category = item.kind === 'HYGIENE' ? 'Hygiene' : 'Tools & service';
  return {
    id: item.id,
    name: titleCaseName(item.name),
    category,
    frequency: frequencyFromEveryDays(everyDays),
    everyDays,
    dueTime: everyDays === 1 ? '10:00' : undefined,
    checklist: item.kind === 'HYGIENE' ? parseChecklist(item.description) : undefined,
    icon: inferIcon(item.name),
    requiresPhoto: item.requiresPhoto ?? true,
    requiresAmount: item.requiresAmount ?? false,
  };
}

function logTimeIst(createdAt: string): string {
  return new Date(createdAt).toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function mapLogRow(row: LogRow): OpsLog {
  return {
    id: row.id,
    taskId: row.catalogItemId,
    date: row.eventDate.slice(0, 10),
    time: logTimeIst(row.createdAt),
    by: row.loggedByName?.trim() || row.vendorName?.trim() || 'Branch',
    photoCount: row.photoUrls?.length ?? 0,
    amount: row.amountInr != null ? Number(row.amountInr) : undefined,
    note: row.description ?? undefined,
  };
}

function mergeLogsForMonth(tasks: OpsTask[], all: OpsLog[], todayISO: string): OpsLog[] {
  const monthPrefix = todayISO.slice(0, 7);
  const monthStart = `${monthPrefix}-01`;
  const byTask = new Map<string, OpsLog[]>();
  for (const l of all) {
    const arr = byTask.get(l.taskId) ?? [];
    arr.push(l);
    byTask.set(l.taskId, arr);
  }
  const out: OpsLog[] = [];
  for (const task of tasks) {
    const taskLogs = (byTask.get(task.id) ?? []).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    const inMonth = taskLogs.filter((l) => l.date.startsWith(monthPrefix));
    const before = taskLogs.filter((l) => l.date < monthStart);
    const lastBefore = before.length ? before[before.length - 1] : null;
    out.push(...inMonth);
    if (lastBefore && !inMonth.some((l) => l.id === lastBefore.id)) out.push(lastBefore);
  }
  return out;
}

export function useOpsAdapter(branchId: string | undefined, branchCode: string | undefined) {
  const [data, setData] = useState<OpsData>(EMPTY_OPS_DATA);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    if (!branchId) {
      setData(EMPTY_OPS_DATA);
      return;
    }
    const { todayISO, nowHHmm, monthLabel } = kolkataParts();
    const monthStart = `${todayISO.slice(0, 7)}-01`;
    const from = shiftMonths(monthStart, -4);
    setLoading(true);
    try {
      const [deskRes, logsRes] = await Promise.all([
        manufacturingApi.branchOpsDesk(branchId),
        manufacturingApi.branchOpsLogs({ retailBranchId: branchId, from, to: todayISO, limit: 500 }),
      ]);
      const desk = unwrapData<{ items?: DeskItem[] }>(deskRes.data);
      const logsPayload = unwrapData<{ logs?: LogRow[] }>(logsRes.data);
      const tasks = (desk.items ?? []).map(mapDeskItem);
      const mappedLogs = (logsPayload.logs ?? []).map(mapLogRow);
      const logs = mergeLogsForMonth(tasks, mappedLogs, todayISO);
      setData({
        branchCode: branchCode?.trim() || 'Branch',
        todayISO,
        nowHHmm,
        monthLabel,
        tasks,
        logs,
      });
    } finally {
      setLoading(false);
    }
  }, [branchId, branchCode]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const save = useCallback(
    async (p: SaveLog) => {
      if (!branchId) throw new Error('No branch');
      const task = data.tasks.find((t) => t.id === p.taskId);
      const photoUrls: string[] = [];
      for (let i = 0; i < p.photoUris.length; i++) {
        const uri = p.photoUris[i];
        const up = await manufacturingApi.branchOpsUploadLogPhoto({
          uri,
          name: `branch-ops-${p.taskId}-${i}.jpg`,
          type: 'image/jpeg',
        });
        const doc = unwrapData<{ url?: string }>(up.data);
        if (doc.url) photoUrls.push(doc.url);
      }
      const taskRequiresPhoto = task?.requiresPhoto !== false;
      if (taskRequiresPhoto && p.photoUris.length > 0 && photoUrls.length === 0) {
        throw new Error('Photo upload failed — check network and try again');
      }
      let description = p.note?.trim() || undefined;
      if (task?.checklist?.length && p.checklistDone != null) {
        const line = `Checklist: ${p.checklistDone}/${task.checklist.length} items`;
        description = description ? `${line}\n${description}` : line;
      }
      await manufacturingApi.branchOpsCreateLog({
        retailBranchId: branchId,
        catalogItemId: p.taskId,
        eventDate: data.todayISO,
        description,
        amountInr: p.amount,
        invoiceDocUrl: photoUrls[0],
        photoUrls,
      });
      await reload();
    },
    [branchId, data.tasks, data.todayISO, reload],
  );

  return { data, loading, reload, save };
}
