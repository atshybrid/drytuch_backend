'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import {
  EmployeeIdCardPreviewFrame,
  ID_CARD_COLOR_PRESETS,
} from '@/features/manufacturing/employees/employee-id-card-preview-frame';

type IdCardOrientation = 'vertical' | 'horizontal';

function normHex(v: string | undefined, fallback: string): string {
  const t = v?.trim();
  if (t && /^#[0-9A-Fa-f]{6}$/.test(t)) return t;
  return fallback;
}

export function HrmIdCardSettingsPanel({ canManage }: { canManage: boolean }) {
  const qc = useQueryClient();
  const settingsQ = useQuery({
    queryKey: ['mfg-settings'],
    queryFn: () => manufacturingApi.settings(),
  });
  const geoQ = useQuery({
    queryKey: ['mfg-hrm-geo'],
    queryFn: () => manufacturingApi.hrmGeoConfig(),
  });

  const existingSettings =
    (settingsQ.data as { settings?: Record<string, unknown> })?.settings ?? {};
  const raw = (existingSettings.hrmConfig as Record<string, unknown>) ?? {};
  const geo = (geoQ.data?.hrmConfig ?? {}) as Record<string, unknown>;
  const settingsPrimary = String(existingSettings.primaryColor ?? '#2F6B47');

  const savedOrientation: IdCardOrientation =
    (raw.idCardOrientation as IdCardOrientation) ??
    (geo.idCardOrientation as IdCardOrientation) ??
    'vertical';
  const savedPrimary = normHex(
    String(raw.idCardPrimaryColor ?? geo.idCardPrimaryColor ?? settingsPrimary),
    normHex(settingsPrimary, '#0b3d28'),
  );
  const savedAccent = normHex(String(raw.idCardAccentColor ?? geo.idCardAccentColor ?? '#f59e0b'), '#f59e0b');

  const [orientation, setOrientation] = useState<IdCardOrientation>(savedOrientation);
  const [primaryColor, setPrimaryColor] = useState(savedPrimary);
  const [accentColor, setAccentColor] = useState(savedAccent);

  useEffect(() => {
    setOrientation(savedOrientation);
    setPrimaryColor(savedPrimary);
    setAccentColor(savedAccent);
  }, [savedOrientation, savedPrimary, savedAccent]);

  const previewQ = useQuery({
    queryKey: ['mfg-id-card-settings-preview', orientation, primaryColor, accentColor],
    queryFn: () =>
      manufacturingApi.hrmIdCardSettingsPreview({
        orientation,
        primaryColor,
        accentColor,
      }),
    staleTime: 30_000,
  });

  const dirty =
    orientation !== savedOrientation ||
    primaryColor !== savedPrimary ||
    accentColor !== savedAccent;

  const saveM = useMutation({
    mutationFn: async () => {
      const hrmConfig = {
        ...raw,
        ...geo,
        idCardOrientation: orientation,
        idCardPrimaryColor: primaryColor,
        idCardAccentColor: accentColor,
      };
      return manufacturingApi.updateSettings({ ...existingSettings, hrmConfig });
    },
    onSuccess: () => {
      toast.success('ID card settings saved');
      qc.invalidateQueries({ queryKey: ['mfg-settings'] });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-geo'] });
      qc.invalidateQueries({ queryKey: ['mfg-id-card-settings-preview'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not save'),
  });

  const sampleId = previewQ.data?.idCardDisplayNumber;
  const previewHint = useMemo(() => {
    if (!sampleId) return 'Card ID uses child company + outlet code + employee number (not EMP-…).';
    return `Example card ID: ${sampleId} — child company · branch code · seq`;
  }, [sampleId]);

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-5">
      <div>
        <h2 className="text-base font-bold text-stone-900">Employee ID card</h2>
        <p className="text-sm text-stone-600 mt-1">
          CR80 layout, brand colours, and live preview. QR opens public verify (name, photo, outlet).
        </p>
        <p className="text-xs text-stone-500 mt-2">{previewHint}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,340px)_1fr]">
        <div className="space-y-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-stone-500 mb-2">Layout</p>
            <div className="flex flex-col gap-2">
              {(
                [
                  { value: 'vertical' as const, label: 'Vertical (portrait)', hint: '54 × 85.6 mm' },
                  { value: 'horizontal' as const, label: 'Horizontal', hint: '85.6 × 54 mm' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={!canManage}
                  onClick={() => canManage && setOrientation(opt.value)}
                  className={`rounded-xl border px-4 py-3 text-left text-sm transition ${
                    orientation === opt.value
                      ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600'
                      : 'border-stone-200 hover:border-stone-300'
                  }`}
                >
                  <span className="font-semibold text-stone-900">{opt.label}</span>
                  <span className="block text-xs text-stone-500 mt-0.5">{opt.hint}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-stone-500 mb-2">Colours</p>
            <div className="flex flex-wrap gap-2 mb-3">
              {ID_CARD_COLOR_PRESETS.map(([p, a]) => (
                <button
                  key={`${p}-${a}`}
                  type="button"
                  disabled={!canManage}
                  title={`${p} / ${a}`}
                  onClick={() => {
                    if (!canManage) return;
                    setPrimaryColor(p);
                    setAccentColor(a);
                  }}
                  className="h-9 w-9 rounded-lg border-2 border-white shadow-sm ring-1 ring-stone-200"
                  style={{ background: `linear-gradient(135deg, ${p} 60%, ${a} 60%)` }}
                />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-stone-600">
                Primary
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="color"
                    disabled={!canManage}
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="h-10 w-full cursor-pointer rounded-lg border border-stone-200"
                  />
                </div>
              </label>
              <label className="text-xs text-stone-600">
                Accent
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="color"
                    disabled={!canManage}
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="h-10 w-full cursor-pointer rounded-lg border border-stone-200"
                  />
                </div>
              </label>
            </div>
          </div>

          {canManage ? (
            <button
              type="button"
              disabled={!dirty || saveM.isPending}
              onClick={() => saveM.mutate()}
              className="w-full rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
            >
              {saveM.isPending ? 'Saving…' : dirty ? 'Save ID card settings' : 'Saved'}
            </button>
          ) : (
            <p className="text-xs text-stone-500">Only HR / company admin can change this.</p>
          )}
        </div>

        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-stone-500 mb-2">Live preview</p>
          {previewQ.isLoading ? (
            <div className="flex min-h-[480px] items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-500 gap-2">
              <Loader2 className="h-5 w-5 animate-spin" />
              Building preview…
            </div>
          ) : previewQ.isError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              Could not load preview. Check API is running and Chrome is installed for Puppeteer exports.
            </div>
          ) : (
            <EmployeeIdCardPreviewFrame
              html={previewQ.data?.html ?? ''}
              layout={previewQ.data?.layout}
              title="ID card settings preview"
            />
          )}
        </div>
      </div>
    </section>
  );
}
