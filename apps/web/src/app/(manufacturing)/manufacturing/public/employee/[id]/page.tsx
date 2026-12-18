'use client';

import { use } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { getApiUrl } from '@/lib/api/config';

type VerifyPayload = {
  verified: boolean;
  employee: {
    fullName: string;
    employeeCode: string;
    designation?: string;
    department?: string;
    mobile?: string;
    branchName?: string;
    branchCode?: string;
    photoUrl?: string;
  };
  company: { name: string; logoUrl?: string; tagline?: string };
};

export default function PublicEmployeeVerifyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const search = useSearchParams();
  const v = search.get('v') ?? '';

  const q = useQuery({
    queryKey: ['public-employee-id', id, v],
    enabled: Boolean(id && v),
    queryFn: async () => {
      const base = getApiUrl();
      const res = await fetch(
        `${base}/api/v1/manufacturing/public/employee-id-card/${id}?v=${encodeURIComponent(v)}`,
      );
      if (!res.ok) throw new Error('Invalid or expired link');
      const json = await res.json();
      const payload = json.data ?? json;
      return (payload?.data ?? payload) as VerifyPayload;
    },
    retry: false,
  });

  if (!v) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-stone-100 p-6">
        <p className="text-stone-600 text-sm">Missing verification code. Scan the QR on the employee ID card.</p>
      </main>
    );
  }

  if (q.isLoading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-stone-100">
        <p className="text-stone-600">Verifying…</p>
      </main>
    );
  }

  if (q.isError || !q.data?.employee) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-stone-100 p-6">
        <p className="text-rose-700 text-sm text-center">Could not verify this ID. Link may be invalid.</p>
      </main>
    );
  }

  const { employee, company } = q.data;
  const sub = [employee.designation, employee.department].filter(Boolean).join(' · ');

  return (
    <main className="min-h-screen bg-gradient-to-b from-emerald-50 to-stone-100 p-4 flex justify-center">
      <article className="w-full max-w-sm rounded-2xl border border-emerald-200 bg-white shadow-lg overflow-hidden">
        <header className="bg-emerald-900 text-white px-4 py-3 flex items-center gap-3">
          {company.logoUrl ? (
            <img src={company.logoUrl} alt="" className="h-10 w-10 rounded-lg bg-white object-contain" />
          ) : null}
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wide opacity-90">Verified employee</p>
            <h1 className="text-sm font-semibold truncate">{company.name}</h1>
          </div>
        </header>
        <div className="p-5 flex flex-col items-center text-center gap-3">
          {employee.photoUrl ? (
            <img
              src={employee.photoUrl}
              alt=""
              className="h-28 w-24 rounded-xl object-cover border-2 border-emerald-700"
            />
          ) : (
            <div className="h-28 w-24 rounded-xl bg-emerald-100 flex items-center justify-center text-2xl font-bold text-emerald-900">
              {employee.fullName.slice(0, 1)}
            </div>
          )}
          <h2 className="text-lg font-bold text-stone-900 uppercase tracking-tight">{employee.fullName}</h2>
          {sub ? <p className="text-sm text-stone-600">{sub}</p> : null}
          <p className="font-mono text-sm font-bold text-emerald-900">{employee.employeeCode}</p>
          {employee.branchName ? (
            <p className="text-xs text-stone-500">
              {employee.branchName}
              {employee.branchCode ? ` · ${employee.branchCode}` : ''}
            </p>
          ) : null}
          <p className="text-xs text-emerald-800 font-semibold mt-2">✓ Active company ID</p>
        </div>
      </article>
    </main>
  );
}
