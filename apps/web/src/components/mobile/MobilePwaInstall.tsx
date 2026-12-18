'use client';

import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { cn } from '@/lib/utils';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

type Props = {
  appName?: string;
  className?: string;
  variant?: 'banner' | 'button';
};

export function MobilePwaInstall({ appName = 'Manufacturing', className, variant = 'banner' }: Props) {
  const [prompt, setPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(display-mode: standalone)').matches) return;
    const handler = (e: Event) => {
      e.preventDefault();
      setPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (!prompt || dismissed) return null;

  async function install() {
    if (!prompt) return;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === 'accepted') setDismissed(true);
    setPrompt(null);
  }

  if (variant === 'button') {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={cn(
          'inline-flex min-h-10 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-900',
          className,
        )}
      >
        <Download size={14} />
        Install app
      </button>
    );
  }

  return (
    <div className={cn('rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-white p-3 shadow-sm', className)}>
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-800 text-white">
          <Download size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-stone-900">Install {appName}</p>
          <p className="text-xs text-stone-500 mt-0.5">Add to home screen for faster attendance & HRM access.</p>
          <button
            type="button"
            onClick={() => void install()}
            className="mt-2 min-h-9 rounded-lg bg-emerald-800 px-4 text-xs font-bold text-white"
          >
            Install now
          </button>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-stone-400"
          aria-label="Dismiss"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
