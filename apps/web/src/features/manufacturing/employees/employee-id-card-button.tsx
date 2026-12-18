'use client';

import { useState } from 'react';
import { CreditCard, Eye, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { openPrintPreviewWindow, writePrintPreview } from '@/lib/mfg-print-preview';
import { cn } from '@/lib/utils';
import { EmployeeIdCardPreviewDialog } from './employee-id-card-preview-dialog';

type Props = {
  employeeId: string;
  employeeName: string;
  retailBranchId?: string | null;
  variant?: 'button' | 'link';
  className?: string;
};

/** Preview in-page or open print tab — latest ID card from server (template.js). */
export function EmployeeIdCardButton({
  employeeId,
  employeeName,
  retailBranchId,
  variant = 'link',
  className,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const openPrintTab = async () => {
    const win = openPrintPreviewWindow(`ID · ${employeeName}`);
    if (!win) {
      toast.error('Allow pop-ups to open the ID card');
      return;
    }
    setLoading(true);
    try {
      const data = await manufacturingApi.hrmEmployeeIdCard(
        employeeId,
        retailBranchId ?? undefined,
      );
      if (!data.html) throw new Error('Could not build ID card');
      const ok = writePrintPreview(win, data.html, `ID · ${employeeName}`, data.layout ?? 'ID_CR80');
      if (!ok) toast.error('ID card failed — try again');
    } catch (e) {
      if (!win.closed) win.close();
      toast.error(e instanceof Error ? e.message : 'ID card failed');
    } finally {
      setLoading(false);
    }
  };

  const baseClass =
    variant === 'button'
      ? 'inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-50 disabled:opacity-60'
      : 'inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline disabled:opacity-60';

  return (
    <>
      <span className={cn('inline-flex flex-wrap items-center gap-2', className)}>
        <button
          type="button"
          disabled={loading}
          title="Preview front and back on this page"
          onClick={() => setPreviewOpen(true)}
          className={baseClass}
        >
          <Eye className="h-3.5 w-3.5" />
          Preview
        </button>
        <button
          type="button"
          disabled={loading}
          title="Open print preview in a new tab"
          onClick={() => void openPrintTab()}
          className={baseClass}
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CreditCard className="h-3.5 w-3.5" />}
          Print
        </button>
      </span>
      <EmployeeIdCardPreviewDialog
        employeeId={employeeId}
        employeeName={employeeName}
        retailBranchId={retailBranchId}
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
      />
    </>
  );
}
