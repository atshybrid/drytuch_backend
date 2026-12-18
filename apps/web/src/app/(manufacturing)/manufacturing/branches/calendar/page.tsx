'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Calendar, Download } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import {
  MfgBtn,
  MfgCard,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgResponsiveTable,
} from '@/components/manufacturing/manufacturing-ui';

const STATUS_STYLE: Record<string, string> = {
  overdue: 'text-rose-700 bg-rose-50',
  due_soon: 'text-amber-800 bg-amber-50',
  upcoming: 'text-stone-600 bg-stone-50',
  done: 'text-emerald-700 bg-emerald-50',
};

const TYPE_LABEL: Record<string, string> = {
  GSTR1: 'GSTR-1',
  GSTR3B: 'GSTR-3B',
  TDS_194H: 'TDS 194H',
  AUTO_EMAIL: 'Auto email',
  AUTO_WHATSAPP: 'WhatsApp',
};

export default function BranchFilingCalendarPage() {
  const q = useQuery({
    queryKey: ['mfg-branch-filing-calendar'],
    queryFn: () => manufacturingApi.branchFilingCalendar(),
  });

  if (q.isLoading) return <MfgLoadingPanel label="Loading calendar…" />;

  const events = q.data?.events ?? [];
  const summary = q.data?.summary;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center gap-3">
        <Link href="/manufacturing/branches" className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader
          title="Filing calendar"
          subtitle="GST · TDS · automated CA reminders (IST)"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <MfgBtn
          variant="secondary"
          size="sm"
          onClick={async () => {
            try {
              const { ics, filename } = await manufacturingApi.downloadBranchFilingCalendarIcs();
              const blob = new Blob([ics], { type: 'text/calendar' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = filename;
              a.click();
              URL.revokeObjectURL(url);
              toast.success('Calendar downloaded — import into Google/Outlook');
            } catch (e) {
              toast.error(e instanceof ApiError ? e.message : 'Export failed');
            }
          }}
        >
          <Download size={14} className="mr-1" /> Download iCal (.ics)
        </MfgBtn>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500 font-semibold">Overdue</p>
          <p className="text-2xl font-bold text-rose-700">{summary?.overdue ?? 0}</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500 font-semibold">Due within 3 days</p>
          <p className="text-2xl font-bold text-amber-800">{summary?.dueSoon ?? 0}</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500 font-semibold">Today (IST)</p>
          <p className="text-lg font-bold">{q.data?.today}</p>
        </MfgCard>
      </div>

      <MfgCard className="overflow-hidden">
        <div className="px-4 py-3 border-b border-stone-100 flex items-center gap-2 font-semibold text-sm">
          <Calendar size={16} /> Upcoming deadlines
        </div>
        <MfgResponsiveTable>
          <thead>
            <tr className="text-left text-2xs uppercase text-stone-500 border-b border-stone-100">
              <th className="px-4 py-2">Due date</th>
              <th className="px-4 py-2">Return month</th>
              <th className="px-4 py-2">Type</th>
              <th className="px-4 py-2">Task</th>
              <th className="px-4 py-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {events.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-stone-500">No events</td>
              </tr>
            ) : (
              events.map((e) => (
                <tr key={e.id} className="border-b border-stone-50 text-sm">
                  <td className="px-4 py-2 tabular-nums">{e.dueDate}</td>
                  <td className="px-4 py-2">{e.returnMonth}</td>
                  <td className="px-4 py-2">{TYPE_LABEL[e.type] ?? e.type}</td>
                  <td className="px-4 py-2">
                    {e.label}
                    {e.automated ? <span className="ml-1 text-2xs text-stone-400">(auto)</span> : null}
                  </td>
                  <td className="px-4 py-2">
                    <span className={`text-2xs font-medium px-2 py-0.5 rounded-full ${STATUS_STYLE[e.status] ?? ''}`}>
                      {e.status.replace('_', ' ')}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </MfgResponsiveTable>
      </MfgCard>

      {q.data?.note ? <p className="text-xs text-stone-500">{q.data.note}</p> : null}
    </div>
  );
}
