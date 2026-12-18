'use client';

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Settings } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgLoadingPanel,
  MfgPageHeader,
} from '@/components/manufacturing/manufacturing-ui';

export default function BranchSettingsPage() {
  const qc = useQueryClient();

  const configQ = useQuery({
    queryKey: ['mfg-branch-config'],
    queryFn: () => manufacturingApi.branchConfig(),
  });

  const [threshold, setThreshold] = useState('10');
  const [reorderAlertEnabled, setReorderAlertEnabled] = useState(false);
  const [reorderAlertPhone, setReorderAlertPhone] = useState('');
  const [reorderAlertHour, setReorderAlertHour] = useState('9');
  const [monthlyPlEmailEnabled, setMonthlyPlEmailEnabled] = useState(false);
  const [monthlyPlEmailTo, setMonthlyPlEmailTo] = useState('');
  const [monthlyPlEmailDay, setMonthlyPlEmailDay] = useState('3');
  const [gstFilingEmailEnabled, setGstFilingEmailEnabled] = useState(false);
  const [gstFilingEmailTo, setGstFilingEmailTo] = useState('');
  const [gstFilingEmailDay, setGstFilingEmailDay] = useState('5');
  const [gstFilingReminderEnabled, setGstFilingReminderEnabled] = useState(false);
  const [gstFilingReminderPhone, setGstFilingReminderPhone] = useState('');
  const [gstFilingReminderDay, setGstFilingReminderDay] = useState('8');
  const [commissionAutoFinalizeEnabled, setCommissionAutoFinalizeEnabled] = useState(false);
  const [commissionAutoFinalizeDay, setCommissionAutoFinalizeDay] = useState('2');
  const [autoDispatchReorderTransfers, setAutoDispatchReorderTransfers] = useState(false);
  const [monthlyNetworkSalesBudget, setMonthlyNetworkSalesBudget] = useState('');
  const [monthlyNetworkProfitBudget, setMonthlyNetworkProfitBudget] = useState('');
  const [weeklyDigestEmailEnabled, setWeeklyDigestEmailEnabled] = useState(false);
  const [weeklyDigestEmailTo, setWeeklyDigestEmailTo] = useState('');
  const [weeklyDigestWeekday, setWeeklyDigestWeekday] = useState('1');

  useEffect(() => {
    const cfg = configQ.data?.branchConfig;
    if (!cfg) return;
    if (cfg.lowStockThreshold != null) setThreshold(String(cfg.lowStockThreshold));
    setReorderAlertEnabled(cfg.reorderAlertEnabled === true);
    setReorderAlertPhone(cfg.reorderAlertPhone ?? '');
    setReorderAlertHour(String(cfg.reorderAlertHour ?? 9));
    setMonthlyPlEmailEnabled(cfg.monthlyPlEmailEnabled === true);
    setMonthlyPlEmailTo(cfg.monthlyPlEmailTo ?? '');
    setMonthlyPlEmailDay(String(cfg.monthlyPlEmailDay ?? 3));
    setGstFilingEmailEnabled(cfg.gstFilingEmailEnabled === true);
    setGstFilingEmailTo(cfg.gstFilingEmailTo ?? '');
    setGstFilingEmailDay(String(cfg.gstFilingEmailDay ?? 5));
    setGstFilingReminderEnabled(cfg.gstFilingReminderEnabled === true);
    setGstFilingReminderPhone(cfg.gstFilingReminderPhone ?? '');
    setGstFilingReminderDay(String(cfg.gstFilingReminderDay ?? 8));
    setCommissionAutoFinalizeEnabled(cfg.commissionAutoFinalizeEnabled === true);
    setCommissionAutoFinalizeDay(String(cfg.commissionAutoFinalizeDay ?? 2));
    setAutoDispatchReorderTransfers(cfg.autoDispatchReorderTransfers === true);
    setMonthlyNetworkSalesBudget(String(cfg.monthlyNetworkSalesBudget ?? 0));
    setMonthlyNetworkProfitBudget(String(cfg.monthlyNetworkProfitBudget ?? 0));
    setWeeklyDigestEmailEnabled(cfg.weeklyDigestEmailEnabled === true);
    setWeeklyDigestEmailTo(cfg.weeklyDigestEmailTo ?? '');
    setWeeklyDigestWeekday(String(cfg.weeklyDigestWeekday ?? 1));
  }, [configQ.data?.branchConfig]);

  const saveAllM = useMutation({
    mutationFn: () =>
      manufacturingApi.updateBranchConfig({
        lowStockThreshold: Number(threshold),
        reorderAlertEnabled,
        reorderAlertPhone: reorderAlertPhone.trim() || undefined,
        reorderAlertHour: Number(reorderAlertHour),
        monthlyPlEmailEnabled,
        monthlyPlEmailTo: monthlyPlEmailTo.trim() || undefined,
        monthlyPlEmailDay: Number(monthlyPlEmailDay),
        gstFilingEmailEnabled,
        gstFilingEmailTo: gstFilingEmailTo.trim() || undefined,
        gstFilingEmailDay: Number(gstFilingEmailDay),
        gstFilingReminderEnabled,
        gstFilingReminderPhone: gstFilingReminderPhone.trim() || undefined,
        gstFilingReminderDay: Number(gstFilingReminderDay),
        commissionAutoFinalizeEnabled,
        commissionAutoFinalizeDay: Number(commissionAutoFinalizeDay),
        autoDispatchReorderTransfers,
        monthlyNetworkSalesBudget: Number(monthlyNetworkSalesBudget) || 0,
        monthlyNetworkProfitBudget: Number(monthlyNetworkProfitBudget) || 0,
        weeklyDigestEmailEnabled,
        weeklyDigestEmailTo: weeklyDigestEmailTo.trim() || undefined,
        weeklyDigestWeekday: Number(weeklyDigestWeekday),
      }),
    onSuccess: () => {
      toast.success('Settings saved');
      qc.invalidateQueries({ queryKey: ['mfg-branch-config'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const digestEmailM = useMutation({
    mutationFn: () => manufacturingApi.emailBranchWeeklyDigest(),
    onSuccess: (data) => {
      toast.success(`Test digest sent to ${data.to ?? 'recipient'}`);
      qc.invalidateQueries({ queryKey: ['mfg-branch-config'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Email failed'),
  });

  if (configQ.isLoading) return <MfgLoadingPanel label="Loading settings…" />;

  if (!configQ.data?.branchConfig?.enabled) {
    return (
      <div className="p-6 space-y-3">
        <p className="text-stone-600">Enable retail branches from the dashboard first.</p>
        <Link href="/manufacturing/branches" className="text-emerald-800 underline">← Dashboard</Link>
      </div>
    );
  }

  const cfg = configQ.data.branchConfig;

  return (
    <div className="space-y-6 pb-8 max-w-3xl">
      <div className="flex items-center gap-3">
        <Link href="/manufacturing/branches" className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader
          title="Branch settings"
          subtitle="Stock alerts, automation emails, budgets — saved together"
          action={
            <MfgBtn onClick={() => saveAllM.mutate()} disabled={saveAllM.isPending}>
              Save all settings
            </MfgBtn>
          }
        />
      </div>

      <MfgCard className="p-5 space-y-4">
        <p className="font-semibold text-sm flex items-center gap-2"><Settings size={16} /> Stock alerts</p>
        <div className="flex flex-wrap gap-3 items-end">
          <MfgField label="Low stock threshold (units per SKU)">
            <MfgInput type="number" min={0} value={threshold} onChange={(e) => setThreshold(e.target.value)} className="w-28" />
          </MfgField>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={reorderAlertEnabled} onChange={(e) => setReorderAlertEnabled(e.target.checked)} />
          Daily WhatsApp reorder alert (IST)
        </label>
        <div className="flex flex-wrap gap-3 items-end">
          <MfgField label="Hour (0–23)">
            <MfgInput type="number" min={0} max={23} value={reorderAlertHour} onChange={(e) => setReorderAlertHour(e.target.value)} className="w-20" disabled={!reorderAlertEnabled} />
          </MfgField>
          <MfgField label="Phone (optional)">
            <MfgInput value={reorderAlertPhone} onChange={(e) => setReorderAlertPhone(e.target.value)} className="w-40" disabled={!reorderAlertEnabled} />
          </MfgField>
        </div>
        {cfg.reorderAlertLastSentDate ? <p className="text-2xs text-stone-500">Last alert: {cfg.reorderAlertLastSentDate}</p> : null}
      </MfgCard>

      <MfgCard className="p-5 space-y-4">
        <p className="font-semibold text-sm">Transfers</p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={autoDispatchReorderTransfers} onChange={(e) => setAutoDispatchReorderTransfers(e.target.checked)} />
          Auto-approve & dispatch when creating reorder drafts
        </label>
      </MfgCard>

      <MfgCard className="p-5 space-y-4">
        <p className="font-semibold text-sm">Network budget (defaults)</p>
        <div className="flex flex-wrap gap-3 items-end">
          <MfgField label="Monthly sales (₹)">
            <MfgInput type="number" min={0} value={monthlyNetworkSalesBudget} onChange={(e) => setMonthlyNetworkSalesBudget(e.target.value)} className="w-36" />
          </MfgField>
          <MfgField label="Monthly profit (₹)">
            <MfgInput type="number" min={0} value={monthlyNetworkProfitBudget} onChange={(e) => setMonthlyNetworkProfitBudget(e.target.value)} className="w-36" />
          </MfgField>
          <Link href="/manufacturing/branches/budget" className="text-sm text-emerald-800 underline">Open budget report</Link>
        </div>
      </MfgCard>

      <MfgCard className="p-5 space-y-4">
        <p className="font-semibold text-sm">Monthly CA performance email</p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={monthlyPlEmailEnabled} onChange={(e) => setMonthlyPlEmailEnabled(e.target.checked)} />
          Enabled (prior month)
        </label>
        <div className="flex flex-wrap gap-3">
          <MfgField label="Email"><MfgInput type="email" value={monthlyPlEmailTo} onChange={(e) => setMonthlyPlEmailTo(e.target.value)} className="w-52" disabled={!monthlyPlEmailEnabled} /></MfgField>
          <MfgField label="Day (1–28)"><MfgInput type="number" min={1} max={28} value={monthlyPlEmailDay} onChange={(e) => setMonthlyPlEmailDay(e.target.value)} className="w-16" disabled={!monthlyPlEmailEnabled} /></MfgField>
        </div>
      </MfgCard>

      <MfgCard className="p-5 space-y-4">
        <p className="font-semibold text-sm">GST filing pack email</p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={gstFilingEmailEnabled} onChange={(e) => setGstFilingEmailEnabled(e.target.checked)} />
          Monthly email with CSV attachments
        </label>
        <div className="flex flex-wrap gap-3">
          <MfgField label="CA email"><MfgInput type="email" value={gstFilingEmailTo} onChange={(e) => setGstFilingEmailTo(e.target.value)} className="w-52" disabled={!gstFilingEmailEnabled} /></MfgField>
          <MfgField label="Day (1–28)"><MfgInput type="number" min={1} max={28} value={gstFilingEmailDay} onChange={(e) => setGstFilingEmailDay(e.target.value)} className="w-16" disabled={!gstFilingEmailEnabled} /></MfgField>
        </div>
      </MfgCard>

      <MfgCard className="p-5 space-y-4">
        <p className="font-semibold text-sm">GST WhatsApp reminder</p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={gstFilingReminderEnabled} onChange={(e) => setGstFilingReminderEnabled(e.target.checked)} />
          Enabled
        </label>
        <div className="flex flex-wrap gap-3">
          <MfgField label="Phone"><MfgInput type="tel" value={gstFilingReminderPhone} onChange={(e) => setGstFilingReminderPhone(e.target.value)} className="w-40" disabled={!gstFilingReminderEnabled} /></MfgField>
          <MfgField label="Day (1–28)"><MfgInput type="number" min={1} max={28} value={gstFilingReminderDay} onChange={(e) => setGstFilingReminderDay(e.target.value)} className="w-16" disabled={!gstFilingReminderEnabled} /></MfgField>
        </div>
      </MfgCard>

      <MfgCard className="p-5 space-y-4">
        <p className="font-semibold text-sm">Partner commission auto-finalize</p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={commissionAutoFinalizeEnabled} onChange={(e) => setCommissionAutoFinalizeEnabled(e.target.checked)} />
          Auto-finalize prior month
        </label>
        <MfgField label="Day (1–28)">
          <MfgInput type="number" min={1} max={28} value={commissionAutoFinalizeDay} onChange={(e) => setCommissionAutoFinalizeDay(e.target.value)} className="w-16" disabled={!commissionAutoFinalizeEnabled} />
        </MfgField>
      </MfgCard>

      <MfgCard className="p-5 space-y-4">
        <p className="font-semibold text-sm">Weekly digest email</p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={weeklyDigestEmailEnabled} onChange={(e) => setWeeklyDigestEmailEnabled(e.target.checked)} />
          Enabled
        </label>
        <div className="flex flex-wrap gap-3 items-end">
          <MfgField label="Email"><MfgInput type="email" value={weeklyDigestEmailTo} onChange={(e) => setWeeklyDigestEmailTo(e.target.value)} className="w-52" disabled={!weeklyDigestEmailEnabled} /></MfgField>
          <MfgField label="Weekday (1=Mon)"><MfgInput type="number" min={1} max={7} value={weeklyDigestWeekday} onChange={(e) => setWeeklyDigestWeekday(e.target.value)} className="w-16" disabled={!weeklyDigestEmailEnabled} /></MfgField>
          <MfgBtn size="sm" variant="secondary" disabled={digestEmailM.isPending || !weeklyDigestEmailTo.trim()} onClick={() => digestEmailM.mutate()}>Send test</MfgBtn>
        </div>
      </MfgCard>

      <div className="flex justify-end">
        <MfgBtn onClick={() => saveAllM.mutate()} disabled={saveAllM.isPending}>Save all settings</MfgBtn>
      </div>
    </div>
  );
}
