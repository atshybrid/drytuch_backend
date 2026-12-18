'use client';

import Link from 'next/link';
import { CheckSquare, ChevronRight } from 'lucide-react';
import { MfgCard, MfgProgressBar } from '@/components/manufacturing/manufacturing-ui';
import { useSetupWizardStatus } from './use-setup-wizard-status';

export function SetupWizardBanner() {
  const { completedRequired, totalRequired, allRequiredDone, isLoading } = useSetupWizardStatus();

  if (isLoading || allRequiredDone) return null;

  const pct = totalRequired > 0 ? Math.round((completedRequired / totalRequired) * 100) : 0;

  return (
    <Link href="/manufacturing/setup/wizard" className="block">
      <MfgCard className="p-4 border-amber-200 bg-amber-50/80 hover:border-amber-400 transition">
        <div className="flex items-start gap-3">
          <CheckSquare size={22} className="text-amber-800 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-amber-950">Complete company setup</p>
            <p className="text-sm text-amber-900/80 mt-0.5">
              {completedRequired} of {totalRequired} required steps done — tap to open checklist
            </p>
            <MfgProgressBar pct={pct} className="mt-3" />
          </div>
          <ChevronRight size={20} className="text-amber-700 shrink-0 mt-1" />
        </div>
      </MfgCard>
    </Link>
  );
}
