'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { workspaceApi } from '@/lib/api/workspace';
import { ApiError } from '@/lib/api/client';
import { ExternalLink, Globe, Pencil, ShieldCheck, Trash2 } from 'lucide-react';
import { WorkspaceBrandingPanel } from '@/components/workspace/workspace-branding-panel';
import { WorkspaceAgreementPanel } from '@/components/workspace/workspace-agreement-panel';
import { INDIAN_STATES } from '@/lib/indian-states';
import {
  WorkspaceBtn,
  WorkspaceCard,
  WorkspaceField,
  WorkspaceFormGrid,
  WorkspaceInput,
  WorkspacePageHeader,
  WorkspaceTabs,
  WorkspaceTextarea,
} from '@/components/workspace/workspace-ui';

const SELECT_CLASS =
  'block w-full min-h-10 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm leading-normal text-slate-900 shadow-sm';

function StateSelect({
  value,
  onChange,
  placeholder = 'Select state',
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <select className={SELECT_CLASS} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{placeholder}</option>
      {INDIAN_STATES.map((s) => (
        <option key={s} value={s}>{s}</option>
      ))}
    </select>
  );
}

const TABS = [
  { id: 'property', label: 'Property' },
  { id: 'domain', label: 'Domain' },
  { id: 'billing', label: 'Billing & GST' },
  { id: 'team', label: 'Admin access' },
  { id: 'agreement', label: 'Agreement' },
  { id: 'marketing', label: 'Vacant ads' },
  { id: 'email', label: 'Email (GoDaddy)' },
  { id: 'brand', label: 'Branding' },
  { id: 'bank', label: 'Bank & invoice' },
  { id: 'whatsapp', label: 'WhatsApp' },
];

export default function WorkspaceSettingsPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState('property');
  const { data, isLoading } = useQuery({
    queryKey: ['workspace-settings'],
    queryFn: workspaceApi.settings,
  });

  const teamUsersQ = useQuery({
    queryKey: ['workspace-team-users'],
    queryFn: workspaceApi.teamUsers,
    enabled: tab === 'team',
  });
  const teamRolesQ = useQuery({
    queryKey: ['workspace-team-roles'],
    queryFn: workspaceApi.teamRoles,
    enabled: tab === 'team',
  });
  const [staffForm, setStaffForm] = useState({
    roleCode: 'WORKSPACE_MANAGER',
    firstName: '',
    lastName: '',
    email: '',
    mobile: '',
    password: '',
    mpin: '',
  });
  const [editStaff, setEditStaff] = useState<Record<string, unknown> | null>(null);
  const [staffEditForm, setStaffEditForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    mobile: '',
    roleCode: 'WORKSPACE_MANAGER',
    mpin: '',
    password: '',
  });

  const updateStaff = useMutation({
    mutationFn: () =>
      workspaceApi.updateTeamUser(String(editStaff!.id), {
        firstName: staffEditForm.firstName,
        lastName: staffEditForm.lastName,
        email: staffEditForm.email,
        mobile: staffEditForm.mobile,
        roleCode: staffEditForm.roleCode,
        ...(staffEditForm.mpin ? { mpin: staffEditForm.mpin } : {}),
        ...(staffEditForm.password ? { password: staffEditForm.password } : {}),
      }),
    onSuccess: () => {
      toast.success('User updated');
      setEditStaff(null);
      qc.invalidateQueries({ queryKey: ['workspace-team-users'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Update failed'),
  });

  const removeStaff = useMutation({
    mutationFn: (id: string) => workspaceApi.removeTeamUser(id),
    onSuccess: () => {
      toast.success('Access removed');
      qc.invalidateQueries({ queryKey: ['workspace-team-users'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Remove failed'),
  });

  const inviteStaff = useMutation({
    mutationFn: () => workspaceApi.inviteTeamUser(staffForm),
    onSuccess: (res) => {
      toast.success((res as { message?: string })?.message ?? 'User invited');
      setStaffForm({
        roleCode: 'WORKSPACE_MANAGER',
        firstName: '',
        lastName: '',
        email: '',
        mobile: '',
        password: '',
        mpin: '',
      });
      qc.invalidateQueries({ queryKey: ['workspace-team-users'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Invite failed'),
  });

  const [form, setForm] = useState({
    propertyName: '',
    tagline: '',
    description: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    gstin: '',
    legalName: '',
    invoiceSignatureUrl: '',
    invoiceStampUrl: '',
    authorizedSignatoryName: '',
    gstRegistrations: [] as Array<{
      id: string;
      state: string;
      gstin: string;
      legalName: string;
      invoicePrefix: string;
      bankName: string;
      bankAccountNo: string;
      bankIfsc: string;
      bankBranch: string;
      upiId: string;
      signatureUrl: string;
      stampUrl: string;
      authorizedSignatoryName: string;
    }>,
    pan: '',
    logoUrl: '',
    faviconUrl: '',
    galleryImages: [] as string[],
    primaryColor: '#1E3A5F',
    accentColor: '#3B82F6',
    slug: '',
    customDomain: '',
    invoicePrefix: 'WR',
    invoiceDueDay: '5',
    defaultBillFormat: 'A4',
    bankName: '',
    bankAccountNo: '',
    bankIfsc: '',
    bankBranch: '',
    upiId: '',
    invoiceFooterNote: '',
    invoiceTermsNote: '',
    defaultGstPercent: '18',
    rentGstPercent: '',
    maintenanceGstPercent: '',
    powerGstPercent: '0',
    metaPixelId: '',
    googleAdsId: '',
    vacantAdsEnabled: false,
    leaseTemplateHtml: '',
    whatsappNumber: '',
    whatsappEnabled: false,
    whatsappPhoneNumberId: '',
    whatsappBusinessAccountId: '',
    whatsappAccessToken: '',
    emailEnabled: false,
    smtpHost: 'smtpout.secureserver.net',
    smtpPort: '465',
    smtpSecure: true,
    smtpUser: '',
    smtpPassword: '',
    smtpFromName: '',
    smtpPasswordConfigured: false,
    emailProvider: 'resend',
    resendApiKey: '',
    resendApiKeyConfigured: false,
    testEmailTo: '',
  });

  useEffect(() => {
    const s = data?.settings;
    if (!s) return;
    setForm({
      propertyName: String(s.propertyName ?? ''),
      tagline: String(s.tagline ?? ''),
      description: String(s.description ?? ''),
      phone: String(s.phone ?? ''),
      email: String(s.email ?? ''),
      address: String(s.address ?? ''),
      city: String(s.city ?? ''),
      state: String(s.state ?? ''),
      pincode: String(s.pincode ?? ''),
      gstin: String(s.gstin ?? ''),
      legalName: String(s.legalName ?? ''),
      invoiceSignatureUrl: String(s.invoiceSignatureUrl ?? ''),
      invoiceStampUrl: String(s.invoiceStampUrl ?? ''),
      authorizedSignatoryName: String(s.authorizedSignatoryName ?? ''),
      gstRegistrations: Array.isArray(s.gstRegistrations)
        ? (s.gstRegistrations as Array<{
            id?: string;
            state: string;
            gstin: string;
            legalName?: string;
            invoicePrefix?: string;
            bankName?: string;
            bankAccountNo?: string;
            bankIfsc?: string;
            bankBranch?: string;
            upiId?: string;
            signatureUrl?: string;
            stampUrl?: string;
            authorizedSignatoryName?: string;
          }>).map(
            (r) => ({
              id: r.id ?? crypto.randomUUID(),
              state: r.state ?? '',
              gstin: r.gstin ?? '',
              legalName: r.legalName ?? '',
              invoicePrefix: r.invoicePrefix ?? '',
              bankName: r.bankName ?? '',
              bankAccountNo: r.bankAccountNo ?? '',
              bankIfsc: r.bankIfsc ?? '',
              bankBranch: r.bankBranch ?? '',
              upiId: r.upiId ?? '',
              signatureUrl: r.signatureUrl ?? '',
              stampUrl: r.stampUrl ?? '',
              authorizedSignatoryName: r.authorizedSignatoryName ?? '',
            }),
          )
        : [],
      pan: String(s.pan ?? ''),
      logoUrl: String(s.logoUrl ?? ''),
      faviconUrl: String(s.faviconUrl ?? ''),
      galleryImages: Array.isArray(s.galleryImages)
        ? (s.galleryImages as string[])
        : [],
      primaryColor: String(s.primaryColor ?? '#1E3A5F'),
      accentColor: String(s.accentColor ?? '#3B82F6'),
      slug: String(s.slug ?? ''),
      customDomain: String(s.customDomain ?? ''),
      invoicePrefix: String(s.invoicePrefix ?? 'WR'),
      invoiceDueDay: String(s.invoiceDueDay ?? 5),
      defaultBillFormat: String(s.defaultBillFormat ?? 'A4'),
      bankName: String(s.bankName ?? ''),
      bankAccountNo: String(s.bankAccountNo ?? ''),
      bankIfsc: String(s.bankIfsc ?? ''),
      bankBranch: String(s.bankBranch ?? ''),
      upiId: String(s.upiId ?? ''),
      invoiceFooterNote: String(s.invoiceFooterNote ?? ''),
      invoiceTermsNote: String(s.invoiceTermsNote ?? ''),
      defaultGstPercent: String(s.defaultGstPercent ?? 18),
      rentGstPercent: s.rentGstPercent != null ? String(s.rentGstPercent) : '',
      maintenanceGstPercent:
        s.maintenanceGstPercent != null ? String(s.maintenanceGstPercent) : '',
      powerGstPercent: String(s.powerGstPercent ?? 0),
      metaPixelId: String(s.metaPixelId ?? ''),
      googleAdsId: String(s.googleAdsId ?? ''),
      vacantAdsEnabled: Boolean(s.vacantAdsEnabled),
      leaseTemplateHtml: String(s.leaseTemplateHtml ?? ''),
      whatsappNumber: String(s.whatsappNumber ?? ''),
      whatsappEnabled: Boolean(s.whatsappEnabled),
      whatsappPhoneNumberId: String(s.whatsappPhoneNumberId ?? ''),
      whatsappBusinessAccountId: String(s.whatsappBusinessAccountId ?? ''),
      whatsappAccessToken: String(s.whatsappAccessToken ?? ''),
      emailEnabled: Boolean(s.emailEnabled),
      smtpHost: String(s.smtpHost ?? 'smtpout.secureserver.net'),
      smtpPort: String(s.smtpPort ?? 465),
      smtpSecure: Boolean(s.smtpSecure ?? true),
      smtpUser: String(s.smtpUser ?? ''),
      smtpPassword: '',
      smtpFromName: String(s.smtpFromName ?? ''),
      smtpPasswordConfigured: Boolean(s.smtpPasswordConfigured),
      emailProvider: String(s.emailProvider ?? 'resend'),
      resendApiKey: '',
      resendApiKeyConfigured: Boolean(s.resendApiKeyConfigured),
      testEmailTo: '',
    });
  }, [data]);

  const save = useMutation({
    mutationFn: () => {
      const {
        slug: _slug,
        customDomain: _domain,
        invoiceDueDay,
        smtpPasswordConfigured: _smtpPwdConfigured,
        resendApiKeyConfigured: _resendKeyConfigured,
        testEmailTo: _testEmailTo,
        ...payload
      } = form;
      return workspaceApi.updateSettings({
        ...payload,
        phone: form.phone.replace(/\s/g, '').slice(0, 20),
        pincode: form.pincode.trim().slice(0, 10),
        pan: form.pan.trim().slice(0, 10).toUpperCase(),
        invoicePrefix: form.invoicePrefix.trim().slice(0, 10),
        metaPixelId: form.metaPixelId.trim().slice(0, 50),
        googleAdsId: form.googleAdsId.trim().slice(0, 50),
        logoUrl: form.logoUrl.trim().slice(0, 500),
        faviconUrl: form.faviconUrl.trim().slice(0, 500),
        galleryImages: form.galleryImages.map((u) => u.trim()).filter(Boolean).slice(0, 12),
        invoiceDueDay: Number(invoiceDueDay),
        defaultGstPercent: Number(form.defaultGstPercent),
        rentGstPercent: form.rentGstPercent.trim() ? Number(form.rentGstPercent) : null,
        maintenanceGstPercent: form.maintenanceGstPercent.trim()
          ? Number(form.maintenanceGstPercent)
          : null,
        powerGstPercent: Number(form.powerGstPercent),
        emailEnabled: form.emailEnabled,
        smtpHost: form.smtpHost.trim() || 'smtpout.secureserver.net',
        smtpPort: Number(form.smtpPort) || 465,
        smtpSecure: form.smtpSecure,
        smtpUser: form.smtpUser.trim() || undefined,
        smtpFromName: form.smtpFromName.trim() || undefined,
        ...(form.smtpPassword.trim() ? { smtpPassword: form.smtpPassword } : {}),
        ...(form.resendApiKey.trim() ? { resendApiKey: form.resendApiKey } : {}),
        emailProvider: form.emailProvider,
        gstRegistrations: form.gstRegistrations
          .filter((r) => r.state.trim() && r.gstin.trim())
          .map((r) => ({
            id: r.id,
            state: r.state.trim().slice(0, 100),
            gstin: r.gstin.trim().toUpperCase().slice(0, 15),
            legalName: r.legalName.trim().slice(0, 255) || undefined,
            invoicePrefix: r.invoicePrefix.trim().slice(0, 10) || undefined,
            bankName: r.bankName.trim() || undefined,
            bankAccountNo: r.bankAccountNo.trim() || undefined,
            bankIfsc: r.bankIfsc.trim().toUpperCase() || undefined,
            bankBranch: r.bankBranch.trim() || undefined,
            upiId: r.upiId.trim() || undefined,
            signatureUrl: r.signatureUrl.trim().slice(0, 500) || undefined,
            stampUrl: r.stampUrl.trim().slice(0, 500) || undefined,
            authorizedSignatoryName: r.authorizedSignatoryName.trim().slice(0, 150) || undefined,
          })),
        invoiceSignatureUrl: form.invoiceSignatureUrl.trim().slice(0, 500) || undefined,
        invoiceStampUrl: form.invoiceStampUrl.trim().slice(0, 500) || undefined,
        authorizedSignatoryName: form.authorizedSignatoryName.trim().slice(0, 150) || undefined,
        leaseTemplateHtml: form.leaseTemplateHtml.trim() || null,
      });
    },
    onSuccess: () => {
      toast.success('Settings saved');
      qc.invalidateQueries({ queryKey: ['workspace-settings'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const testEmail = useMutation({
    mutationFn: async () => {
      await save.mutateAsync();
      const to =
        form.testEmailTo.trim() ||
        form.email.trim() ||
        undefined;
      return workspaceApi.sendTestEmail(to);
    },
    onSuccess: (res) => {
      const r = res as { to?: string };
      toast.success(`Test email sent to ${r.to ?? form.testEmailTo ?? form.email}`);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Test email failed'),
  });

  const syncWa = useMutation({
    mutationFn: () => workspaceApi.ensureWhatsAppTemplates(),
    onSuccess: (res) => {
      toast.success((res as { message?: string })?.message ?? 'Templates synced');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Sync failed'),
  });

  const set = (key: keyof typeof form, value: string | boolean | string[] | Array<{ id: string; state: string; gstin: string; legalName: string }>) =>
    setForm((f) => ({ ...f, [key]: value }));

  const updateGstReg = (
    idx: number,
    field:
      | 'state'
      | 'gstin'
      | 'legalName'
      | 'invoicePrefix'
      | 'bankName'
      | 'bankAccountNo'
      | 'bankIfsc'
      | 'bankBranch'
      | 'upiId'
      | 'signatureUrl'
      | 'stampUrl'
      | 'authorizedSignatoryName',
    value: string,
  ) => {
    setForm((f) => {
      const next = [...f.gstRegistrations];
      next[idx] = { ...next[idx], [field]: value };
      return { ...f, gstRegistrations: next };
    });
  };

  const addGstReg = () =>
    setForm((f) => ({
      ...f,
      gstRegistrations: [
        ...f.gstRegistrations,
        {
          id: crypto.randomUUID(),
          state: 'Telangana',
          gstin: '',
          legalName: '',
          invoicePrefix: '',
          bankName: '',
          bankAccountNo: '',
          bankIfsc: '',
          bankBranch: '',
          upiId: '',
          signatureUrl: '',
          stampUrl: '',
          authorizedSignatoryName: '',
        },
      ],
    }));

  const removeGstReg = (idx: number) =>
    setForm((f) => ({
      ...f,
      gstRegistrations: f.gstRegistrations.filter((_, i) => i !== idx),
    }));

  const publicUrl = form.customDomain
    ? `https://${form.customDomain.replace(/^https?:\/\//, '').split('/')[0]}`
    : form.slug
      ? `/rent/${form.slug}`
      : '';

  if (isLoading) return <p className="text-sm text-slate-500">Loading settings…</p>;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <WorkspacePageHeader
        eyebrow="Configuration"
        title="Property settings"
        subtitle="GST, bank details, invoice branding, WhatsApp — all in one place"
      />

      <WorkspaceTabs tabs={TABS} active={tab} onChange={setTab} />

      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <WorkspaceCard className="space-y-5">
          {tab === 'property' && (
            <>
              <WorkspaceField
                label="Display name (brand)"
                hint="Shown on website & app — e.g. DaxinSpace"
              >
                <WorkspaceInput value={form.propertyName} onChange={(e) => set('propertyName', e.target.value)} />
              </WorkspaceField>
              <WorkspaceField label="Tagline">
                <WorkspaceInput value={form.tagline} onChange={(e) => set('tagline', e.target.value)} />
              </WorkspaceField>
              <WorkspaceField label="Description" hint="Shown on public listing page">
                <WorkspaceTextarea rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} />
              </WorkspaceField>
              <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
                <WorkspaceField label="Phone">
                  <WorkspaceInput value={form.phone} onChange={(e) => set('phone', e.target.value)} />
                </WorkspaceField>
                <WorkspaceField label="Email">
                  <WorkspaceInput type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
                </WorkspaceField>
              </div>
              <WorkspaceField label="Address">
                <WorkspaceTextarea rows={2} value={form.address} onChange={(e) => set('address', e.target.value)} />
              </WorkspaceField>
              <div className="grid gap-4 sm:grid-cols-3">
                <WorkspaceField label="City">
                  <WorkspaceInput value={form.city} onChange={(e) => set('city', e.target.value)} />
                </WorkspaceField>
                <WorkspaceField label="State">
                  <StateSelect value={form.state} onChange={(v) => set('state', v)} />
                </WorkspaceField>
                <WorkspaceField label="Pincode">
                  <WorkspaceInput value={form.pincode} onChange={(e) => set('pincode', e.target.value)} />
                </WorkspaceField>
              </div>
            </>
          )}

          {tab === 'domain' && (
            <>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 text-sm text-emerald-950">
                <p className="flex items-center gap-2 font-semibold">
                  <ShieldCheck size={18} />
                  SSL (HTTPS)
                </p>
                <p className="mt-2 text-emerald-900/90">
                  When your domain points to our server, Let&apos;s Encrypt SSL is issued
                  automatically. Use <strong>https://</strong> in bookmarks — no extra setup.
                </p>
              </div>

              <WorkspaceField label="Public slug" hint="Used in Gumasta URL — contact support to change">
                <WorkspaceInput value={form.slug} readOnly className="bg-slate-50 text-slate-600" />
              </WorkspaceField>

              <WorkspaceField
                label="Custom domain"
                hint="Your own website e.g. daxinspace.com — set in Super Admin"
              >
                <WorkspaceInput
                  value={form.customDomain || '— not set —'}
                  readOnly
                  className="bg-slate-50 text-slate-600"
                />
              </WorkspaceField>

              {publicUrl ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                    <Globe size={16} />
                    Public listing URL
                  </p>
                  <a
                    href={publicUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-blue-800 hover:underline"
                  >
                    {publicUrl}
                    <ExternalLink size={14} />
                  </a>
                </div>
              ) : null}

              <div className="rounded-2xl border border-blue-200 bg-blue-50/80 p-4 text-sm text-blue-950">
                <p className="font-semibold">DNS (GoDaddy or registrar)</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
                  <li>
                    <strong>A record</strong> @ → your VPS IP (website + admin login on same domain)
                  </li>
                  <li>
                    Optional <strong>CNAME</strong> www → @ (or A record for www)
                  </li>
                  <li>Email MX records stay on GoDaddy — do not change for website</li>
                </ul>
              </div>
            </>
          )}

          {tab === 'email' && (
            <>
              <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-950">
                <p className="font-semibold">DNS check (DigitalOcean)</p>
                <p className="mt-2 text-xs leading-relaxed">
                  Resend needs DKIM on <code className="rounded bg-white px-1">send.daxinspace.com</code>.
                  Add TXT record <code className="rounded bg-white px-1">resend._domainkey.send</code> from
                  Resend → Domains → Records. Without DKIM, emails may not arrive.
                  Check delivery in{' '}
                  <a href="https://resend.com/emails" className="underline" target="_blank" rel="noreferrer">
                    Resend → Logs
                  </a>.
                </p>
              </div>

              <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={form.emailEnabled}
                  onChange={(e) => set('emailEnabled', e.target.checked)}
                />
                Enable invoice & reminder emails
              </label>

              <WorkspaceField label="Delivery method" hint="Resend works on DigitalOcean VPS">
                <select
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
                  value={form.emailProvider}
                  onChange={(e) => set('emailProvider', e.target.value)}
                >
                  <option value="resend">Resend API (HTTPS) — recommended</option>
                  <option value="smtp">GoDaddy SMTP direct (blocked on VPS)</option>
                </select>
              </WorkspaceField>

              <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
                <WorkspaceField
                  label="Resend API key"
                  hint={form.resendApiKeyConfigured ? 'Saved — enter only to change' : 'From resend.com → API Keys'}
                >
                  <WorkspaceInput
                    type="password"
                    placeholder={form.resendApiKeyConfigured ? '••••••••' : 're_...'}
                    value={form.resendApiKey}
                    onChange={(e) => set('resendApiKey', e.target.value)}
                  />
                </WorkspaceField>
                <WorkspaceField label="From name" hint="e.g. DaxinSpace Billing">
                  <WorkspaceInput
                    value={form.smtpFromName}
                    onChange={(e) => set('smtpFromName', e.target.value)}
                  />
                </WorkspaceField>
                <WorkspaceField label="From email" hint="Enter billing@daxinspace.com — app sends via billing@send.daxinspace.com (Resend)">
                  <WorkspaceInput
                    type="email"
                    placeholder="billing@daxinspace.com"
                    value={form.smtpUser}
                    onChange={(e) => set('smtpUser', e.target.value.trim())}
                  />
                </WorkspaceField>
                <WorkspaceField
                  label="Test email to"
                  hint="Optional — who receives the test (e.g. nagarthinagendrareddy@gmail.com)"
                >
                  <WorkspaceInput
                    type="email"
                    placeholder="recipient@gmail.com"
                    value={form.testEmailTo}
                    onChange={(e) => set('testEmailTo', e.target.value.trim())}
                  />
                </WorkspaceField>
              </div>

              <details className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                <summary className="cursor-pointer font-semibold text-slate-900">
                  GoDaddy SMTP (optional — not working on VPS)
                </summary>
                <div className="mt-3 grid gap-4 sm:grid-cols-2 sm:items-start">
                  <WorkspaceField label="SMTP password">
                    <WorkspaceInput
                      type="password"
                      placeholder={form.smtpPasswordConfigured ? '••••••••' : 'Mailbox password'}
                      value={form.smtpPassword}
                      onChange={(e) => set('smtpPassword', e.target.value)}
                    />
                  </WorkspaceField>
                  <WorkspaceField label="SMTP host">
                    <WorkspaceInput
                      value={form.smtpHost}
                      onChange={(e) => set('smtpHost', e.target.value)}
                    />
                  </WorkspaceField>
                  <WorkspaceField label="SMTP port">
                    <WorkspaceInput
                      value={form.smtpPort}
                      onChange={(e) => set('smtpPort', e.target.value)}
                    />
                  </WorkspaceField>
                </div>
                <label className="mt-3 flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={form.smtpSecure}
                    onChange={(e) => set('smtpSecure', e.target.checked)}
                  />
                  SSL port 465
                </label>
              </details>

              <p className="text-xs text-slate-500">
                Tenants need email on the <strong>Tenants</strong> page. Billing → Email sends invoice;
                Reminders sends email + WhatsApp when enabled.
              </p>

              <WorkspaceBtn
                type="button"
                variant="secondary"
                disabled={testEmail.isPending}
                onClick={() => testEmail.mutate()}
              >
                {testEmail.isPending ? 'Sending test…' : 'Save & send test email'}
              </WorkspaceBtn>
            </>
          )}

          {tab === 'billing' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                <p className="font-semibold text-slate-900">Display vs legal name</p>
                <p className="mt-1 leading-relaxed">
                  <strong>{form.propertyName || 'Display name'}</strong> is your brand on the website.
                  Add as many <strong>legal entities</strong> as you need — even multiple in the
                  same state. Pick the correct one per office when more than one shares a state.
                </p>
              </div>

              <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4">
                <p className="mb-4 text-sm font-semibold text-blue-950">Primary GST entity</p>
                <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
                  <WorkspaceField label="State" hint="Property / primary registration state">
                    <StateSelect value={form.state} onChange={(v) => set('state', v)} />
                  </WorkspaceField>
                  <WorkspaceField label="Company PAN">
                    <WorkspaceInput value={form.pan} onChange={(e) => set('pan', e.target.value.toUpperCase())} />
                  </WorkspaceField>
                  <WorkspaceField label="Legal name on invoice" hint="Registered company name">
                    <WorkspaceInput
                      placeholder="e.g. Daxin Space Pvt Ltd"
                      value={form.legalName}
                      onChange={(e) => set('legalName', e.target.value)}
                    />
                  </WorkspaceField>
                  <WorkspaceField label="GSTIN" hint="Primary — used when no state match">
                    <WorkspaceInput
                      value={form.gstin}
                      onChange={(e) => set('gstin', e.target.value.toUpperCase())}
                    />
                  </WorkspaceField>
                  <WorkspaceField label="Invoice prefix" hint="e.g. DS — primary entity invoices">
                    <WorkspaceInput
                      value={form.invoicePrefix}
                      onChange={(e) => set('invoicePrefix', e.target.value.toUpperCase())}
                      placeholder="DS"
                    />
                  </WorkspaceField>
                </div>
                <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-white p-3">
                  <p className="mb-3 text-xs font-semibold uppercase text-slate-500">
                    Invoice sign & stamp (primary GST entity)
                  </p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <WorkspaceField label="Authorised signatory name">
                      <WorkspaceInput
                        value={form.authorizedSignatoryName}
                        onChange={(e) => set('authorizedSignatoryName', e.target.value)}
                        placeholder="Printed above signature on PDF"
                      />
                    </WorkspaceField>
                    <WorkspaceField label="Signature image URL">
                      <WorkspaceInput
                        value={form.invoiceSignatureUrl}
                        onChange={(e) => set('invoiceSignatureUrl', e.target.value)}
                        placeholder="/uploads/... or upload below"
                      />
                    </WorkspaceField>
                    <WorkspaceField label="Stamp image URL">
                      <WorkspaceInput
                        value={form.invoiceStampUrl}
                        onChange={(e) => set('invoiceStampUrl', e.target.value)}
                        placeholder="/uploads/... or upload below"
                      />
                    </WorkspaceField>
                    <div className="flex flex-wrap gap-2 sm:col-span-2">
                      <WorkspaceBtn
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => document.getElementById('primary-sig-upload')?.click()}
                      >
                        Upload signature
                      </WorkspaceBtn>
                      <input
                        id="primary-sig-upload"
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const res = await workspaceApi.uploadInvoiceSignImages([file]);
                            const url = res.urls[0];
                            if (url) set('invoiceSignatureUrl', url);
                            toast.success('Signature uploaded');
                          } catch (err) {
                            toast.error(err instanceof ApiError ? err.message : 'Upload failed');
                          }
                          e.target.value = '';
                        }}
                      />
                      <WorkspaceBtn
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => document.getElementById('primary-stamp-upload')?.click()}
                      >
                        Upload stamp
                      </WorkspaceBtn>
                      <input
                        id="primary-stamp-upload"
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const res = await workspaceApi.uploadInvoiceSignImages([file]);
                            const url = res.urls[0];
                            if (url) set('invoiceStampUrl', url);
                            toast.success('Stamp uploaded');
                          } catch (err) {
                            toast.error(err instanceof ApiError ? err.message : 'Upload failed');
                          }
                          e.target.value = '';
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 p-4">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-800">Additional GST registrations</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      Same state lo multiple entities add cheyochu. Office wizard lo correct entity
                      pick cheyandi when tenant state matches more than one.
                    </p>
                  </div>
                  <WorkspaceBtn
                    type="button"
                    variant="secondary"
                    className="shrink-0 self-start sm:self-center"
                    onClick={addGstReg}
                  >
                    + Add registration
                  </WorkspaceBtn>
                </div>
                {form.gstRegistrations.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-3 text-xs text-slate-500">
                    No extra registrations — primary legal name &amp; GSTIN above will be used.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {form.gstRegistrations.map((row, idx) => (
                      <div
                        key={row.id || idx}
                        className="rounded-xl border border-slate-100 bg-slate-50/80 p-4"
                      >
                        <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
                          <WorkspaceField label="State">
                            <StateSelect
                              value={row.state}
                              onChange={(v) => updateGstReg(idx, 'state', v)}
                            />
                          </WorkspaceField>
                          <WorkspaceField label="GSTIN">
                            <WorkspaceInput
                              placeholder="15-character GSTIN"
                              value={row.gstin}
                              onChange={(e) => updateGstReg(idx, 'gstin', e.target.value.toUpperCase())}
                            />
                          </WorkspaceField>
                          <div className="sm:col-span-2">
                            <WorkspaceField label="Legal name">
                              <WorkspaceInput
                                placeholder="Registered company name"
                                value={row.legalName}
                                onChange={(e) => updateGstReg(idx, 'legalName', e.target.value)}
                              />
                            </WorkspaceField>
                          </div>
                          <WorkspaceField label="Invoice prefix" hint="Separate series per GST entity">
                            <WorkspaceInput
                              placeholder="e.g. DS2"
                              value={row.invoicePrefix}
                              onChange={(e) =>
                                updateGstReg(idx, 'invoicePrefix', e.target.value.toUpperCase())
                              }
                            />
                          </WorkspaceField>
                          <div className="sm:col-span-2 rounded-xl border border-dashed border-slate-200 bg-white p-3">
                            <p className="mb-3 text-xs font-semibold uppercase text-slate-500">
                              Bank account for this GST entity
                            </p>
                            <div className="grid gap-3 sm:grid-cols-2">
                              <WorkspaceField label="Bank name">
                                <WorkspaceInput
                                  value={row.bankName}
                                  onChange={(e) => updateGstReg(idx, 'bankName', e.target.value)}
                                />
                              </WorkspaceField>
                              <WorkspaceField label="Account number">
                                <WorkspaceInput
                                  value={row.bankAccountNo}
                                  onChange={(e) =>
                                    updateGstReg(idx, 'bankAccountNo', e.target.value)
                                  }
                                />
                              </WorkspaceField>
                              <WorkspaceField label="IFSC">
                                <WorkspaceInput
                                  value={row.bankIfsc}
                                  onChange={(e) =>
                                    updateGstReg(idx, 'bankIfsc', e.target.value.toUpperCase())
                                  }
                                />
                              </WorkspaceField>
                              <WorkspaceField label="Branch">
                                <WorkspaceInput
                                  value={row.bankBranch}
                                  onChange={(e) => updateGstReg(idx, 'bankBranch', e.target.value)}
                                />
                              </WorkspaceField>
                              <WorkspaceField label="UPI (optional)" className="sm:col-span-2">
                                <WorkspaceInput
                                  value={row.upiId}
                                  onChange={(e) => updateGstReg(idx, 'upiId', e.target.value)}
                                />
                              </WorkspaceField>
                            </div>
                          </div>
                          <div className="sm:col-span-2 rounded-xl border border-dashed border-slate-200 bg-white p-3">
                            <p className="mb-3 text-xs font-semibold uppercase text-slate-500">
                              Sign & stamp for this GST entity
                            </p>
                            <div className="grid gap-3 sm:grid-cols-2">
                              <WorkspaceField label="Authorised signatory">
                                <WorkspaceInput
                                  value={row.authorizedSignatoryName}
                                  onChange={(e) =>
                                    updateGstReg(idx, 'authorizedSignatoryName', e.target.value)
                                  }
                                />
                              </WorkspaceField>
                              <WorkspaceField label="Signature URL">
                                <WorkspaceInput
                                  value={row.signatureUrl}
                                  onChange={(e) => updateGstReg(idx, 'signatureUrl', e.target.value)}
                                />
                              </WorkspaceField>
                              <WorkspaceField label="Stamp URL">
                                <WorkspaceInput
                                  value={row.stampUrl}
                                  onChange={(e) => updateGstReg(idx, 'stampUrl', e.target.value)}
                                />
                              </WorkspaceField>
                              <div className="flex flex-wrap gap-2 sm:col-span-2">
                                <WorkspaceBtn
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={() =>
                                    document.getElementById(`gst-sig-${idx}`)?.click()
                                  }
                                >
                                  Upload signature
                                </WorkspaceBtn>
                                <input
                                  id={`gst-sig-${idx}`}
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (!file) return;
                                    try {
                                      const res = await workspaceApi.uploadInvoiceSignImages([file]);
                                      const url = res.urls[0];
                                      if (url) updateGstReg(idx, 'signatureUrl', url);
                                      toast.success('Signature uploaded');
                                    } catch (err) {
                                      toast.error(
                                        err instanceof ApiError ? err.message : 'Upload failed',
                                      );
                                    }
                                    e.target.value = '';
                                  }}
                                />
                                <WorkspaceBtn
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={() =>
                                    document.getElementById(`gst-stamp-${idx}`)?.click()
                                  }
                                >
                                  Upload stamp
                                </WorkspaceBtn>
                                <input
                                  id={`gst-stamp-${idx}`}
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (!file) return;
                                    try {
                                      const res = await workspaceApi.uploadInvoiceSignImages([file]);
                                      const url = res.urls[0];
                                      if (url) updateGstReg(idx, 'stampUrl', url);
                                      toast.success('Stamp uploaded');
                                    } catch (err) {
                                      toast.error(
                                        err instanceof ApiError ? err.message : 'Upload failed',
                                      );
                                    }
                                    e.target.value = '';
                                  }}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                        <div className="mt-3 flex justify-end">
                          <button
                            type="button"
                            className="rounded-xl border border-red-200 px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                            onClick={() => removeGstReg(idx)}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 p-4">
                <p className="mb-4 text-sm font-semibold text-slate-800">Invoice defaults</p>
                <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
                  <WorkspaceField label="Due day of month" hint="e.g. 5 = pay by 5th">
                    <WorkspaceInput type="number" min={1} max={28} value={form.invoiceDueDay} onChange={(e) => set('invoiceDueDay', e.target.value)} />
                  </WorkspaceField>
                  <WorkspaceField label="Default print format">
                    <select
                      className={SELECT_CLASS}
                      value={form.defaultBillFormat}
                      onChange={(e) => set('defaultBillFormat', e.target.value)}
                    >
                      <option value="A4">A4</option>
                      <option value="A5">A5</option>
                    </select>
                  </WorkspaceField>
                  <WorkspaceField label="Default GST %" hint="Rent & CAM when line-specific blank">
                    <WorkspaceInput
                      type="number"
                      min={0}
                      max={28}
                      step="0.01"
                      inputMode="decimal"
                      value={form.defaultGstPercent}
                      onChange={(e) => set('defaultGstPercent', e.target.value)}
                    />
                  </WorkspaceField>
                  <WorkspaceField label="Electricity GST %" hint="Usually 0 — power is pass-through">
                    <WorkspaceInput
                      type="number"
                      min={0}
                      max={28}
                      step="0.01"
                      inputMode="decimal"
                      value={form.powerGstPercent}
                      onChange={(e) => set('powerGstPercent', e.target.value)}
                    />
                  </WorkspaceField>
                  <WorkspaceField label="Rent GST %" hint="Blank = use default">
                    <WorkspaceInput
                      type="number"
                      min={0}
                      max={28}
                      step="0.01"
                      inputMode="decimal"
                      placeholder="Same as default"
                      value={form.rentGstPercent}
                      onChange={(e) => set('rentGstPercent', e.target.value)}
                    />
                  </WorkspaceField>
                  <WorkspaceField label="CAM GST %" hint="Blank = use default">
                    <WorkspaceInput
                      type="number"
                      min={0}
                      max={28}
                      step="0.01"
                      inputMode="decimal"
                      placeholder="Same as default"
                      value={form.maintenanceGstPercent}
                      onChange={(e) => set('maintenanceGstPercent', e.target.value)}
                    />
                  </WorkspaceField>
                </div>
              </div>

              <p className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-xs leading-relaxed text-blue-900">
                Same state → CGST+SGST · Different state → IGST. Per-office GSTIN &amp; rate in
                Manage offices.
              </p>
            </div>
          )}

          {tab === 'team' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                <p className="text-sm font-semibold text-slate-800">Admin & manager logins</p>
                <p className="mt-1 text-xs text-slate-600">
                  Create mobile + MPIN access for property managers. CA access is under GST reports.
                </p>
              </div>

              {(teamRolesQ.data?.roles ?? []).length > 0 && (
                <div className="rounded-2xl border border-slate-200 p-4">
                  <p className="text-sm font-semibold text-slate-800">Role management</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Roles available when inviting staff (CA is invited from GST reports).
                  </p>
                  <ul className="mt-3 space-y-2 text-sm">
                    {(teamRolesQ.data?.roles ?? []).map((r) => (
                      <li
                        key={String(r.id)}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-white px-3 py-2"
                      >
                        <span className="font-medium">{String(r.name)}</span>
                        <span className="text-xs text-slate-500">{String(r.code)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {(teamUsersQ.data?.users ?? []).length > 0 && (
                <div className="overflow-x-auto rounded-2xl border border-slate-200">
                  <table className="w-full min-w-[520px] text-sm">
                    <thead className="bg-slate-50 text-left text-xs text-slate-500">
                      <tr>
                        <th className="px-3 py-2">User</th>
                        <th className="px-3 py-2">Mobile</th>
                        <th className="px-3 py-2">Roles</th>
                        <th className="px-3 py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {(teamUsersQ.data?.users ?? []).map((u) => (
                        <tr key={String(u.id)} className="border-t border-slate-100">
                          <td className="px-3 py-2">
                            {String(u.firstName)} {String(u.lastName)}
                            <div className="text-xs text-slate-500">{String(u.email)}</div>
                          </td>
                          <td className="px-3 py-2 text-xs">{String(u.mobile)}</td>
                          <td className="px-3 py-2 text-xs text-slate-600">
                            {(u.roles as Array<{ name: string }>)?.map((r) => r.name).join(', ')}
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex gap-1">
                              <button
                                type="button"
                                className="rounded p-1 hover:bg-slate-100"
                                onClick={() => {
                                  const roles = (u.roles as Array<{ code: string }>) ?? [];
                                  setEditStaff(u);
                                  setStaffEditForm({
                                    firstName: String(u.firstName ?? ''),
                                    lastName: String(u.lastName ?? ''),
                                    email: String(u.email ?? ''),
                                    mobile: String(u.mobile ?? ''),
                                    roleCode: roles[0]?.code ?? 'WORKSPACE_MANAGER',
                                    mpin: '',
                                    password: '',
                                  });
                                }}
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                type="button"
                                className="rounded p-1 text-red-500 hover:bg-red-50"
                                onClick={() => {
                                  if (confirm('Remove this user access?')) {
                                    removeStaff.mutate(String(u.id));
                                  }
                                }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <form
                className="grid gap-3 sm:grid-cols-2"
                onSubmit={(e: FormEvent) => {
                  e.preventDefault();
                  inviteStaff.mutate();
                }}
              >
                <WorkspaceField label="Role">
                  <select
                    className={SELECT_CLASS}
                    value={staffForm.roleCode}
                    onChange={(e) => setStaffForm((f) => ({ ...f, roleCode: e.target.value }))}
                  >
                    {(teamRolesQ.data?.roles ?? [])
                      .filter((r) =>
                        ['TENANT_ADMIN', 'WORKSPACE_MANAGER'].includes(String(r.code)),
                      )
                      .map((r) => (
                        <option key={String(r.id)} value={String(r.code)}>
                          {String(r.name)}
                        </option>
                      ))}
                  </select>
                </WorkspaceField>
                <WorkspaceField label="First name">
                  <WorkspaceInput
                    required
                    value={staffForm.firstName}
                    onChange={(e) => setStaffForm((f) => ({ ...f, firstName: e.target.value }))}
                  />
                </WorkspaceField>
                <WorkspaceField label="Email">
                  <WorkspaceInput
                    required
                    type="email"
                    value={staffForm.email}
                    onChange={(e) => setStaffForm((f) => ({ ...f, email: e.target.value }))}
                  />
                </WorkspaceField>
                <WorkspaceField label="Mobile">
                  <WorkspaceInput
                    required
                    value={staffForm.mobile}
                    onChange={(e) => setStaffForm((f) => ({ ...f, mobile: e.target.value }))}
                  />
                </WorkspaceField>
                <WorkspaceField label="Password">
                  <WorkspaceInput
                    required
                    type="password"
                    value={staffForm.password}
                    onChange={(e) => setStaffForm((f) => ({ ...f, password: e.target.value }))}
                  />
                </WorkspaceField>
                <WorkspaceField label="MPIN">
                  <WorkspaceInput
                    required
                    value={staffForm.mpin}
                    onChange={(e) => setStaffForm((f) => ({ ...f, mpin: e.target.value }))}
                  />
                </WorkspaceField>
                <div className="sm:col-span-2">
                  <WorkspaceBtn type="submit" disabled={inviteStaff.isPending}>
                    {inviteStaff.isPending ? 'Creating…' : 'Create login'}
                  </WorkspaceBtn>
                </div>
              </form>
            </div>
          )}

          {tab === 'agreement' && (
            <WorkspaceAgreementPanel
              value={form.leaseTemplateHtml}
              onChange={(v) => set('leaseTemplateHtml', v)}
              onResetDefault={() => set('leaseTemplateHtml', '')}
            />
          )}

          {tab === 'marketing' && (
            <>
              <div className="rounded-2xl border border-violet-200 bg-violet-50/80 p-4 text-sm text-violet-950">
                <p className="font-semibold">Vacant unit campaigns</p>
                <p className="mt-2 text-violet-900/90">
                  Sync vacant units to Meta & Google catalog feeds. Add feed URLs in Meta Commerce
                  Manager and Google Merchant Center, then run ads to your public listing.
                </p>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.vacantAdsEnabled}
                  onChange={(e) => set('vacantAdsEnabled', e.target.checked)}
                />
                Enable vacant unit catalog feeds
              </label>
              <WorkspaceField label="Meta Pixel ID" hint="Tracks enquiries on public listing">
                <WorkspaceInput
                  value={form.metaPixelId}
                  onChange={(e) => set('metaPixelId', e.target.value)}
                  placeholder="e.g. 1616560050078753"
                />
              </WorkspaceField>
              <WorkspaceField label="Google Ads ID" hint="AW- conversion tag (optional)">
                <WorkspaceInput
                  value={form.googleAdsId}
                  onChange={(e) => set('googleAdsId', e.target.value)}
                  placeholder="AW-XXXXXXXXX"
                />
              </WorkspaceField>
              {form.slug ? (
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
                  <p className="font-semibold text-slate-800">Catalog feed URLs</p>
                  <p className="text-xs text-slate-600">
                    Google XML:{' '}
                    <code className="break-all rounded bg-white px-1">
                      /api/v1/workspace/public/feeds/google-vacant.xml?slug={form.slug}
                    </code>
                  </p>
                  <p className="text-xs text-slate-600">
                    Meta CSV:{' '}
                    <code className="break-all rounded bg-white px-1">
                      /api/v1/workspace/public/feeds/meta-vacant.csv?slug={form.slug}
                    </code>
                  </p>
                  {publicUrl ? (
                    <a
                      href={publicUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-blue-800 hover:underline"
                    >
                      Public listing {publicUrl} <ExternalLink size={14} />
                    </a>
                  ) : null}
                </div>
              ) : null}
            </>
          )}

          {tab === 'brand' && (
            <WorkspaceBrandingPanel
              form={{
                logoUrl: form.logoUrl,
                faviconUrl: form.faviconUrl,
                galleryImages: form.galleryImages,
                primaryColor: form.primaryColor,
                accentColor: form.accentColor,
                propertyName: form.propertyName,
                tagline: form.tagline,
              }}
              set={(key, value) => set(key as keyof typeof form, value)}
            />
          )}

          {tab === 'bank' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                <strong>Per-GST bank accounts</strong> — each GSTIN can have its own account on invoices.
                Open the{' '}
                <button
                  type="button"
                  className="font-semibold underline"
                  onClick={() => setTab('billing')}
                >
                  Billing & GST
                </button>{' '}
                tab and edit bank fields under each GST registration.
              </div>
              <div className="rounded-2xl border border-slate-200 p-4">
                <p className="mb-4 text-sm font-semibold text-slate-800">Bank details</p>
                <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
                  <div className="sm:col-span-2">
                    <WorkspaceField label="Bank name">
                      <WorkspaceInput value={form.bankName} onChange={(e) => set('bankName', e.target.value)} />
                    </WorkspaceField>
                  </div>
                  <WorkspaceField label="Account number">
                    <WorkspaceInput value={form.bankAccountNo} onChange={(e) => set('bankAccountNo', e.target.value)} />
                  </WorkspaceField>
                  <WorkspaceField label="IFSC">
                    <WorkspaceInput value={form.bankIfsc} onChange={(e) => set('bankIfsc', e.target.value.toUpperCase())} />
                  </WorkspaceField>
                  <WorkspaceField label="Branch">
                    <WorkspaceInput value={form.bankBranch} onChange={(e) => set('bankBranch', e.target.value)} />
                  </WorkspaceField>
                  <WorkspaceField label="UPI ID" hint="Shown on invoice for quick pay">
                    <WorkspaceInput value={form.upiId} onChange={(e) => set('upiId', e.target.value)} placeholder="name@upi" />
                  </WorkspaceField>
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 p-4">
                <p className="mb-4 text-sm font-semibold text-slate-800">Invoice notes</p>
                <div className="space-y-4">
                  <WorkspaceField label="Invoice footer note">
                    <WorkspaceInput value={form.invoiceFooterNote} onChange={(e) => set('invoiceFooterNote', e.target.value)} placeholder="Thank you for your business" />
                  </WorkspaceField>
                  <WorkspaceField label="Payment terms" hint="Printed below bank details">
                    <WorkspaceTextarea rows={3} value={form.invoiceTermsNote} onChange={(e) => set('invoiceTermsNote', e.target.value)} />
                  </WorkspaceField>
                </div>
              </div>
            </div>
          )}

          {tab === 'whatsapp' && (
            <>
              <WorkspaceField label="WhatsApp business number">
                <WorkspaceInput value={form.whatsappNumber} onChange={(e) => set('whatsappNumber', e.target.value)} />
              </WorkspaceField>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.whatsappEnabled}
                  onChange={(e) => set('whatsappEnabled', e.target.checked)}
                />
                Enable rent reminders & invoice WhatsApp
              </label>
              <p className="text-xs font-medium text-slate-500">Meta Cloud API (optional)</p>
              <WorkspaceField label="Phone Number ID">
                <WorkspaceInput value={form.whatsappPhoneNumberId} onChange={(e) => set('whatsappPhoneNumberId', e.target.value)} />
              </WorkspaceField>
              <WorkspaceField label="Business Account ID">
                <WorkspaceInput value={form.whatsappBusinessAccountId} onChange={(e) => set('whatsappBusinessAccountId', e.target.value)} />
              </WorkspaceField>
              <WorkspaceField label="Access token">
                <WorkspaceInput type="password" value={form.whatsappAccessToken} onChange={(e) => set('whatsappAccessToken', e.target.value)} />
              </WorkspaceField>
              <WorkspaceBtn type="button" variant="secondary" disabled={syncWa.isPending} onClick={() => syncWa.mutate()}>
                Sync Meta templates
              </WorkspaceBtn>
            </>
          )}

          <WorkspaceBtn type="submit" disabled={save.isPending} className="w-full">
            {save.isPending ? 'Saving…' : 'Save settings'}
          </WorkspaceBtn>
        </WorkspaceCard>
      </form>

      {editStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-xl"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              updateStaff.mutate();
            }}
          >
            <h2 className="font-bold text-slate-900">Edit user</h2>
            <WorkspaceField label="Role">
              <select
                className={SELECT_CLASS}
                value={staffEditForm.roleCode}
                onChange={(e) => setStaffEditForm((f) => ({ ...f, roleCode: e.target.value }))}
              >
                {(teamRolesQ.data?.roles ?? [])
                  .filter((r) =>
                    ['TENANT_ADMIN', 'WORKSPACE_MANAGER', 'ACCOUNTANT'].includes(String(r.code)),
                  )
                  .map((r) => (
                    <option key={String(r.id)} value={String(r.code)}>
                      {String(r.name)}
                    </option>
                  ))}
              </select>
            </WorkspaceField>
            <WorkspaceInput
              required
              placeholder="First name"
              value={staffEditForm.firstName}
              onChange={(e) => setStaffEditForm({ ...staffEditForm, firstName: e.target.value })}
            />
            <WorkspaceInput
              required
              type="email"
              value={staffEditForm.email}
              onChange={(e) => setStaffEditForm({ ...staffEditForm, email: e.target.value })}
            />
            <WorkspaceInput
              required
              value={staffEditForm.mobile}
              onChange={(e) => setStaffEditForm({ ...staffEditForm, mobile: e.target.value })}
            />
            <WorkspaceInput
              placeholder="New MPIN (optional)"
              value={staffEditForm.mpin}
              onChange={(e) => setStaffEditForm({ ...staffEditForm, mpin: e.target.value })}
            />
            <WorkspaceInput
              type="password"
              placeholder="New password (optional)"
              value={staffEditForm.password}
              onChange={(e) => setStaffEditForm({ ...staffEditForm, password: e.target.value })}
            />
            <div className="flex gap-2">
              <WorkspaceBtn type="submit" disabled={updateStaff.isPending} className="flex-1">
                Save
              </WorkspaceBtn>
              <WorkspaceBtn type="button" variant="secondary" className="flex-1" onClick={() => setEditStaff(null)}>
                Cancel
              </WorkspaceBtn>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
