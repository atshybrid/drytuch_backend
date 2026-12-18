import type { ReactNode } from 'react';
import type { PgSettings } from '../_lib/types';
import { Card, CopyLink, Pill, Switch } from './ui';

function FlowStep({
  n,
  title,
  body,
  on,
  onToggle,
  badge,
  extra,
}: {
  n: string;
  title: string;
  body: string;
  on: boolean;
  onToggle?: (v: boolean) => void;
  badge: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <div
      className={`flex flex-col gap-2.5 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800 ${on ? '' : 'bg-slate-50 opacity-70 dark:bg-slate-800/50'}`}
    >
      <div className="flex items-center justify-between">
        <span className="font-mono text-[11px] text-slate-500">{n}</span>
        {onToggle ? <Switch checked={on} onChange={onToggle} /> : null}
      </div>
      <h3 className="text-[14.5px] font-semibold">{title}</h3>
      <p className="text-[12.8px] text-slate-500">{body}</p>
      {badge}
      {extra}
    </div>
  );
}

export function PaymentFlow({
  settings,
  onPatch,
  onFlash,
}: {
  settings: PgSettings;
  onPatch: (methods: PgSettings['methods'], msg?: string) => void;
  onFlash: (m: string) => void;
}) {
  const s = settings;
  if (s.provider === 'razorpay') {
    return (
      <Card title="Branch payment flow" hint="Razorpay is primary. Manual UPI stays as fallback.">
        <div className="grid gap-3 md:grid-cols-2">
          <FlowStep
            n="PRIMARY"
            title="Razorpay UPI QR"
            on
            body="Manager and biller show a Razorpay QR. Customer scans with GPay / PhonePe / any UPI app. Bill confirms when paid."
            badge={
              s.razorpay?.configured ? (
                <Pill h="ok">{s.razorpay.mode === 'live' ? 'Live keys' : 'Test keys'}</Pill>
              ) : (
                <Pill h="warn">Add Razorpay keys below</Pill>
              )
            }
          />
          <FlowStep
            n="FALLBACK"
            title="Manual UPI"
            on={s.methods.manual_upi}
            onToggle={(v) => onPatch({ ...s.methods, manual_upi: v })}
            body="If the QR fails, staff attaches the UPI screenshot or last 5 digits. Bill stays pending until Sales approves."
            badge={<Pill h="muted">Optional</Pill>}
          />
        </div>
      </Card>
    );
  }

  return (
    <Card
      title="Branch payment flow"
      hint="Tried left to right. Turn a step off to skip it at every branch."
    >
      <div className="grid gap-3 md:grid-cols-3">
        <FlowStep
          n="STEP 1 · PRIMARY"
          title="Payment link + webhook"
          on={s.methods.payment_link}
          onToggle={(v) => onPatch({ ...s.methods, payment_link: v })}
          body="Branch creates a pending bill and shows the Cashfree link as QR. Webhook confirms it, no S2S approval needed."
          badge={<Pill h="ok">Working</Pill>}
        />
        <FlowStep
          n="STEP 2"
          title="Dynamic UPI QR"
          on={s.methods.dynamic_qr}
          onToggle={(v) => onPatch({ ...s.methods, dynamic_qr: v })}
          body="Live QR on POS that auto-confirms. Needs Cashfree to enable Order Pay / S2S on your live merchant."
          badge={s.s2sApproved ? <Pill h="ok">Working</Pill> : <Pill h="warn">Blocked by Cashfree</Pill>}
          extra={
            !s.s2sApproved ? (
              <CopyLink text="care@cashfree.com" label="Copy support email" onDone={onFlash} />
            ) : null
          }
        />
        <FlowStep
          n="STEP 3 · FALLBACK"
          title="Manual UPI"
          on={s.methods.manual_upi}
          onToggle={(v) => onPatch({ ...s.methods, manual_upi: v })}
          body="Staff enters the last 5 digits of the UPI transaction ID. Bill stays pending until approved under Sales."
          badge={<Pill h="muted">Always available</Pill>}
        />
      </div>
    </Card>
  );
}
