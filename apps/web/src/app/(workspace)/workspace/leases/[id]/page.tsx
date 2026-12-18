'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { workspaceApi } from '@/lib/api/workspace';
import { ApiError } from '@/lib/api/client';

type LeaseDetail = {
  id: string;
  leaseNo: string;
  status: string;
  termsHtml?: string;
  startDate: string;
  endDate?: string | null;
  securityDeposit?: number;
  areaSft?: number;
  rentPerSft?: number;
  lessee?: { name: string; companyName?: string; gstin?: string; mobile?: string };
  unit?: { unitNo: string; building?: { name: string } };
};

type Doc = {
  id: string;
  fileName: string;
  fileUrl: string;
  docType: string;
  uploadedAt: string;
};

export default function WorkspaceLeaseDetailPage() {
  const params = useParams();
  const id = String(params.id);
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [termsHtml, setTermsHtml] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['workspace-lease', id],
    queryFn: () => workspaceApi.lease(id),
  });

  const lease = data?.lease as LeaseDetail | undefined;
  const documents = (data?.documents ?? []) as Doc[];

  useEffect(() => {
    if (lease?.termsHtml) setTermsHtml(lease.termsHtml);
  }, [lease?.termsHtml]);

  const saveTerms = useMutation({
    mutationFn: () => workspaceApi.updateLease(id, { termsHtml }),
    onSuccess: () => {
      toast.success('Terms saved');
      qc.invalidateQueries({ queryKey: ['workspace-lease', id] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const activate = useMutation({
    mutationFn: () => workspaceApi.activateLease(id),
    onSuccess: () => {
      toast.success('Lease activated');
      qc.invalidateQueries({ queryKey: ['workspace-lease', id] });
      qc.invalidateQueries({ queryKey: ['workspace-leases'] });
      qc.invalidateQueries({ queryKey: ['workspace-units'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const terminate = useMutation({
    mutationFn: () => workspaceApi.terminateLease(id),
    onSuccess: () => {
      toast.success('Lease ended — office marked vacant');
      qc.invalidateQueries({ queryKey: ['workspace-lease', id] });
      qc.invalidateQueries({ queryKey: ['workspace-units'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const suspend = useMutation({
    mutationFn: () => workspaceApi.suspendLease(id),
    onSuccess: () => {
      toast.success('Lease suspended');
      qc.invalidateQueries({ queryKey: ['workspace-lease', id] });
      qc.invalidateQueries({ queryKey: ['workspace-leases'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const reactivate = useMutation({
    mutationFn: () => workspaceApi.reactivateLease(id),
    onSuccess: () => {
      toast.success('Lease reactivated');
      qc.invalidateQueries({ queryKey: ['workspace-lease', id] });
      qc.invalidateQueries({ queryKey: ['workspace-leases'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const archive = useMutation({
    mutationFn: () => workspaceApi.archiveLease(id),
    onSuccess: () => {
      toast.success('Lease archived (hidden from list)');
      window.location.href = '/workspace/leases';
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const regenerate = useMutation({
    mutationFn: () => workspaceApi.regenerateLeaseTerms(id),
    onSuccess: (res) => {
      const html = (res as { lease?: { termsHtml?: string } })?.lease?.termsHtml;
      if (html) setTermsHtml(html);
      toast.success('Agreement regenerated from template');
      qc.invalidateQueries({ queryKey: ['workspace-lease', id] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Regenerate failed'),
  });

  const upload = useMutation({
    mutationFn: (file: File) => workspaceApi.uploadLeaseDocument(id, file, { docType: 'AGREEMENT' }),
    onSuccess: () => {
      toast.success('Document uploaded');
      qc.invalidateQueries({ queryKey: ['workspace-lease', id] });
      if (fileRef.current) fileRef.current.value = '';
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Upload failed'),
  });

  if (isLoading) return <p className="text-sm text-slate-500">Loading…</p>;
  if (!lease) return <p className="text-sm text-red-600">Lease not found</p>;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/workspace/leases" className="text-sm text-slate-500 hover:text-slate-900">
          ← Leases
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">{lease.leaseNo}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {lease.lessee?.companyName || lease.lessee?.name} · Unit {lease.unit?.unitNo} ({lease.unit?.building?.name})
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {lease.status === 'DRAFT' && (
          <button
            type="button"
            disabled={activate.isPending}
            onClick={() => activate.mutate()}
            className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white"
          >
            Activate lease
          </button>
        )}
        {lease.status === 'ACTIVE' && (
          <button
            type="button"
            disabled={suspend.isPending}
            onClick={() => {
              if (confirm('Suspend lease? Billing can pause; office stays occupied.')) suspend.mutate();
            }}
            className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900"
          >
            Suspend
          </button>
        )}
        {lease.status === 'SUSPENDED' && (
          <button
            type="button"
            disabled={reactivate.isPending}
            onClick={() => reactivate.mutate()}
            className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white"
          >
            Reactivate
          </button>
        )}
        {(lease.status === 'ACTIVE' || lease.status === 'DRAFT' || lease.status === 'SUSPENDED') && (
          <button
            type="button"
            disabled={terminate.isPending}
            onClick={() => {
              if (confirm('End lease and vacate office? Tenant moves out; unit becomes vacant.')) {
                terminate.mutate();
              }
            }}
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-red-800"
          >
            End & vacate
          </button>
        )}
        {(lease.status === 'TERMINATED' || lease.status === 'EXPIRED') && (
          <button
            type="button"
            disabled={archive.isPending}
            onClick={() => {
              if (confirm('Archive this lease? It will be hidden from the list (records kept).')) {
                archive.mutate();
              }
            }}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700"
          >
            Archive / hide
          </button>
        )}
        <span className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-medium">{lease.status}</span>
      </div>

      <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <div>
          <p className="text-xs text-slate-500">Term</p>
          <p className="font-medium">
            {String(lease.startDate).slice(0, 10)}
            {lease.endDate ? ` → ${String(lease.endDate).slice(0, 10)}` : ' (open)'}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Area / Rent</p>
          <p className="font-medium">{lease.areaSft} sft @ ₹{lease.rentPerSft}/sft</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Lessee GSTIN</p>
          <p className="font-medium">{lease.lessee?.gstin || '—'}</p>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Lease agreement</h2>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={regenerate.isPending}
              onClick={() => {
                if (
                  termsHtml.trim() &&
                  !confirm('Replace with latest template? Unsaved edits will be lost.')
                ) {
                  return;
                }
                regenerate.mutate();
              }}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {regenerate.isPending ? '…' : 'Regenerate'}
            </button>
            <button
              type="button"
              disabled={saveTerms.isPending}
              onClick={() => saveTerms.mutate()}
              className="rounded-lg bg-blue-900 px-3 py-1.5 text-sm font-medium text-white"
            >
              Save
            </button>
          </div>
        </div>
        <p className="text-xs text-slate-500">
          From Settings → Agreement template. Edit here or click Regenerate to refresh placeholders.
        </p>
        <textarea
          rows={16}
          className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs"
          value={termsHtml}
          onChange={(e) => setTermsHtml(e.target.value)}
        />
        <div
          className="prose prose-sm max-h-96 overflow-y-auto rounded-xl border bg-slate-50 p-4"
          dangerouslySetInnerHTML={{ __html: termsHtml }}
        />
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="font-semibold">Agreement documents</h2>
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            const file = fileRef.current?.files?.[0];
            if (!file) return toast.error('Choose a file');
            upload.mutate(file);
          }}
          className="flex flex-wrap items-end gap-3"
        >
          <label className="text-sm">
            <span className="mb-1 block text-slate-500">Upload PDF / image (max 10MB)</span>
            <input ref={fileRef} type="file" accept=".pdf,image/*" className="text-sm" />
          </label>
          <button
            type="submit"
            disabled={upload.isPending}
            className="inline-flex items-center gap-1 rounded-xl bg-blue-900 px-4 py-2 text-sm font-semibold text-white"
          >
            <Upload size={16} /> Upload
          </button>
        </form>
        <ul className="divide-y divide-slate-100">
          {documents.map((d) => (
            <li key={d.id} className="flex items-center justify-between py-3 text-sm">
              <div>
                <p className="font-medium">{d.fileName}</p>
                <p className="text-xs text-slate-500">{d.docType} · {String(d.uploadedAt).slice(0, 10)}</p>
              </div>
              <a href={d.fileUrl} target="_blank" rel="noreferrer"
                className="inline-flex items-center gap-1 text-blue-900 hover:underline">
                Open <ExternalLink size={14} />
              </a>
            </li>
          ))}
          {documents.length === 0 && (
            <li className="py-4 text-sm text-slate-500">No documents uploaded yet</li>
          )}
        </ul>
      </section>
    </div>
  );
}
