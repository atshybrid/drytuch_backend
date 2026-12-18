'use client';

import { useEffect, useRef } from 'react';
import { CheckCircle2, Clock, History, Loader2, Search, ShieldCheck, Ticket, Wallet } from 'lucide-react';
import { formatInr, cn } from '@/lib/utils';

export type PassVerifyInfo = {
  passId: string;
  customerName: string;
  planName: string;
  redeemedToday: boolean;
  rulesSummary?: string[];
};

export type PassTransaction = {
  id: string;
  date: string;
  tokenNo?: string | null;
  itemsLabel: string;
  createdAt: string;
};

export type CreditVerifyInfo = {
  id: string;
  name: string;
  mobile: string;
  companyName?: string;
  creditLimit: number;
  creditUsed: number;
};

export type CreditTransaction = {
  id: string;
  billNo?: string | null;
  tokenNo?: string | null;
  amount: number;
  date: string;
};

type PassCreditVerifyProps = {
  mode: 'PASS' | 'CREDIT';
  mobile: string;
  onMobileChange: (v: string) => void;
  onLookup: () => void;
  lookupPending: boolean;
  passInfo?: PassVerifyInfo | null;
  passOtp?: string;
  onPassOtpChange?: (v: string) => void;
  onGenerateOtp?: () => void;
  generateOtpPending?: boolean;
  passTransactions?: PassTransaction[];
  creditInfo?: CreditVerifyInfo | null;
  creditTransactions?: CreditTransaction[];
  cartTotal: number;
  passCartOk: boolean;
};

function formatShortDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function OtpInput({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = value.padEnd(6, ' ').slice(0, 6).split('');

  function setDigit(index: number, char: string) {
    const next = digits.map((d, i) => (i === index ? char : d === ' ' ? '' : d)).join('');
    onChange(next.replace(/\s/g, '').slice(0, 6));
  }

  return (
    <div className="flex justify-center gap-2">
      {Array.from({ length: 6 }).map((_, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="text"
          inputMode="numeric"
          maxLength={1}
          disabled={disabled}
          value={digits[i] === ' ' ? '' : digits[i]}
          onChange={(e) => {
            const c = e.target.value.replace(/\D/g, '').slice(-1);
            setDigit(i, c);
            if (c && i < 5) refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !digits[i]?.trim() && i > 0) {
              refs.current[i - 1]?.focus();
            }
          }}
          onPaste={(e) => {
            e.preventDefault();
            const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
            if (pasted) onChange(pasted);
          }}
          className={cn(
            'h-11 w-10 rounded-xl border-2 bg-white text-center text-lg font-bold text-amber-950',
            'focus:border-amber-600 focus:outline-hidden focus:ring-2 focus:ring-amber-200',
            disabled ? 'border-stone-200 opacity-50' : 'border-amber-200',
          )}
        />
      ))}
    </div>
  );
}

function TransactionList({
  title,
  empty,
  rows,
}: {
  title: string;
  empty: string;
  rows: Array<{ id: string; primary: string; secondary: string; amount?: string }>;
}) {
  return (
    <div className="rounded-xl border border-stone-100 bg-stone-50/80 p-3">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-stone-500">
        <History size={14} />
        {title}
      </p>
      {rows.length === 0 ? (
        <p className="py-2 text-center text-xs text-stone-400">{empty}</p>
      ) : (
        <ul className="max-h-36 space-y-1.5 overflow-y-auto">
          {rows.map((row) => (
            <li
              key={row.id}
              className="flex items-start justify-between gap-2 rounded-lg bg-white px-2.5 py-2 text-xs"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-stone-800">{row.primary}</p>
                <p className="text-2xs text-stone-500">{row.secondary}</p>
              </div>
              {row.amount && (
                <span className="shrink-0 font-bold text-stone-700">{row.amount}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function PassCreditVerify({
  mode,
  mobile,
  onMobileChange,
  onLookup,
  lookupPending,
  passInfo,
  passOtp = '',
  onPassOtpChange = () => {},
  onGenerateOtp = () => {},
  generateOtpPending = false,
  passTransactions = [],
  creditInfo,
  creditTransactions = [],
  cartTotal,
  passCartOk,
}: PassCreditVerifyProps) {
  const isPass = mode === 'PASS';
  const mobileReady = mobile.replace(/\D/g, '').length >= 10;

  useEffect(() => {
    if (!isPass || !mobileReady || passInfo || lookupPending) return;
    const timer = setTimeout(onLookup, 450);
    return () => clearTimeout(timer);
    // onLookup intentionally omitted — parent passes inline mutate
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPass, mobileReady, mobile, passInfo, lookupPending]);

  useEffect(() => {
    if (isPass || !mobileReady || creditInfo || lookupPending) return;
    const timer = setTimeout(onLookup, 450);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPass, mobileReady, mobile, creditInfo, lookupPending]);

  const creditAvail = creditInfo
    ? creditInfo.creditLimit - creditInfo.creditUsed
    : 0;
  const creditPct = creditInfo
    ? Math.min(100, (creditInfo.creditUsed / Math.max(creditInfo.creditLimit, 1)) * 100)
    : 0;
  const creditOk = !creditInfo || cartTotal <= creditAvail;

  return (
    <div
      className={cn(
        'overflow-hidden rounded-2xl border-2 bg-white shadow-sm',
        isPass ? 'border-amber-200' : 'border-sky-200',
      )}
    >
      <div
        className={cn(
          'flex items-center gap-2 px-4 py-3',
          isPass ? 'bg-amber-50' : 'bg-sky-50',
        )}
      >
        {isPass ? (
          <Ticket size={18} className="text-amber-700" />
        ) : (
          <Wallet size={18} className="text-sky-700" />
        )}
        <div>
          <p className="text-sm font-bold text-stone-800">
            {isPass ? 'Meal pass verification' : 'Credit account'}
          </p>
          <p className="text-2xs text-stone-500">
            {isPass ? 'Mobile + daily OTP · pass items only' : 'Company mobile · billed to account'}
          </p>
        </div>
      </div>

      <div className="space-y-3 p-4">
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-stone-600">Mobile number</span>
          <div className="flex gap-2">
            <input
              inputMode="numeric"
              placeholder={isPass ? '9502337776' : '9502337777'}
              maxLength={10}
              className="min-w-0 flex-1 rounded-xl border border-stone-200 px-3 py-2.5 text-base font-medium tracking-wide"
              value={mobile}
              onChange={(e) => onMobileChange(e.target.value.replace(/\D/g, '').slice(0, 10))}
            />
            <button
              type="button"
              onClick={onLookup}
              disabled={!mobileReady || lookupPending}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-700 text-white disabled:opacity-40"
            >
              {lookupPending ? <Loader2 size={18} className="animate-spin" /> : <Search size={18} />}
            </button>
          </div>
        </label>

        {isPass && passInfo && (
          <div
            className={cn(
              'rounded-xl border px-3 py-3',
              passInfo.redeemedToday
                ? 'border-red-200 bg-red-50'
                : 'border-emerald-200 bg-emerald-50/60',
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-bold text-stone-900">{passInfo.customerName}</p>
                <p className="text-xs text-stone-600">{passInfo.planName}</p>
              </div>
              {passInfo.redeemedToday ? (
                <span className="rounded-full bg-red-100 px-2 py-0.5 text-2xs font-bold text-red-700">
                  Used today
                </span>
              ) : (
                <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-2xs font-bold text-emerald-800">
                  <CheckCircle2 size={12} /> Active
                </span>
              )}
            </div>
            {passInfo.rulesSummary && passInfo.rulesSummary.length > 0 && (
              <ul className="mt-2 space-y-0.5 text-2xs text-stone-600">
                {passInfo.rulesSummary.map((r) => (
                  <li key={r}>· {r}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {isPass && passInfo && !passInfo.redeemedToday && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 text-xs font-semibold text-stone-700">
                <ShieldCheck size={14} /> Daily OTP
              </span>
              <button
                type="button"
                onClick={onGenerateOtp}
                disabled={generateOtpPending}
                className="rounded-lg bg-amber-100 px-2.5 py-1 text-2xs font-bold text-amber-900 disabled:opacity-50"
              >
                {generateOtpPending ? 'Sending…' : 'Send OTP'}
              </button>
            </div>
            <OtpInput value={passOtp} onChange={onPassOtpChange} />
            {passOtp.length === 6 && (
              <p className="text-center text-2xs font-semibold text-emerald-700">OTP entered ✓</p>
            )}
          </div>
        )}

        {!isPass && creditInfo && (
          <div className="space-y-2 rounded-xl border border-sky-100 bg-sky-50/50 p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-bold text-stone-900">{creditInfo.name}</p>
                {creditInfo.companyName && (
                  <p className="text-xs text-stone-600">{creditInfo.companyName}</p>
                )}
              </div>
              <span className="text-xs font-bold text-sky-800">{formatInr(creditAvail)} left</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-sky-100">
              <div
                className={cn('h-full rounded-full transition-all', creditOk ? 'bg-sky-500' : 'bg-red-500')}
                style={{ width: `${creditPct}%` }}
              />
            </div>
            <div className="flex justify-between text-2xs text-stone-500">
              <span>Used {formatInr(creditInfo.creditUsed)}</span>
              <span>Limit {formatInr(creditInfo.creditLimit)}</span>
            </div>
            {!creditOk && (
              <p className="text-xs font-semibold text-red-600">
                Cart {formatInr(cartTotal)} exceeds available credit
              </p>
            )}
            {creditOk && cartTotal > 0 && (
              <p className="flex items-center gap-1 text-xs text-emerald-700">
                <CheckCircle2 size={14} />
                This order {formatInr(cartTotal)} will be added to credit
              </p>
            )}
          </div>
        )}

        {isPass && !passCartOk && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
            Remove non-pass items from cart (max 3 pass items)
          </p>
        )}

        {isPass && passTransactions.length > 0 && (
          <TransactionList
            title="Recent pass redemptions"
            empty="No redemptions yet"
            rows={passTransactions.map((t) => ({
              id: t.id,
              primary: t.itemsLabel,
              secondary: `${t.tokenNo ? `Token ${t.tokenNo} · ` : ''}${formatShortDate(t.createdAt)}`,
              amount: 'Pass',
            }))}
          />
        )}

        {!isPass && creditInfo && (
          <TransactionList
            title="Recent credit bills"
            empty="No credit bills yet"
            rows={creditTransactions.map((t) => ({
              id: t.id,
              primary: t.billNo ? `Bill ${t.billNo}` : 'Credit order',
              secondary: `${t.tokenNo ? `Token ${t.tokenNo} · ` : ''}${formatShortDate(t.date)}`,
              amount: formatInr(t.amount),
            }))}
          />
        )}

        {!passInfo && !creditInfo && mobileReady && !lookupPending && (
          <p className="flex items-center justify-center gap-1 py-1 text-xs text-stone-400">
            <Clock size={14} /> Tap search or wait for auto lookup
          </p>
        )}
      </div>
    </div>
  );
}
