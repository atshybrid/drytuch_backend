'use client';

import { FormEvent, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  CheckCircle2,
  Circle,
  Download,
  FileSpreadsheet,
  Pencil,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { workspaceApi } from '@/lib/api/workspace';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';

function monthRange() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1).toLocaleDateString('en-CA', {
    timeZone: 'Asia/Kolkata',
  });
  const to = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return { from, to };
}

const FILING_STEPS = [
  { id: 'gstr1', label: 'Review GSTR-1 summary & SAC breakdown' },
  { id: 'export', label: 'Download CSV for GST portal' },
  { id: 'b2b', label: 'Verify B2B invoices (GSTIN + place of supply)' },
  { id: 'reconcile', label: 'Reconcile collections vs issued invoices' },
  { id: 'file', label: 'File GSTR-1 on GST portal' },
];

export default function WorkspaceAccountingPage() {
  const qc = useQueryClient();
  const { from: defaultFrom, to: defaultTo } = monthRange();
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [gstinFilter, setGstinFilter] = useState('');
  const [doneSteps, setDoneSteps] = useState<string[]>([]);
  const [editCa, setEditCa] = useState<Record<string, unknown> | null>(null);
  const [caEditForm, setCaEditForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    mobile: '',
    mpin: '',
    password: '',
  });
  const [caForm, setCaForm] = useState({
    firstName: '',
    lastName: 'CA',
    email: '',
    mobile: '',
    password: '',
    mpin: '',
  });
  const [mpinForm, setMpinForm] = useState({ currentMpin: '', mpin: '' });

  const { data, isLoading } = useQuery({
    queryKey: ['workspace-gstr1', from, to, gstinFilter],
    queryFn: () => workspaceApi.gstr1Summary(from, to, gstinFilter || undefined),
  });

  const settingsQ = useQuery({
    queryKey: ['workspace-settings-gst-filter'],
    queryFn: workspaceApi.settings,
  });

  const { data: caData } = useQuery({
    queryKey: ['workspace-accountants'],
    queryFn: workspaceApi.accountants,
    retry: false,
  });

  const inviteCa = useMutation({
    mutationFn: (body: typeof caForm) => {
      const mobile = body.mobile.replace(/\D/g, '').slice(0, 10);
      return workspaceApi.inviteAccountant({
        ...body,
        mobile,
        mpin: body.mpin.trim() || mobile.slice(-4),
      });
    },
    onSuccess: (res) => {
      toast.success((res as { message?: string })?.message || 'CA invited');
      setCaForm({
        firstName: '',
        lastName: 'CA',
        email: '',
        mobile: '',
        password: '',
        mpin: '',
      });
      qc.invalidateQueries({ queryKey: ['workspace-accountants'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Invite failed'),
  });

  const updateCa = useMutation({
    mutationFn: () =>
      workspaceApi.updateTeamUser(String(editCa!.id), {
        firstName: caEditForm.firstName,
        lastName: caEditForm.lastName,
        email: caEditForm.email,
        mobile: caEditForm.mobile,
        roleCode: 'ACCOUNTANT',
        ...(caEditForm.mpin ? { mpin: caEditForm.mpin } : {}),
        ...(caEditForm.password ? { password: caEditForm.password } : {}),
      }),
    onSuccess: () => {
      toast.success('CA updated');
      setEditCa(null);
      qc.invalidateQueries({ queryKey: ['workspace-accountants'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Update failed'),
  });

  const removeCa = useMutation({
    mutationFn: (id: string) => workspaceApi.removeTeamUser(id),
    onSuccess: () => {
      toast.success('CA access removed');
      qc.invalidateQueries({ queryKey: ['workspace-accountants'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Remove failed'),
  });

  const changeMpin = useMutation({
    mutationFn: () =>
      workspaceApi.setMpin({
        mpin: mpinForm.mpin,
        ...(mpinForm.currentMpin ? { currentMpin: mpinForm.currentMpin } : {}),
      }),
    onSuccess: () => {
      toast.success('MPIN updated');
      setMpinForm({ currentMpin: '', mpin: '' });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'MPIN update failed'),
  });

  const summary = (data?.summary ?? {}) as Record<string, number>;
  const property = (data?.property ?? {}) as Record<string, string>;
  const sacBreakdown = (data?.sacBreakdown ?? []) as Array<Record<string, unknown>>;
  const invoices = (data?.invoices ?? []) as Array<Record<string, unknown>>;
  const cashCollectExcluded = Number(data?.cashCollectExcluded ?? 0);
  const accountants = (caData?.users ?? []) as Array<Record<string, unknown>>;
  const gstEntities = useMemo(() => {
    const s = settingsQ.data?.settings as Record<string, unknown> | undefined;
    const primary = {
      gstin: String(s?.gstin ?? ''),
      legalName: String(s?.legalName ?? s?.propertyName ?? 'Primary'),
    };
    const extra = Array.isArray(s?.gstRegistrations)
      ? (s.gstRegistrations as Array<Record<string, unknown>>).map((r) => ({
          gstin: String(r.gstin ?? ''),
          legalName: String(r.legalName ?? r.gstin ?? ''),
        }))
      : [];
    const all = [primary, ...extra].filter((e) => e.gstin);
    const seen = new Set<string>();
    return all.filter((e) => {
      if (seen.has(e.gstin)) return false;
      seen.add(e.gstin);
      return true;
    });
  }, [settingsQ.data]);

  const exportCsv = useMemo(
    () => () => {
      void workspaceApi.downloadGstr1Csv(from, to, gstinFilter || undefined);
      setDoneSteps((s) => (s.includes('export') ? s : [...s, 'export']));
    },
    [from, to, gstinFilter],
  );

  function onInviteCa(e: FormEvent) {
    e.preventDefault();
    inviteCa.mutate(caForm);
  }

  function toggleStep(id: string) {
    setDoneSteps((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  const progress = Math.round((doneSteps.length / FILING_STEPS.length) * 100);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-950 via-blue-900 to-slate-900 p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-200/90">
              CA portal · GST compliance
            </p>
            <h1 className="mt-1 text-2xl font-bold">GSTR-1 & accounts</h1>
            <p className="mt-2 max-w-xl text-sm text-blue-100/90">
              Outward supplies SAC 997212 · entity-wise export · filing checklist for your CA
            </p>
          </div>
          <div className="rounded-xl bg-white/10 px-4 py-3 text-right backdrop-blur">
            <p className="text-xs text-blue-200">Filing progress</p>
            <p className="text-2xl font-bold">{progress}%</p>
          </div>
        </div>
        {property.gstin && (
          <p className="mt-4 text-sm text-blue-100">
            Primary GSTIN: <strong className="text-white">{property.gstin}</strong>
            {property.legalName ? ` · ${property.legalName}` : ''}
          </p>
        )}
        {cashCollectExcluded > 0 && (
          <p className="mt-2 text-xs text-amber-200">
            {cashCollectExcluded} cash-collection bill(s) hidden — unregistered tenants until bank
            payment
          </p>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-1">
          <h2 className="mb-3 flex items-center gap-2 font-semibold text-blue-950">
            <CheckCircle2 size={18} /> Filing checklist
          </h2>
          <ul className="space-y-2">
            {FILING_STEPS.map((step) => {
              const done = doneSteps.includes(step.id);
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => toggleStep(step.id)}
                  className="flex w-full items-start gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-slate-50"
                >
                  {done ? (
                    <CheckCircle2 size={18} className="shrink-0 text-emerald-600" />
                  ) : (
                    <Circle size={18} className="shrink-0 text-slate-300" />
                  )}
                  <span className={done ? 'text-slate-500' : 'text-slate-800'}>{step.label}</span>
                </button>
              );
            })}
          </ul>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2">
          <h2 className="mb-3 flex items-center gap-2 font-semibold text-blue-950">
            <BarChart3 size={18} /> Period & export
          </h2>
          <div className="grid gap-3 sm:grid-cols-4">
            <label className="text-xs text-slate-500">
              From
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs text-slate-500">
              To
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs text-slate-500 sm:col-span-2">
              GST entity (multi-space filter)
              <select
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                value={gstinFilter}
                onChange={(e) => setGstinFilter(e.target.value)}
              >
                <option value="">All GSTINs combined</option>
                {gstEntities.map((e) => (
                  <option key={e.gstin} value={e.gstin}>
                    {e.legalName} · {e.gstin}
                  </option>
                ))}
              </select>
            </label>
            <div className="sm:col-span-4 flex flex-wrap items-end gap-2">
              <button
                type="button"
                onClick={exportCsv}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
              >
                <Download size={16} /> GSTR-1 CSV
              </button>
              <button
                type="button"
                onClick={() => toggleStep('gstr1')}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
              >
                Mark reviewed
              </button>
            </div>
          </div>
        </div>
      </div>

      {isLoading ? (
        <p className="text-slate-500">Loading GST summary…</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Invoices', value: summary.invoiceCount ?? 0, icon: FileSpreadsheet },
              { label: 'Taxable', value: formatInr(summary.taxable ?? 0), icon: BarChart3 },
              { label: 'Output tax', value: formatInr(summary.outputTax ?? 0), icon: BarChart3 },
              { label: 'Total', value: formatInr(summary.total ?? 0), icon: BarChart3 },
            ].map((s) => (
              <div
                key={s.label}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <p className="text-xs text-slate-500">{s.label}</p>
                <p className="text-xl font-bold text-blue-950">{s.value}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="mb-3 font-semibold text-blue-950">CGST / SGST / IGST</h2>
              <dl className="grid grid-cols-3 gap-2 text-sm">
                <div>
                  <dt className="text-slate-500">CGST</dt>
                  <dd className="font-medium">{formatInr(summary.cgst ?? 0)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">SGST</dt>
                  <dd className="font-medium">{formatInr(summary.sgst ?? 0)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">IGST</dt>
                  <dd className="font-medium">{formatInr(summary.igst ?? 0)}</dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="mb-3 font-semibold text-blue-950">SAC breakdown</h2>
              {sacBreakdown.length === 0 ? (
                <p className="text-sm text-slate-500">No lines in period</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {sacBreakdown.map((s) => (
                    <li key={String(s.sacCode)} className="flex justify-between gap-2">
                      <span>
                        {String(s.sacCode)} · {String(s.description).slice(0, 40)}
                      </span>
                      <span className="font-medium">{formatInr(Number(s.taxable))}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full text-sm">
              <thead className="border-b bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-2">Invoice</th>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Lessee</th>
                  <th className="px-3 py-2">Taxable</th>
                  <th className="px-3 py-2">Tax</th>
                  <th className="px-3 py-2">Total</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={String(inv.id)} className="border-b border-slate-100">
                    <td className="px-3 py-2 font-medium">{String(inv.invoiceNo)}</td>
                    <td className="px-3 py-2">{String(inv.date).slice(0, 10)}</td>
                    <td className="px-3 py-2">{String(inv.lesseeName)}</td>
                    <td className="px-3 py-2">{formatInr(Number(inv.taxable))}</td>
                    <td className="px-3 py-2">
                      {formatInr(Number(inv.cgst) + Number(inv.sgst) + Number(inv.igst))}
                    </td>
                    <td className="px-3 py-2">{formatInr(Number(inv.total))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-2 flex items-center gap-2 font-semibold text-blue-950">
          <Users size={18} /> CA / Accountant access
        </h2>
        <p className="mb-4 text-sm text-slate-600">
          Invite your CA — they sign in at /login with mobile + MPIN and see this dashboard only.
        </p>
        {accountants.length > 0 && (
          <div className="mb-4 overflow-x-auto rounded-lg border border-slate-100">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Email</th>
                  <th className="px-3 py-2">Mobile</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {accountants.map((u) => (
                  <tr key={String(u.id)} className="border-t border-slate-100">
                    <td className="px-3 py-2">
                      {String(u.firstName)} {String(u.lastName)}
                    </td>
                    <td className="px-3 py-2 text-xs">{String(u.email)}</td>
                    <td className="px-3 py-2 text-xs">{String(u.mobile)}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-1">
                        <button
                          type="button"
                          className="rounded p-1 hover:bg-slate-100"
                          onClick={() => {
                            setEditCa(u);
                            setCaEditForm({
                              firstName: String(u.firstName ?? ''),
                              lastName: String(u.lastName ?? ''),
                              email: String(u.email ?? ''),
                              mobile: String(u.mobile ?? ''),
                              mpin: '',
                              password: '',
                            });
                          }}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="rounded p-1 text-red-500 hover:bg-red-50"
                          onClick={() => {
                            if (confirm('Remove CA access?')) removeCa.mutate(String(u.id));
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mb-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-sm font-semibold text-slate-800">Update your MPIN</p>
          <p className="mt-1 text-xs text-slate-500">
            CA login uses mobile + MPIN. Default is last 4 digits of mobile — change here anytime.
          </p>
          <form
            className="mt-3 grid gap-2 sm:grid-cols-3"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              changeMpin.mutate();
            }}
          >
            <input
              placeholder="Current MPIN (if set)"
              value={mpinForm.currentMpin}
              onChange={(e) =>
                setMpinForm({ ...mpinForm, currentMpin: e.target.value.replace(/\D/g, '').slice(0, 6) })
              }
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              required
              placeholder="New MPIN (4–6 digits)"
              value={mpinForm.mpin}
              onChange={(e) =>
                setMpinForm({ ...mpinForm, mpin: e.target.value.replace(/\D/g, '').slice(0, 6) })
              }
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={changeMpin.isPending}
              className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white"
            >
              Update MPIN
            </button>
          </form>
        </div>
        <form onSubmit={onInviteCa} className="grid gap-3 md:grid-cols-3">
          <input
            required
            placeholder="First name"
            value={caForm.firstName}
            onChange={(e) => setCaForm({ ...caForm, firstName: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            required
            type="email"
            placeholder="Email"
            value={caForm.email}
            onChange={(e) => setCaForm({ ...caForm, email: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            placeholder="Mobile"
            value={caForm.mobile}
            onChange={(e) => {
              const mobile = e.target.value.replace(/\D/g, '').slice(0, 10);
              const last4 = mobile.length >= 4 ? mobile.slice(-4) : '';
              setCaForm((f) => ({
                ...f,
                mobile,
                mpin: f.mpin === '' || f.mpin === f.mobile.slice(-4) ? last4 : f.mpin,
              }));
            }}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            required
            type="password"
            placeholder="Password"
            value={caForm.password}
            onChange={(e) => setCaForm({ ...caForm, password: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            placeholder="MPIN (default: last 4 of mobile)"
            value={caForm.mpin}
            onChange={(e) =>
              setCaForm({ ...caForm, mpin: e.target.value.replace(/\D/g, '').slice(0, 6) })
            }
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={inviteCa.isPending}
            className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
          >
            Invite CA
          </button>
        </form>
      </div>

      {editCa && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-xl"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              updateCa.mutate();
            }}
          >
            <h2 className="font-bold">Edit CA</h2>
            <input
              required
              placeholder="First name"
              value={caEditForm.firstName}
              onChange={(e) => setCaEditForm({ ...caEditForm, firstName: e.target.value })}
              className="w-full rounded-lg border px-3 py-2 text-sm"
            />
            <input
              required
              type="email"
              value={caEditForm.email}
              onChange={(e) => setCaEditForm({ ...caEditForm, email: e.target.value })}
              className="w-full rounded-lg border px-3 py-2 text-sm"
            />
            <input
              required
              value={caEditForm.mobile}
              onChange={(e) => setCaEditForm({ ...caEditForm, mobile: e.target.value })}
              className="w-full rounded-lg border px-3 py-2 text-sm"
            />
            <input
              placeholder="New MPIN (optional)"
              value={caEditForm.mpin}
              onChange={(e) => setCaEditForm({ ...caEditForm, mpin: e.target.value })}
              className="w-full rounded-lg border px-3 py-2 text-sm"
            />
            <input
              type="password"
              placeholder="New password (optional)"
              value={caEditForm.password}
              onChange={(e) => setCaEditForm({ ...caEditForm, password: e.target.value })}
              className="w-full rounded-lg border px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={updateCa.isPending}
                className="flex-1 rounded-lg bg-blue-900 py-2 text-sm text-white"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setEditCa(null)}
                className="flex-1 rounded-lg border py-2 text-sm"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
