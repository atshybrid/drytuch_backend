'use client';

import { useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, FileText, Trash2, Upload, Briefcase, Wallet, CalendarDays } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import { MfgBtn, MfgInput, MfgSelect } from '@/components/manufacturing/manufacturing-ui';
import { HrmGlassFormSection } from '../hrm/hrm-glass-ui';
import {
  buildChecklistRows,
  EMPLOYEE_EXTRA_DOC_TYPES,
  EMPLOYEE_KYC_CHECKLIST,
  type EmployeeDocType,
  type StoredEmployeeDoc,
} from './employee-document-catalog';

function toastErr(e: unknown, fallback: string) {
  toast.error(e instanceof ApiError ? e.message : e instanceof Error ? e.message : fallback);
}

function statusChip(status: string, expiry: string) {
  if (status === 'missing') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-2xs font-bold text-stone-600">
        Missing
      </span>
    );
  }
  if (status === 'expired' || expiry === 'expired') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-2xs font-bold text-rose-700">
        <AlertCircle className="h-3 w-3" /> Expired
      </span>
    );
  }
  if (expiry === 'soon') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-2xs font-bold text-amber-800">
        Expires soon
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-2xs font-bold text-emerald-800">
      <CheckCircle2 className="h-3 w-3" /> On file
    </span>
  );
}

export function EmployeeHrWorkspace({
  employeeId,
  detail,
}: {
  employeeId: string;
  detail?: Record<string, unknown>;
}) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [docForm, setDocForm] = useState({
    docType: 'AADHAAR' as EmployeeDocType,
    title: '',
    expiresAt: '',
  });
  const [expForm, setExpForm] = useState({ companyName: '', roleTitle: '', fromDate: '', toDate: '' });
  const [advanceForm, setAdvanceForm] = useState({ amount: '', reason: '' });

  const documents = (detail?.documents as StoredEmployeeDoc[]) ?? [];
  const checklist = useMemo(() => buildChecklistRows(documents), [documents]);
  const checklistDone = checklist.filter((c) => c.status === 'on_file').length;

  const uploadTypes = useMemo(() => {
    const core = EMPLOYEE_KYC_CHECKLIST.map((c) => ({ value: c.docType, label: c.label }));
    return [...core, ...EMPLOYEE_EXTRA_DOC_TYPES];
  }, []);

  const supportsExpiry = EMPLOYEE_KYC_CHECKLIST.find((c) => c.docType === docForm.docType)?.supportsExpiry
    || docForm.docType === 'AGREEMENT';

  const experiences =
    (detail?.experiences as { id: string; companyName: string; roleTitle: string }[]) ?? [];
  const balances =
    (detail?.leaveBalances as { remaining: number; leaveType: { code: string; name: string } }[]) ?? [];
  const advances = (detail?.advances as { amount: number; recoveredAmount: number; reason?: string }[]) ?? [];

  const addDoc = useMutation({
    mutationFn: async (file: File) => {
      const up = await manufacturingApi.uploadHrmDocument(file);
      return manufacturingApi.addEmployeeDocument(employeeId, {
        docType: docForm.docType,
        title: docForm.title || file.name,
        fileUrl: up.url,
        fileName: up.fileName,
        ...(docForm.expiresAt ? { expiresAt: docForm.expiresAt } : {}),
      });
    },
    onSuccess: async () => {
      toast.success('Document saved');
      setDocForm((prev) => ({ ...prev, title: '', expiresAt: '' }));
      await qc.invalidateQueries({ queryKey: ['mfg-employee', employeeId], refetchType: 'active' });
    },
    onError: (e) => toastErr(e, 'Upload failed'),
  });

  const removeDoc = useMutation({
    mutationFn: (docId: string) => manufacturingApi.deleteEmployeeDocument(employeeId, docId),
    onSuccess: () => {
      toast.success('Document removed');
      qc.invalidateQueries({ queryKey: ['mfg-employee', employeeId] });
    },
    onError: (e) => toastErr(e, 'Delete failed'),
  });

  const addExp = useMutation({
    mutationFn: () => manufacturingApi.addEmployeeExperience(employeeId, expForm),
    onSuccess: () => {
      toast.success('Experience added');
      setExpForm({ companyName: '', roleTitle: '', fromDate: '', toDate: '' });
      qc.invalidateQueries({ queryKey: ['mfg-employee', employeeId] });
    },
    onError: (e) => toastErr(e, 'Failed'),
  });

  const addAdvance = useMutation({
    mutationFn: () =>
      manufacturingApi.createHrmAdvance({
        employeeId,
        amount: Number(advanceForm.amount),
        reason: advanceForm.reason,
      }),
    onSuccess: () => {
      toast.success('Advance recorded');
      setAdvanceForm({ amount: '', reason: '' });
      qc.invalidateQueries({ queryKey: ['mfg-employee', employeeId] });
    },
    onError: (e) => toastErr(e, 'Failed'),
  });

  const extraDocs = documents.filter(
    (d) => !EMPLOYEE_KYC_CHECKLIST.some((c) => c.docType === d.docType),
  );

  return (
    <div className="space-y-5 pt-2">
      <HrmGlassFormSection
        id="hr-documents"
        title="Documents & KYC"
        description="Checklist for ID card and payroll compliance. Profile photo is for the printed ID — face attendance photo is separate."
        accent="sky"
        columns={1}
      >
        <div className="rounded-2xl border border-stone-200/90 bg-white/90 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 px-4 py-3 bg-stone-50/80">
            <p className="text-sm font-semibold text-stone-800">Document checklist</p>
            <p className="text-xs font-medium text-stone-500 tabular-nums">
              {checklistDone} / {checklist.length} complete
            </p>
          </div>
          <ul className="divide-y divide-stone-100">
            {checklist.map((row) => (
              <li key={row.docType} className="flex flex-wrap items-start gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-stone-900">{row.label}</p>
                  {row.hint ? <p className="text-2xs text-stone-500 mt-0.5">{row.hint}</p> : null}
                  {row.latest ? (
                    <a
                      href={row.latest.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-emerald-800 font-medium hover:underline mt-1 inline-block truncate max-w-full"
                    >
                      {row.latest.title}
                    </a>
                  ) : null}
                  {row.latest?.expiresAt ? (
                    <p className="text-2xs text-stone-500 mt-0.5">
                      Valid till {row.latest.expiresAt.slice(0, 10)}
                    </p>
                  ) : null}
                </div>
                {statusChip(row.status, row.expiry)}
                <MfgBtn
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setDocForm({ docType: row.docType, title: row.label, expiresAt: '' });
                    fileRef.current?.click();
                  }}
                >
                  {row.latest ? 'Replace' : 'Upload'}
                </MfgBtn>
              </li>
            ))}
          </ul>
        </div>

        <div className="grid gap-4 lg:grid-cols-[1fr_1fr] mt-4">
          <div className="rounded-2xl border-2 border-dashed border-sky-200/80 bg-sky-50/40 p-5">
            <Upload className="h-7 w-7 text-sky-600/80" />
            <p className="mt-2 text-sm font-semibold text-stone-800">Upload document</p>
            <p className="text-xs text-stone-500 mt-1">PDF, JPG or PNG — max 10 MB</p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <MfgSelect
                value={docForm.docType}
                onChange={(e) =>
                  setDocForm({
                    ...docForm,
                    docType: e.target.value as EmployeeDocType,
                    expiresAt: '',
                  })
                }
              >
                {uploadTypes.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </MfgSelect>
              <MfgInput
                placeholder="Title (optional)"
                value={docForm.title}
                onChange={(e) => setDocForm({ ...docForm, title: e.target.value })}
              />
              {supportsExpiry ? (
                <MfgInput
                  type="date"
                  className="sm:col-span-2"
                  aria-label="Expiry date"
                  value={docForm.expiresAt}
                  onChange={(e) => setDocForm({ ...docForm, expiresAt: e.target.value })}
                />
              ) : null}
            </div>
            {supportsExpiry ? (
              <p className="text-2xs text-stone-500 mt-2">Add expiry date when the document has one (Aadhaar, PAN, bank, agreement).</p>
            ) : null}
            <input
              ref={fileRef}
              type="file"
              accept="image/*,.pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) addDoc.mutate(f);
                e.target.value = '';
              }}
            />
            <MfgBtn
              className="mt-3"
              variant="secondary"
              onClick={() => fileRef.current?.click()}
              disabled={addDoc.isPending}
            >
              Choose file
            </MfgBtn>
          </div>

          <ul className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {extraDocs.length === 0 ? (
              <li className="text-sm text-stone-500 py-8 text-center rounded-xl bg-stone-50/80">
                No other documents
              </li>
            ) : (
              extraDocs.map((d) => (
                <li
                  key={d.id}
                  className="flex items-center gap-3 rounded-xl border border-stone-200/80 bg-white/90 px-3 py-2.5 shadow-sm"
                >
                  <FileText className="h-5 w-5 text-sky-700 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <a
                      href={d.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-semibold text-emerald-900 hover:underline truncate block"
                    >
                      {d.title}
                    </a>
                    <p className="text-2xs text-stone-500">{d.docType.replace(/_/g, ' ')}</p>
                  </div>
                  <button
                    type="button"
                    className="p-2 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50"
                    onClick={() => removeDoc.mutate(d.id)}
                    aria-label="Remove document"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      </HrmGlassFormSection>

      <div className="grid gap-5 lg:grid-cols-2">
        <HrmGlassFormSection
          id="hr-experience"
          title="Prior experience"
          description="Optional work history for HR records"
          accent="amber"
          columns={1}
        >
          <div className="space-y-2">
            <MfgInput
              placeholder="Company name"
              value={expForm.companyName}
              onChange={(e) => setExpForm({ ...expForm, companyName: e.target.value })}
            />
            <MfgInput
              placeholder="Role / designation"
              value={expForm.roleTitle}
              onChange={(e) => setExpForm({ ...expForm, roleTitle: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2">
              <MfgInput
                type="date"
                value={expForm.fromDate}
                onChange={(e) => setExpForm({ ...expForm, fromDate: e.target.value })}
              />
              <MfgInput
                type="date"
                value={expForm.toDate}
                onChange={(e) => setExpForm({ ...expForm, toDate: e.target.value })}
              />
            </div>
            <MfgBtn
              size="sm"
              onClick={() => addExp.mutate()}
              disabled={!expForm.companyName || !expForm.roleTitle}
            >
              <Briefcase className="h-4 w-4 mr-1" /> Add experience
            </MfgBtn>
          </div>
          <ul className="text-sm space-y-2 mt-2">
            {experiences.map((x) => (
              <li key={x.id} className="rounded-lg bg-stone-50 px-3 py-2 text-stone-700">
                <span className="font-medium">{x.roleTitle}</span> @ {x.companyName}
              </li>
            ))}
          </ul>
        </HrmGlassFormSection>

        <HrmGlassFormSection
          id="hr-payroll-extras"
          title="Leave & advances"
          description="Balances and salary advance — recovered in payroll"
          columns={1}
        >
          <div className="flex items-center gap-2 text-sm text-stone-700">
            <CalendarDays className="h-4 w-4 text-emerald-700" />
            <span className="font-medium">Leave balance</span>
          </div>
          <ul className="text-sm space-y-1 mb-4">
            {balances.length === 0 ? (
              <li className="text-stone-400 text-xs">Initialize from HR → Leave tab</li>
            ) : (
              balances.map((b, i) => (
                <li key={i} className="flex justify-between rounded-lg bg-emerald-50/60 px-3 py-1.5">
                  <span>{b.leaveType.name}</span>
                  <span className="font-semibold tabular-nums">{Number(b.remaining)} d</span>
                </li>
              ))
            )}
          </ul>
          <div className="flex items-center gap-2 text-sm text-stone-700 mt-2">
            <Wallet className="h-4 w-4 text-amber-700" />
            <span className="font-medium">Record advance</span>
          </div>
          <MfgInput
            type="number"
            placeholder="Amount ₹"
            value={advanceForm.amount}
            onChange={(e) => setAdvanceForm({ ...advanceForm, amount: e.target.value })}
          />
          <MfgInput
            placeholder="Reason"
            value={advanceForm.reason}
            onChange={(e) => setAdvanceForm({ ...advanceForm, reason: e.target.value })}
          />
          <MfgBtn size="sm" onClick={() => addAdvance.mutate()} disabled={!advanceForm.amount}>
            Record advance
          </MfgBtn>
          <ul className="text-xs space-y-1 mt-2">
            {advances.map((a, i) => (
              <li key={i} className="text-stone-600">
                {formatInr(Number(a.amount))} — recovered {formatInr(Number(a.recoveredAmount))}
              </li>
            ))}
          </ul>
        </HrmGlassFormSection>
      </div>
    </div>
  );
}
