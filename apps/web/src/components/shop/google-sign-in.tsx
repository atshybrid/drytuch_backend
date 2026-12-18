'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useQuery } from '@tanstack/react-query';
import { storeApi } from '@/lib/api/store';
import { api, ApiError } from '@/lib/api/client';
import { useCustomer, type ShopCustomer } from '@/store/customer';
import { cn } from '@/lib/utils';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (cfg: Record<string, unknown>) => void;
          prompt: (cb?: (n: { isNotDisplayed?: () => boolean }) => void) => void;
          renderButton: (el: HTMLElement, cfg: Record<string, unknown>) => void;
          cancel: () => void;
        };
      };
    };
  }
}

function loadGis(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.google?.accounts?.id) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-google-gis]');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('GIS load failed')));
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.defer = true;
    s.dataset.googleGis = '1';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('GIS load failed'));
    document.head.appendChild(s);
  });
}

export function GoogleSignInButton({
  className,
  label = 'Continue with Google',
  onSuccess,
}: {
  className?: string;
  label?: string;
  onSuccess?: (customer: ShopCustomer) => void;
}) {
  const btnRef = useRef<HTMLDivElement>(null);
  const setSession = useCustomer((s) => s.setSession);
  const customer = useCustomer((s) => s.customer);
  const logout = useCustomer((s) => s.logout);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  const { data: store } = useQuery({
    queryKey: ['store-config'],
    queryFn: storeApi.config,
  });

  const clientId =
    store?.googleClientId ||
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    '';

  useEffect(() => {
    if (!clientId || customer) return;
    let cancelled = false;

    (async () => {
      try {
        await loadGis();
        if (cancelled || !window.google?.accounts?.id || !btnRef.current) return;

        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: async (response: { credential?: string }) => {
            if (!response.credential) return;
            setBusy(true);
            try {
              const res = await api.post<{
                token: string;
                customer: ShopCustomer;
              }>('/api/auth/google', { idToken: response.credential }, undefined, true);
              setSession(res.token, res.customer);
              toast.success(`Welcome${res.customer.name ? `, ${res.customer.name}` : ''}`);
              onSuccess?.(res.customer);
            } catch (e) {
              toast.error(e instanceof ApiError ? e.message : 'Google sign-in failed');
            } finally {
              setBusy(false);
            }
          },
          auto_select: false,
          cancel_on_tap_outside: true,
        });

        btnRef.current.innerHTML = '';
        const parentWidth = btnRef.current.parentElement?.clientWidth ?? 320;
        window.google.accounts.id.renderButton(btnRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          width: Math.max(240, Math.min(400, Math.floor(parentWidth))),
          logo_alignment: 'left',
        });
        setReady(true);
      } catch {
        // GIS blocked / offline
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [clientId, customer, setSession, onSuccess]);

  if (!clientId) {
    // Don't show env-var / devops hints to shoppers
    return null;
  }

  if (customer) {
    return (
      <div
        className={cn(
          'flex items-center gap-3 rounded-2xl bg-white px-3 py-2.5 ring-1 ring-forest/10',
          className,
        )}
      >
        {customer.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={customer.avatarUrl}
            alt=""
            className="h-9 w-9 rounded-full object-cover"
            referrerPolicy="no-referrer"
          />
        ) : (
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-meadow text-sm font-bold text-forest">
            {(customer.name || customer.email)[0]?.toUpperCase()}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold text-forest">
            {customer.name || 'Signed in'}
          </p>
          <p className="truncate text-caption text-muted">{customer.email}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            logout();
            toast.message('Signed out');
          }}
          className="text-caption font-semibold text-muted"
        >
          Sign out
        </button>
      </div>
    );
  }

  return (
    <div className={cn('flex flex-col items-center space-y-2', className)}>
      <div
        ref={btnRef}
        className={cn('flex min-h-[44px] w-full justify-center', busy && 'opacity-50')}
      />
      {!ready && (
        <p className="text-[12px] text-muted">{busy ? 'Signing in…' : label}</p>
      )}
    </div>
  );
}
