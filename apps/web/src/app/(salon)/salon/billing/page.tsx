'use client';

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowLeft } from 'lucide-react';
import { ApiError } from '@/lib/api/client';
import { salonApi } from '@/lib/api/salon';
import { formatInr } from '@/lib/utils';
import {
  BillPrintFormat,
  formatLabel,
  printSalonInvoice,
  SalonInvoicePrintData,
  SalonPrintMeta,
} from '@/components/salon/invoice-print';
import {
  BillingCartCards,
  BillingPaymentChips,
  BillingServiceCards,
  type BillingService,
} from '@/components/salon/billing-service-cards';
import type { ActiveVisit } from '@/components/salon/billing-visit-panel';
import {
  BillingClientBar,
  BillingStepTabs,
} from '@/components/salon/billing-client-bar';
import { BillingTherapistBoard } from '@/components/salon/billing-therapist-board';
import { visitToCartLines } from '@/lib/salon/visit-cart';
import {
  SalonBillPreviewCard,
  SalonCard,
  SalonFieldLabel,
  SalonStickyCta,
  SalonToggleRow,
  SalonTouchButton,
  SalonTouchInput,
  SalonTouchSelect,
} from '@/components/salon/salon-ui';

type CartLine = {
  serviceId: string;
  quantity: number;
  staffId?: string;
};

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export default function SalonBillingPage() {
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const visitIdParam = searchParams.get('visitId');
  const clientIdParam = searchParams.get('clientId');
  const loadedFromDesk = useRef(false);
  const { data: services } = useQuery({
    queryKey: ['salon-services'],
    queryFn: salonApi.services,
  });
  const { data: staff } = useQuery({
    queryKey: ['salon-staff'],
    queryFn: salonApi.staff,
  });
  const { data: settingsData } = useQuery({
    queryKey: ['salon-settings'],
    queryFn: salonApi.settings,
  });
  const { data: invoices } = useQuery({
    queryKey: ['salon-invoices'],
    queryFn: salonApi.invoices,
  });

  const serviceList = (services?.services ?? []) as BillingService[];
  const defaultFormat =
    (settingsData?.settings?.defaultBillFormat as BillPrintFormat) ?? 'A4';
  const autoPrintDefault = settingsData?.settings?.autoPrintAfterBill !== false;
  const autoWhatsAppDefault = settingsData?.settings?.autoWhatsAppAfterBill !== false;

  const [clientId, setClientId] = useState('');
  const [activeVisitId, setActiveVisitId] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [defaultStaffId, setDefaultStaffId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [discount, setDiscount] = useState(0);
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [membershipId, setMembershipId] = useState('');
  const [tipAmount, setTipAmount] = useState(0);
  const [splitTips, setSplitTips] = useState(true);
  const [printFormat, setPrintFormat] = useState<BillPrintFormat>('A4');
  const [sendWhatsApp, setSendWhatsApp] = useState(true);

  const { data: clientMemberships } = useQuery({
    queryKey: ['salon-client-memberships', clientId],
    queryFn: () => salonApi.clientMemberships(clientId),
    enabled: Boolean(clientId),
  });

  useEffect(() => {
    if (defaultFormat) setPrintFormat(defaultFormat);
  }, [defaultFormat]);

  useEffect(() => {
    setSendWhatsApp(autoWhatsAppDefault);
  }, [autoWhatsAppDefault]);

  useEffect(() => {
    setCouponDiscount(0);
    setCouponCode('');
    setMembershipId('');
  }, [clientId]);

  const staffList = useMemo(
    () =>
      (staff?.staff ?? []).map((s) => ({
        id: String(s.id),
        name: String(s.name),
        commissionPct:
          s.commissionPct != null ? Number(s.commissionPct) : null,
      })),
    [staff],
  );

  const { data: selectedClientData } = useQuery({
    queryKey: ['salon-client', clientId],
    queryFn: () => salonApi.client(clientId),
    enabled: Boolean(clientId),
  });

  const { data: visitFromDesk } = useQuery({
    queryKey: ['salon-visit', visitIdParam],
    queryFn: () => salonApi.visit(visitIdParam!),
    enabled: Boolean(visitIdParam) && !loadedFromDesk.current,
  });

  const selectedClientName = (selectedClientData?.client as { name?: string } | undefined)?.name;

  useEffect(() => {
    loadedFromDesk.current = false;
  }, [visitIdParam]);

  useEffect(() => {
    if (clientIdParam && !clientId) setClientId(clientIdParam);
  }, [clientIdParam, clientId]);

  useEffect(() => {
    if (!visitFromDesk?.visit || loadedFromDesk.current) return;
    const visit = visitFromDesk.visit as ActiveVisit;
    loadedFromDesk.current = true;
    setClientId(visit.client.id);
    setActiveVisitId(visit.id);
    setCart(visitToCartLines(visit));
    toast.success(`Billing ready — ${visit.client.name} · ${visit.room.name}`);
  }, [visitFromDesk]);

  const staffTips = useMemo(() => {
    if (!splitTips || tipAmount <= 0) return undefined;
    const ids = [...new Set(cart.map((l) => l.staffId).filter(Boolean))] as string[];
    if (ids.length === 0) return undefined;
    const each = Math.round((tipAmount / ids.length) * 100) / 100;
    return ids.map((staffId, i) => ({
      staffId,
      amount: i === ids.length - 1 ? round2(tipAmount - each * (ids.length - 1)) : each,
    }));
  }, [cart, tipAmount, splitTips]);

  const salonMeta: SalonPrintMeta = useMemo(
    () => ({
      salonName: String(settingsData?.settings?.salonName ?? 'Salon'),
      address: settingsData?.settings?.address as string | undefined,
      city: settingsData?.settings?.city as string | undefined,
      state: settingsData?.settings?.state as string | undefined,
      gstin: settingsData?.settings?.gstin as string | undefined,
      phone: settingsData?.settings?.phone as string | undefined,
    }),
    [settingsData],
  );

  const cartQty = useMemo(() => {
    const map: Record<string, number> = {};
    cart.forEach((c) => {
      map[c.serviceId] = c.quantity;
    });
    return map;
  }, [cart]);

  const cartDetails = useMemo(() => {
    return cart
      .map((line) => {
        const svc = serviceList.find((s) => String(s.id) === line.serviceId);
        if (!svc) return null;
        const gstPercent = Number(svc.gstPercent ?? 18);
        const gross = round2(Number(svc.price) * line.quantity);
        const tax = round2((gross * gstPercent) / 100);
        return {
          ...line,
          name: String(svc.name),
          sacCode: svc.sac?.code,
          unitPrice: Number(svc.price),
          gstPercent,
          gross,
          tax,
          total: round2(gross + tax),
        };
      })
      .filter(Boolean) as Array<{
      serviceId: string;
      quantity: number;
      staffId?: string;
      name: string;
      sacCode?: string;
      unitPrice: number;
      gstPercent: number;
      gross: number;
      tax: number;
      total: number;
    }>;
  }, [cart, serviceList]);

  const preview = useMemo(() => {
    const subtotal = round2(cartDetails.reduce((s, l) => s + l.gross, 0));
    const taxTotal = round2(cartDetails.reduce((s, l) => s + l.tax, 0));
    const disc = round2((Number(discount) || 0) + couponDiscount);
    const tip = Number(tipAmount) || 0;
    const total = round2(subtotal + taxTotal - disc + tip);
    const half = round2(taxTotal / 2);
    return { subtotal, taxTotal, disc, tip, total, cgst: half, sgst: round2(taxTotal - half) };
  }, [cartDetails, discount, couponDiscount, tipAmount]);

  async function applyCoupon() {
    if (!couponCode.trim()) {
      setCouponDiscount(0);
      return;
    }
    try {
      const res = await salonApi.validateCoupon(couponCode.trim(), preview.subtotal);
      setCouponDiscount(res.discount);
      toast.success(`Coupon applied — ₹${res.discount} off`);
    } catch (e) {
      setCouponDiscount(0);
      toast.error(e instanceof ApiError ? e.message : 'Invalid coupon');
    }
  }

  function addServiceById(serviceId: string) {
    setCart((prev) => {
      const hit = prev.find((l) => l.serviceId === serviceId);
      if (hit) {
        return prev.map((l) =>
          l.serviceId === serviceId ? { ...l, quantity: l.quantity + 1 } : l,
        );
      }
      return [
        ...prev,
        { serviceId, quantity: 1, staffId: defaultStaffId || undefined },
      ];
    });
  }

  function setServiceQty(serviceId: string, qty: number) {
    if (qty <= 0) {
      removeLine(serviceId);
      return;
    }
    setCart((prev) =>
      prev.map((l) => (l.serviceId === serviceId ? { ...l, quantity: qty } : l)),
    );
  }

  function decrementService(serviceId: string) {
    setCart((prev) => {
      const hit = prev.find((l) => l.serviceId === serviceId);
      if (!hit) return prev;
      if (hit.quantity <= 1) return prev.filter((l) => l.serviceId !== serviceId);
      return prev.map((l) =>
        l.serviceId === serviceId ? { ...l, quantity: l.quantity - 1 } : l,
      );
    });
  }

  function setLineStaff(serviceId: string, staffId: string) {
    setCart((prev) =>
      prev.map((l) =>
        l.serviceId === serviceId ? { ...l, staffId: staffId || undefined } : l,
      ),
    );
  }

  function removeLine(serviceId: string) {
    setCart((prev) => prev.filter((l) => l.serviceId !== serviceId));
  }

  async function afterInvoiceActions(invoiceId: string) {
    if (autoPrintDefault) {
      try {
        const detail = await salonApi.invoice(invoiceId);
        const inv = detail.invoice as SalonInvoicePrintData;
        printSalonInvoice(inv, (detail.salon as SalonPrintMeta) ?? salonMeta, printFormat);
      } catch (e) {
        toast.error(e instanceof ApiError ? e.message : 'Print failed');
      }
    }

    if (sendWhatsApp && autoWhatsAppDefault) {
      try {
        const res = await salonApi.sendInvoiceWhatsApp(invoiceId);
        if (res.mode === 'api' && res.sent) {
          toast.success('Invoice sent on WhatsApp');
        } else if (res.url) {
          window.open(res.url, '_blank', 'noopener,noreferrer');
          toast.message('WhatsApp opened — tap Send', { description: res.hint });
        }
      } catch (e) {
        toast.error(e instanceof ApiError ? e.message : 'WhatsApp failed');
      }
    }
  }

  const create = useMutation({
    mutationFn: async () => {
      if (cartDetails.length === 0) throw new Error('Add at least one service');
      const res = await salonApi.createInvoice({
        clientId,
        visitId: activeVisitId || undefined,
        membershipId: membershipId || undefined,
        couponCode: couponCode.trim() || undefined,
        discountAmount: Number(discount) || 0,
        tipAmount: Number(tipAmount) || 0,
        staffTips,
        paymentMethod: membershipId ? 'MEMBERSHIP' : paymentMethod,
        markPaid: true,
        lines: cartDetails.map((l) => ({
          serviceId: l.serviceId,
          staffId: l.staffId || defaultStaffId || undefined,
          description: l.name,
          sacCode: l.sacCode,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          gstPercent: l.gstPercent,
        })),
      });
      return res as { invoice?: { id?: string } };
    },
    onSuccess: async (data) => {
      toast.success('GST invoice created');
      qc.invalidateQueries({ queryKey: ['salon-invoices'] });
      qc.invalidateQueries({ queryKey: ['salon-dashboard'] });
      qc.invalidateQueries({ queryKey: ['salon-clients'] });
      setCart([]);
      setCouponCode('');
      setCouponDiscount(0);
      setMembershipId('');
      setActiveVisitId(null);
      qc.invalidateQueries({ queryKey: ['salon-rooms'] });
      qc.invalidateQueries({ queryKey: ['salon-staff-daily'] });
      const id = data?.invoice?.id;
      if (id) await afterInvoiceActions(String(id));
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Billing failed'),
  });

  const whatsAppOnly = useMutation({
    mutationFn: (invoiceId: string) => salonApi.sendInvoiceWhatsApp(invoiceId),
    onSuccess: (res) => {
      if (res.mode === 'api' && res.sent) toast.success('Sent on WhatsApp');
      else if (res.url) {
        window.open(res.url, '_blank', 'noopener,noreferrer');
        toast.message('WhatsApp opened');
      }
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'WhatsApp failed'),
  });

  async function printExisting(invoiceId: string, format: BillPrintFormat) {
    try {
      const detail = await salonApi.invoice(invoiceId);
      printSalonInvoice(
        detail.invoice as SalonInvoicePrintData,
        (detail.salon as SalonPrintMeta) ?? salonMeta,
        format,
      );
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Print failed');
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!clientId) {
      toast.error('Select client');
      return;
    }
    if (cart.length === 0) {
      toast.error('Add at least one service');
      return;
    }
    create.mutate();
  }

  const checkoutPanel = (compact: boolean) => (
    <div className={compact ? 'space-y-2.5' : 'space-y-4'}>
      <div>
        {!compact && <SalonFieldLabel>Payment</SalonFieldLabel>}
        <BillingPaymentChips compact={compact} value={paymentMethod} onChange={setPaymentMethod} />
      </div>
      <div className={compact ? 'grid grid-cols-2 gap-2' : 'space-y-4'}>
        <div>
          <SalonFieldLabel>{compact ? 'Discount ₹' : 'Discount (₹ manual)'}</SalonFieldLabel>
          <SalonTouchInput
            type="number"
            placeholder="0"
            value={discount}
            onChange={(e) => setDiscount(Number(e.target.value))}
            className={compact ? '!min-h-9 !py-1.5 !text-sm' : undefined}
          />
        </div>
        <div>
          <SalonFieldLabel>Tip ₹</SalonFieldLabel>
          <SalonTouchInput
            type="number"
            placeholder="0"
            value={tipAmount}
            onChange={(e) => setTipAmount(Number(e.target.value))}
            className={compact ? '!min-h-9 !py-1.5 !text-sm' : undefined}
          />
        </div>
      </div>
      <div>
        <SalonFieldLabel>Coupon</SalonFieldLabel>
        <div className="flex gap-2">
          <SalonTouchInput
            placeholder="GLOW10"
            value={couponCode}
            onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
            className={compact ? 'flex-1 !min-h-9 !py-1.5 !text-sm' : 'flex-1'}
          />
          <SalonTouchButton
            type="button"
            variant="ghost"
            className={compact ? '!min-h-9 !w-auto !px-3 !text-xs' : undefined}
            onClick={applyCoupon}
          >
            Apply
          </SalonTouchButton>
        </div>
        {couponDiscount > 0 && (
          <p className="mt-0.5 text-2xs text-emerald-700">Coupon −₹{couponDiscount}</p>
        )}
      </div>
      {clientId && (clientMemberships?.memberships?.length ?? 0) > 0 && (
        <div>
          <SalonFieldLabel>Membership</SalonFieldLabel>
          <SalonTouchSelect
            value={membershipId}
            onChange={(e) => {
              setMembershipId(e.target.value);
              if (e.target.value) setPaymentMethod('MEMBERSHIP');
            }}
            className={compact ? '!min-h-9 !py-1.5 !text-sm' : undefined}
          >
            <option value="">Pay normally</option>
            {(clientMemberships?.memberships ?? []).map((m) => (
              <option key={String(m.id)} value={String(m.id)}>
                {String(m.name)} · ₹{Number(m.prepaidBalance)}
              </option>
            ))}
          </SalonTouchSelect>
        </div>
      )}
      {tipAmount > 0 && (
        <SalonToggleRow
          label="Split tip among therapists"
          checked={splitTips}
          onChange={setSplitTips}
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <span className="shrink-0 text-caption font-semibold uppercase tracking-wide text-[#5C6B63]">
          Print
        </span>
        {(['THERMAL', 'A4', 'A5'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setPrintFormat(f)}
            className={`rounded-lg px-2.5 py-1 text-2xs font-semibold touch-manipulation ${
              printFormat === f
                ? 'bg-[#1F4D3A] text-[#F7F3EC]'
                : 'bg-white text-[#5C6B63] border border-[#1F4D3A]/12'
            }`}
          >
            {formatLabel(f)}
          </button>
        ))}
        <SalonToggleRow
          label="WhatsApp"
          checked={sendWhatsApp}
          onChange={setSendWhatsApp}
        />
      </div>
    </div>
  );

  const previewPanel = (showCollectBtn: boolean) => (
    <SalonBillPreviewCard
      footer={
        showCollectBtn ? (
          <SalonTouchButton
            type="submit"
            variant="accent"
            disabled={create.isPending || cartDetails.length === 0}
            className="mt-3 flex !min-h-11 !bg-[#C4A484] !text-[#1A2420] hover:!brightness-105"
          >
            {create.isPending
              ? 'Creating…'
              : `Collect ${cartDetails.length ? formatInr(preview.total) : ''}${sendWhatsApp ? ' · WA' : ''}`}
          </SalonTouchButton>
        ) : undefined
      }
    >
      <p className="mt-2 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight text-white md:text-3xl">
        {cartDetails.length === 0 ? (
          <span className="text-base text-[#F7F3EC]/70">Tap services to add</span>
        ) : (
          formatInr(preview.total)
        )}
      </p>
      {cartDetails.length > 0 && (
        <>
          {cartDetails.length > 0 && (
            <div className="mt-2">
              <BillingCartCards
                compact
                items={cartDetails.map((l) => ({
                  serviceId: l.serviceId,
                  name: l.name,
                  quantity: l.quantity,
                  total: l.total,
                  staffId: l.staffId,
                }))}
                staff={staffList}
                onQty={setServiceQty}
                onRemove={removeLine}
                onStaff={setLineStaff}
              />
            </div>
          )}
          <ul className="mt-2 space-y-1 border-t border-[#C4A484]/25 pt-2 text-xs text-[#F7F3EC]">
            <li className="flex justify-between">
              <span className="text-[#C4A484]">Taxable</span>
              <span>{formatInr(preview.subtotal)}</span>
            </li>
            <li className="flex justify-between">
              <span className="text-[#C4A484]">CGST / SGST</span>
              <span>
                {formatInr(preview.cgst)} / {formatInr(preview.sgst)}
              </span>
            </li>
            {preview.disc > 0 && (
              <li className="flex justify-between">
                <span className="text-[#C4A484]">Discount</span>
                <span>-{formatInr(preview.disc)}</span>
              </li>
            )}
            {preview.tip > 0 && (
              <li className="flex justify-between">
                <span className="text-[#C4A484]">Tip</span>
                <span>+{formatInr(preview.tip)}</span>
              </li>
            )}
          </ul>
        </>
      )}
    </SalonBillPreviewCard>
  );

  const currentStep = clientId ? (cart.length ? 4 : activeVisitId ? 3 : 2) : 1;
  const invoiceList = invoices?.invoices ?? [];

  return (
    <div
      className={`billing-pos-shell ${cartDetails.length > 0 ? 'billing-has-cta' : ''}`}
    >
      <header className="mb-2 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-2xs font-semibold uppercase tracking-wider text-[#8B6B4A]">
              POS · GST
            </p>
            <h1 className="font-[family-name:var(--font-display)] text-xl leading-tight text-[#1F4D3A] md:text-2xl">
              GST billing
            </h1>
          </div>
          <BillingStepTabs
            billingOnly
            compact
            step={currentStep}
            clientReady={Boolean(clientId)}
          />
        </div>
      </header>

      <div className="mb-2 shrink-0 space-y-2">
        {activeVisitId && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1F4D3A]/10 bg-[#1F4D3A]/5 px-3 py-2 text-xs">
            <span className="text-[#1A2420]">
              Visit from front desk
              {selectedClientName ? ` · ${selectedClientName}` : ''}
            </span>
            <Link
              href="/salon"
              className="inline-flex items-center gap-1 font-semibold text-[#1F4D3A] underline-offset-2 hover:underline"
            >
              <ArrowLeft size={12} />
              Back to rooms
            </Link>
          </div>
        )}
        <BillingClientBar
          compact
          clientId={clientId}
          onClientChange={setClientId}
        />
      </div>

      <form
        id="salon-billing-form"
        onSubmit={onSubmit}
        className="flex min-h-0 flex-1 flex-col gap-2"
      >
        <div className="flex min-h-0 flex-1 flex-col gap-2 md:flex-row md:gap-3">
          <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-[#1F4D3A]/10 bg-white/90 shadow-sm">
            <div className="shrink-0 border-b border-[#1F4D3A]/8 px-3 py-2">
              <p className="text-2xs font-semibold uppercase tracking-wide text-[#5C6B63]">
                Step 3 · Services — tap to add
              </p>
            </div>
            <div className="billing-pos-scroll min-h-0 flex-1 px-3 py-2">
              <BillingServiceCards
                compact
                services={serviceList}
                cartQty={cartQty}
                onAdd={addServiceById}
                onRemove={decrementService}
              />
            </div>
          </section>

          <aside className="hidden min-h-0 w-full shrink-0 flex-col gap-2 md:flex md:w-[min(340px,34vw)]">
            {previewPanel(true)}
            <div className="billing-pos-scroll min-h-0 flex-1 rounded-xl border border-[#1F4D3A]/10 bg-white/90 p-3 shadow-sm">
              <p className="mb-2 text-2xs font-semibold uppercase tracking-wide text-[#5C6B63]">
                Step 4 · Pay
              </p>
              {checkoutPanel(true)}
            </div>
            <BillingTherapistBoard compact />
          </aside>
        </div>

        {cartDetails.length > 0 && (
          <div className="shrink-0 space-y-2 md:hidden">
            {previewPanel(false)}
            <SalonCard className="!p-3">
              <p className="mb-2 text-2xs font-semibold uppercase tracking-wide text-[#5C6B63]">
                Step 4 · Pay
              </p>
              {checkoutPanel(true)}
            </SalonCard>
            <BillingTherapistBoard compact />
          </div>
        )}
      </form>

      {cartDetails.length > 0 && (
        <SalonStickyCta
          formId="salon-billing-form"
          label={create.isPending ? 'Creating bill…' : `Collect ${formatInr(preview.total)}`}
          sublabel={`${formatLabel(printFormat)}${sendWhatsApp ? ' · WhatsApp' : ''}`}
          loading={create.isPending}
          disabled={!clientId || cart.length === 0}
        />
      )}

      {cartDetails.length === 0 && (
      <details className="mt-2 shrink-0 rounded-xl border border-[#1F4D3A]/10 bg-white/90 shadow-sm">
        <summary className="cursor-pointer list-none px-3 py-2 text-2xs font-semibold uppercase tracking-wide text-[#5C6B63] marker:content-none [&::-webkit-details-marker]:hidden">
          Recent invoices ({invoiceList.length})
        </summary>
        <div className="billing-pos-scroll max-h-40 border-t border-[#1F4D3A]/8">
          {invoiceList.map((inv) => (
            <div
              key={String(inv.id)}
              className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F4D3A]/8 px-3 py-2 last:border-0"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#1A2420]">{String(inv.invoiceNo)}</p>
                <p className="text-xs text-[#5C6B63]">
                  {(inv.client as { name?: string })?.name} · {formatInr(Number(inv.total))}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <SalonTouchSelect
                  className="!w-auto !min-h-8 !py-1 !text-xs"
                  defaultValue=""
                  onChange={(e) => {
                    const fmt = e.target.value as BillPrintFormat;
                    if (fmt) printExisting(String(inv.id), fmt);
                    e.target.value = '';
                  }}
                >
                  <option value="">Print…</option>
                  {(['THERMAL', 'A4', 'A5'] as const).map((f) => (
                    <option key={f} value={f}>
                      {formatLabel(f)}
                    </option>
                  ))}
                </SalonTouchSelect>
                <SalonTouchButton
                  type="button"
                  variant="ghost"
                  className="!w-auto !min-h-8 !px-2.5 !text-xs !bg-[#25D366]/15 !text-[#128C7E]"
                  onClick={() => whatsAppOnly.mutate(String(inv.id))}
                >
                  WA
                </SalonTouchButton>
              </div>
            </div>
          ))}
          {invoiceList.length === 0 && (
            <p className="px-3 py-4 text-center text-xs text-[#5C6B63]">No invoices yet</p>
          )}
        </div>
      </details>
      )}
    </div>
  );
}
