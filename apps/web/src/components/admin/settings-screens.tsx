'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  Bike,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  KeyRound,
  MessageCircle,
  Receipt,
  Sparkles,
  Store,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const ICONS: Record<string, LucideIcon> = {
  store: Store,
  card: CreditCard,
  truck: Truck,
  bike: Bike,
  chat: MessageCircle,
  sparkle: Sparkles,
  receipt: Receipt,
  key: KeyRound,
};

export type SettingsItem = {
  id: string;
  label: string;
  hint: string;
  icon: keyof typeof ICONS | string;
  warn?: boolean;
};

const DESKTOP = '(min-width: 981px)';

function readHash(): string | null {
  const m = /^#s=([a-z-]+)$/.exec(window.location.hash);
  return m ? m[1] : null;
}

/**
 * Which settings screen is open. Lives in the URL hash (#s=payments) so the phone's
 * back gesture returns to the list, like a native app. Desktop always shows one screen.
 */
export function useSettingsSection(desktopDefault: string) {
  const [section, setSection] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => {
      const fromHash = readHash();
      setSection(fromHash ?? (window.matchMedia(DESKTOP).matches ? desktopDefault : null));
    };
    sync();
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, [desktopDefault]);

  const open = useCallback((id: string | null) => {
    if (id) {
      if (readHash() === id) return;
      // Replace when switching between screens, push when leaving the list.
      const url = `${window.location.pathname}${window.location.search}#s=${id}`;
      if (readHash()) window.history.replaceState(null, '', url);
      else window.history.pushState(null, '', url);
      setSection(id);
      window.scrollTo({ top: 0 });
      return;
    }
    if (readHash()) window.history.back();
    else setSection(null);
  }, []);

  return [section, open] as const;
}

export function SettingsIndex({
  items,
  active,
  onOpen,
}: {
  items: SettingsItem[];
  active: string | null;
  onOpen: (id: string) => void;
}) {
  return (
    <ul className="adm-group">
      {items.map((item) => {
        const Icon = ICONS[item.icon] ?? Store;
        const on = active === item.id;
        return (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => onOpen(item.id)}
              aria-current={on ? 'page' : undefined}
              className={cn('adm-row w-full text-left', on && 'adm-row-active')}
            >
              <span className="adm-row-icon">
                <Icon size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{item.label}</span>
                <span
                  className={cn(
                    'flex items-center gap-1 truncate text-[0.76rem]',
                    item.warn ? 'text-[var(--nc-red)]' : 'text-[var(--nc-ink-soft)]',
                  )}
                >
                  {item.warn ? <AlertCircle size={12} className="shrink-0" /> : null}
                  <span className="truncate">{item.hint}</span>
                </span>
              </span>
              <ChevronRight size={16} className="shrink-0 text-[var(--nc-ink-soft)]" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Screen header: back to the list on phones, plain title on desktop. */
export function SettingsScreen({
  items,
  active,
  onBack,
}: {
  items: SettingsItem[];
  active: string | null;
  onBack: () => void;
}) {
  const item = items.find((i) => i.id === active);
  if (!item) return null;
  return (
    <div className="adm-screen-head">
      <button type="button" onClick={onBack} className="adm-back" aria-label="Back to settings">
        <ChevronLeft size={20} />
        Settings
      </button>
      <h2
        className="text-[1.5rem] font-bold leading-tight"
        style={{ fontFamily: 'var(--font-archivo)' }}
      >
        {item.label}
      </h2>
      <p className="text-sm text-[var(--nc-ink-soft)]">{item.hint}</p>
    </div>
  );
}

function Part({
  id,
  active,
  children,
}: {
  id: string;
  active: string | null;
  children: ReactNode;
}) {
  // Hidden parts stay mounted so unsaved edits survive switching screens.
  return (
    <div hidden={active !== id} className="space-y-4">
      {children}
    </div>
  );
}
SettingsScreen.Part = Part;
