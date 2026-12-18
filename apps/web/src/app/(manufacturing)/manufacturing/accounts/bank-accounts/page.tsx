'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, ChevronDown, Landmark, Plus } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { monthRange, normalizeRetailBranches } from '@/components/manufacturing/mfg-finance-utils';
import { getMfgPermissions, mfgCanFinance } from '@/lib/mfg-permissions';
import { useMfgFinanceLegalEntity } from '@/features/manufacturing/legal-entity/use-mfg-finance-legal-entity';
import { MfgRoleGate } from '@/components/manufacturing/mfg-role-gate';
import {
  MfgDeskHero,
  MfgDeskKpiRow,
  MfgDeskSection,
} from '@/components/manufacturing/mfg-desk-ui';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgInlineError,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';

type BankAccount = {
  id: string;
  label: string;
  bankName: string;
  accountNoMasked?: string | null;
  ifsc?: string | null;
  upiId?: string | null;
  isDefault?: boolean;
  ledgerBalance?: number;
  linkedRetailBranchIds?: string[];
};

type RetailBranch = { id: string; name: string; code: string; legalEntityId?: string | null };

function BranchLinkPicker({
  branches,
  selected,
  onChange,
}: {
  branches: RetailBranch[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const toggle = (id: string) => {
    if (selected.includes(id)) onChange(selected.filter((x) => x !== id));
    else onChange([...selected, id]);
  };
  if (!branches.length) {
    return (
      <p className="rounded-xl border border-dashed border-stone-200 bg-stone-50/80 px-3 py-4 text-xs text-stone-500">
        No retail outlets under this GST company. Map branches in Setup → GST companies.
      </p>
    );
  }
  return (
    <div className="max-h-44 overflow-y-auto rounded-xl border border-stone-200 bg-stone-50/50 p-2 space-y-1">
      <p className="text-2xs uppercase font-semibold text-stone-500 px-2 pb-1">
        Outlet access (none selected = all outlets may use this account)
      </p>
      {branches.map((b) => {
        const on = selected.includes(b.id);
        return (
          <label
            key={b.id}
            className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm cursor-pointer mfg-transition ${
              on ? 'bg-emerald-100/80 border border-emerald-200' : 'hover:bg-white border border-transparent'
            }`}
          >
            <input type="checkbox" checked={on} onChange={() => toggle(b.id)} className="rounded" />
            <span className="font-medium text-stone-800">{b.name}</span>
            <span className="text-stone-400 text-xs font-mono">{b.code}</span>
          </label>
        );
      })}
    </div>
  );
}

function branchLabelMap(branches: RetailBranch[]) {
  return new Map(branches.map((b) => [b.id, `${b.name} (${b.code})`]));
}

function entityOptionLabel(e: { legalName: string; isPrimary?: boolean; gstin?: string | null }) {
  const tag = e.isPrimary ? ' · plant' : ' · trading';
  const gst = e.gstin ? ` · ${e.gstin}` : '';
  return `${e.legalName}${tag}${gst}`;
}

export default function MfgBankAccountsPage() {
  const perms = getMfgPermissions();
  const canAccess = mfgCanFinance(perms);
  const {
    entities,
    effectiveEntityId,
    entityName,
    entityLocked,
    setHqEntityId,
    entitiesLoading,
  } = useMfgFinanceLegalEntity();
  const qc = useQueryClient();
  const [formOpen, setFormOpen] = useState(true);
  const [form, setForm] = useState({
    label: '',
    bankName: '',
    accountNo: '',
    ifsc: '',
    upiId: '',
    isDefault: false,
    linkedRetailBranchIds: [] as string[],
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLinks, setEditLinks] = useState<string[]>([]);
  const [ledgerAccountId, setLedgerAccountId] = useState<string | null>(null);
  const { from: ledgerFrom, to: ledgerTo } = monthRange();

  const branchesQ = useQuery({
    queryKey: ['mfg-retail-branches', 'ACTIVE'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
    enabled: canAccess,
  });

  const listQ = useQuery({
    queryKey: ['mfg-bank-accounts', effectiveEntityId],
    queryFn: async () => {
      const res = await manufacturingApi.listTreasuryBankAccounts(effectiveEntityId);
      return (res.accounts ?? []) as BankAccount[];
    },
    enabled: canAccess && Boolean(effectiveEntityId),
  });

  const ledgerQ = useQuery({
    queryKey: ['mfg-bank-ledger', ledgerAccountId, ledgerFrom, ledgerTo],
    queryFn: () => manufacturingApi.treasuryBankLedger(ledgerAccountId!, ledgerFrom, ledgerTo),
    enabled: Boolean(ledgerAccountId),
  });

  const allBranches = useMemo(
    () => normalizeRetailBranches(branchesQ.data) as RetailBranch[],
    [branchesQ.data],
  );

  const branchesForEntity = useMemo(() => {
    if (!effectiveEntityId) return allBranches;
    return allBranches.filter((b) => !b.legalEntityId || b.legalEntityId === effectiveEntityId);
  }, [allBranches, effectiveEntityId]);

  const branchLabels = useMemo(() => branchLabelMap(allBranches), [allBranches]);

  useEffect(() => {
    setForm((f) => ({ ...f, linkedRetailBranchIds: [] }));
    setEditingId(null);
    setLedgerAccountId(null);
  }, [effectiveEntityId]);

  const createM = useMutation({
    mutationFn: () =>
      manufacturingApi.createTreasuryBankAccount({
        legalEntityId: effectiveEntityId,
        label: form.label.trim(),
        bankName: form.bankName.trim(),
        accountNo: form.accountNo.trim() || undefined,
        ifsc: form.ifsc.trim() || undefined,
        upiId: form.upiId.trim() || undefined,
        isDefault: form.isDefault,
        linkedRetailBranchIds: form.linkedRetailBranchIds.length ? form.linkedRetailBranchIds : undefined,
      }),
    onSuccess: async () => {
      setForm({
        label: '',
        bankName: '',
        accountNo: '',
        ifsc: '',
        upiId: '',
        isDefault: false,
        linkedRetailBranchIds: [],
      });
      await qc.invalidateQueries({ queryKey: ['mfg-bank-accounts'] });
    },
  });

  const updateLinksM = useMutation({
    mutationFn: ({ id, linkedRetailBranchIds }: { id: string; linkedRetailBranchIds: string[] }) =>
      manufacturingApi.updateTreasuryBankAccount(id, { linkedRetailBranchIds }),
    onSuccess: async () => {
      setEditingId(null);
      await qc.invalidateQueries({ queryKey: ['mfg-bank-accounts'] });
    },
  });

  const accounts = listQ.data ?? [];
  const totalBalance = accounts.reduce((s, a) => s + Number(a.ledgerBalance ?? 0), 0);
  const defaultAccount = accounts.find((a) => a.isDefault);

  const formatLinked = (ids?: string[]) => {
    if (!ids?.length) return 'All outlets';
    if (ids.length <= 2) return ids.map((id) => branchLabels.get(id) ?? id.slice(0, 8)).join(', ');
    return `${ids.length} outlets`;
  };

  const canSave =
    Boolean(effectiveEntityId) && form.label.trim() && form.bankName.trim() && !createM.isPending;

  return (
    <MfgRoleGate allowed={canAccess}>
      <div className="space-y-6 pb-8">
        <nav className="text-xs text-stone-500">
          <Link href="/manufacturing" className="hover:text-emerald-800">Dashboard</Link>
          <span className="mx-1.5">/</span>
          <Link href="/manufacturing/accounts" className="hover:text-emerald-800">Accounts</Link>
          <span className="mx-1.5">/</span>
          <span className="text-stone-700 font-medium">Bank accounts</span>
        </nav>

        <MfgDeskHero
          badge="Finance"
          title="Company bank accounts"
          subtitle={
            entityName
              ? `Books and balances for ${entityName}. Each GST legal entity keeps its own bank ledger.`
              : 'Register bank accounts per GST company — plant and child trading units are separate.'
          }
          action={
            <Link href="/manufacturing/accounts/day-book">
              <MfgBtn variant="secondary" size="sm">Day book</MfgBtn>
            </Link>
          }
        />

        {!entityLocked && entities.length > 0 ? (
          <MfgCard padding="sm" className="border-stone-200/80">
            <div className="flex flex-wrap items-end gap-3">
              <MfgField label="View & filter accounts" className="min-w-[260px] flex-1">
                <MfgSelect
                  value={effectiveEntityId ?? ''}
                  onChange={(e) => setHqEntityId(e.target.value)}
                  disabled={entitiesLoading}
                  className="text-sm"
                >
                  {entities.map((e) => (
                    <option key={e.id} value={e.id}>{entityOptionLabel(e)}</option>
                  ))}
                </MfgSelect>
              </MfgField>
              <p className="text-xs text-stone-600 pb-2 max-w-md">
                Switch GST company to see that unit&apos;s accounts. New accounts use the company selected in the form below.
              </p>
            </div>
          </MfgCard>
        ) : entityLocked && entityName ? (
          <MfgCard padding="sm" className="border-emerald-200 bg-emerald-50/50">
            <p className="text-sm text-stone-800 flex items-center gap-2">
              <Building2 size={16} className="text-emerald-800 shrink-0" aria-hidden="true" />
              <span><strong>GST company:</strong> {entityName}</span>
            </p>
          </MfgCard>
        ) : null}

        <MfgDeskKpiRow
          items={[
            { label: 'Total balance', value: formatInr(totalBalance), tone: 'ok' },
            { label: 'Accounts', value: accounts.length },
            {
              label: 'Default account',
              value: defaultAccount?.label?.split('—')[0]?.trim() ?? '—',
              hint: defaultAccount ? 'Collections & payouts' : 'Set one when adding',
            },
            {
              label: 'Outlets (scope)',
              value: branchesForEntity.length,
              hint: 'Under this GST',
            },
          ]}
        />

        <div className="grid gap-6 lg:grid-cols-5">
          <div className="lg:col-span-3 space-y-4">
            <MfgDeskSection
              title="Registered accounts"
              hint={entityName ? `Showing ${entityName}` : 'Select a GST company'}
            >
              {listQ.isError ? <MfgInlineError message="Failed to load accounts" /> : null}
              {listQ.isLoading ? (
                <MfgCard className="py-10 text-center text-sm text-stone-500">Loading accounts…</MfgCard>
              ) : accounts.length === 0 ? (
                <MfgCard className="py-10 text-center">
                  <Landmark className="mx-auto h-10 w-10 text-stone-300" aria-hidden="true" />
                  <p className="mt-3 font-medium text-stone-800">No bank accounts yet</p>
                  <p className="text-sm text-stone-500 mt-1">Add the first account for this GST company.</p>
                  <MfgBtn className="mt-4" size="sm" onClick={() => setFormOpen(true)}>
                    <Plus size={16} className="mr-1" aria-hidden="true" /> Add account
                  </MfgBtn>
                </MfgCard>
              ) : (
                <ul className="space-y-3">
                  {accounts.map((a) => (
                    <li key={a.id}>
                      <MfgCard padding="sm" className="border-stone-200/80 shadow-sm">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-stone-900">{a.label}</p>
                              {a.isDefault ? (
                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-2xs font-bold uppercase text-emerald-900">
                                  Default
                                </span>
                              ) : null}
                            </div>
                            <p className="text-sm text-stone-600 mt-0.5">
                              {a.bankName}
                              {a.accountNoMasked ? ` · ${a.accountNoMasked}` : ''}
                              {a.ifsc ? ` · ${a.ifsc}` : ''}
                            </p>
                            {a.upiId ? (
                              <p className="text-xs text-stone-500 mt-0.5 font-mono">UPI {a.upiId}</p>
                            ) : null}
                            <p className="text-xs text-stone-500 mt-1">{formatLinked(a.linkedRetailBranchIds)}</p>
                          </div>
                          <p className="text-xl font-bold text-emerald-900 tabular-nums shrink-0">
                            {formatInr(a.ledgerBalance ?? 0)}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2 mt-4 pt-3 border-t border-stone-100">
                          <MfgBtn
                            size="sm"
                            variant="secondary"
                            onClick={() => setLedgerAccountId(ledgerAccountId === a.id ? null : a.id)}
                          >
                            {ledgerAccountId === a.id ? 'Hide ledger' : 'This month ledger'}
                          </MfgBtn>
                          <MfgBtn
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditingId(editingId === a.id ? null : a.id);
                              setEditLinks(a.linkedRetailBranchIds ?? []);
                            }}
                          >
                            Outlet links
                          </MfgBtn>
                        </div>

                        {ledgerAccountId === a.id ? (
                          <div className="mt-4 rounded-xl bg-emerald-50/40 border border-emerald-100 p-3">
                            <p className="text-sm font-semibold text-stone-800 mb-2">Ledger — {a.label}</p>
                            {ledgerQ.isLoading ? (
                              <p className="text-sm text-stone-500">Loading entries…</p>
                            ) : (
                              <div className="overflow-x-auto -mx-1">
                                <table className="w-full text-xs min-w-[520px]">
                                  <thead>
                                    <tr className="text-stone-500 uppercase text-2xs border-b border-emerald-100">
                                      <th className="py-1 pr-2 text-left">Date</th>
                                      <th className="py-1 pr-2 text-left">Type</th>
                                      <th className="py-1 pr-2 text-left">Narration</th>
                                      <th className="py-1 pr-2 text-right">In</th>
                                      <th className="py-1 pr-2 text-right">Out</th>
                                      <th className="py-1 text-right">Bal</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {((ledgerQ.data?.entries ?? []) as Array<Record<string, unknown>>).length === 0 ? (
                                      <tr>
                                        <td colSpan={6} className="py-4 text-center text-stone-500">
                                          No postings this month
                                        </td>
                                      </tr>
                                    ) : (
                                      ((ledgerQ.data?.entries ?? []) as Array<Record<string, unknown>>).map((e) => (
                                        <tr key={String(e.id)} className="border-b border-emerald-50">
                                          <td className="py-1.5 pr-2">{String(e.entryDate ?? '')}</td>
                                          <td className="py-1.5 pr-2">
                                            {String(e.sourceType ?? '').replace(/_/g, ' ')}
                                          </td>
                                          <td className="py-1.5 pr-2 max-w-[160px] truncate">
                                            {String(e.narration ?? '—')}
                                          </td>
                                          <td className="py-1.5 pr-2 text-right text-emerald-700">
                                            {e.direction === 'IN' ? formatInr(Number(e.amount)) : '—'}
                                          </td>
                                          <td className="py-1.5 pr-2 text-right text-red-700">
                                            {e.direction === 'OUT' ? formatInr(Number(e.amount)) : '—'}
                                          </td>
                                          <td className="py-1.5 text-right font-medium">
                                            {formatInr(Number(e.balanceAfter ?? 0))}
                                          </td>
                                        </tr>
                                      ))
                                    )}
                                  </tbody>
                                </table>
                              </div>
                            )}
                            <p className="text-2xs text-stone-500 mt-2">
                              Full filters:{' '}
                              <Link href="/manufacturing/accounts/day-book" className="text-emerald-800 underline">
                                Day book → Bank
                              </Link>
                            </p>
                          </div>
                        ) : null}

                        {editingId === a.id ? (
                          <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50/80 p-3">
                            <p className="text-sm font-medium text-stone-800 mb-2">Outlet access</p>
                            <BranchLinkPicker
                              branches={branchesForEntity}
                              selected={editLinks}
                              onChange={setEditLinks}
                            />
                            <div className="flex gap-2 mt-3">
                              <MfgBtn
                                size="sm"
                                onClick={() =>
                                  updateLinksM.mutate({ id: a.id, linkedRetailBranchIds: editLinks })
                                }
                                disabled={updateLinksM.isPending}
                              >
                                Save links
                              </MfgBtn>
                              <MfgBtn size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                                Cancel
                              </MfgBtn>
                            </div>
                          </div>
                        ) : null}
                      </MfgCard>
                    </li>
                  ))}
                </ul>
              )}
            </MfgDeskSection>
          </div>

          <div className="lg:col-span-2">
            <MfgCard className="lg:sticky lg:top-4 border-emerald-200/60 shadow-md">
              <button
                type="button"
                className="flex w-full items-center justify-between gap-2 text-left lg:cursor-default"
                onClick={() => setFormOpen((o) => !o)}
                aria-expanded={formOpen}
              >
                <div>
                  <p className="font-bold text-stone-900 flex items-center gap-2">
                    <Plus size={18} className="text-emerald-800" aria-hidden="true" />
                    Add bank account
                  </p>
                  <p className="text-xs text-stone-500 mt-0.5">New ledger under selected GST company</p>
                </div>
                <ChevronDown
                  size={18}
                  className={`text-stone-400 shrink-0 lg:hidden mfg-transition ${formOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {formOpen ? (
                <div className="mt-4 space-y-3 border-t border-stone-100 pt-4">
                  {entityLocked ? (
                    <MfgField label="GST company">
                      <p className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2.5 text-sm font-medium text-stone-800">
                        {entityName ?? 'This company'}
                      </p>
                    </MfgField>
                  ) : (
                    <MfgField label="GST company (child / plant)" hint="Account books post under this legal entity">
                      <MfgSelect
                        value={effectiveEntityId ?? ''}
                        onChange={(e) => setHqEntityId(e.target.value)}
                        disabled={entitiesLoading || !entities.length}
                      >
                        {entities.map((e) => (
                          <option key={e.id} value={e.id}>{entityOptionLabel(e)}</option>
                        ))}
                      </MfgSelect>
                    </MfgField>
                  )}

                  <MfgField label="Account label">
                    <MfgInput
                      value={form.label}
                      onChange={(e) => setForm({ ...form, label: e.target.value })}
                      placeholder="HDFC Current — collections"
                    />
                  </MfgField>
                  <MfgField label="Bank name">
                    <MfgInput
                      value={form.bankName}
                      onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                      placeholder="HDFC Bank"
                    />
                  </MfgField>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <MfgField label="Account number">
                      <MfgInput
                        value={form.accountNo}
                        onChange={(e) => setForm({ ...form, accountNo: e.target.value })}
                        autoComplete="off"
                      />
                    </MfgField>
                    <MfgField label="IFSC">
                      <MfgInput
                        value={form.ifsc}
                        onChange={(e) => setForm({ ...form, ifsc: e.target.value.toUpperCase() })}
                        placeholder="HDFC0001234"
                      />
                    </MfgField>
                  </div>
                  <MfgField label="UPI ID (optional)">
                    <MfgInput
                      value={form.upiId}
                      onChange={(e) => setForm({ ...form, upiId: e.target.value })}
                      placeholder="store@hdfc"
                    />
                  </MfgField>

                  <label className="flex items-start gap-2 rounded-xl border border-stone-200 bg-stone-50/60 px-3 py-2.5 text-sm text-stone-700 cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={form.isDefault}
                      onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
                    />
                    <span>
                      <span className="font-medium">Default for this GST company</span>
                      <span className="block text-xs text-stone-500">Suggested for UPI QR and branch deposits</span>
                    </span>
                  </label>

                  <MfgField label="Outlet access">
                    <BranchLinkPicker
                      branches={branchesForEntity}
                      selected={form.linkedRetailBranchIds}
                      onChange={(ids) => setForm({ ...form, linkedRetailBranchIds: ids })}
                    />
                  </MfgField>

                  {createM.isError ? (
                    <MfgInlineError message="Could not save — check company scope and try again" />
                  ) : null}

                  <MfgBtn className="w-full" onClick={() => createM.mutate()} disabled={!canSave}>
                    {createM.isPending ? 'Saving…' : 'Save bank account'}
                  </MfgBtn>
                </div>
              ) : null}
            </MfgCard>

            <p className="mt-3 text-xs text-stone-500 px-1">
              <Link href="/manufacturing/accounts/company-cash" className="text-emerald-800 font-semibold underline">
                Company cash
              </Link>
              {' '}totals include these bank balances for the same GST scope.
            </p>
          </div>
        </div>
      </div>
    </MfgRoleGate>
  );
}
