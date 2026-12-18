import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcon } from '../../components/material-icon';
import { B, tabular } from './theme';
import type { FleetData, ReadingKind, SaveReading, Vehicle } from './types';
import {
  byDate,
  dayTotal,
  daysInMonth,
  daysRun,
  datesWithReadings,
  driven,
  fmtKm,
  formatEntryDateLabel,
  isoOf,
  monthTotal,
  shiftIsoDate,
  todaySummary,
} from './fleetStats';
import { ReadingSheet } from './ReadingSheet';
import { FleetVehicleDocStrip } from './FleetVehicleDocStrip';

type Props = {
  data: FleetData;
  monthLabel: string;
  onBack: () => void;
  onShare: () => void;
  onEntryDateChange: (iso: string) => void;
  onMaintenance: (v: Vehicle) => void;
  onCapture: (anchorKm: number) => Promise<number[]>;
  onSave: (r: SaveReading) => Promise<void>;
};

const VCOL = [B.green, B.copper, B.slate];
const dLabel = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' });

const sq = {
  width: 42,
  height: 42,
  borderRadius: 14,
  backgroundColor: B.surface,
  borderWidth: 1,
  borderColor: B.line,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
};

export function FleetScreen({
  data,
  monthLabel,
  onBack,
  onShare,
  onEntryDateChange,
  onMaintenance,
  onCapture,
  onSave,
}: Props) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'today' | 'report'>('today');
  const [f, setF] = useState('all');
  const [sel, setSel] = useState(data.todayISO);
  const [all, setAll] = useState(false);
  const [rd, setRd] = useState<null | { v: Vehicle; kind: ReadingKind }>(null);

  const today = data.todayISO;
  const entryDate = data.entryDateISO;
  const rs = data.readings;
  const canEditEntry = entryDate === today;

  return (
    <View style={{ flex: 1, backgroundColor: B.bg }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingHorizontal: 16,
          paddingTop: insets.top + 8,
          paddingBottom: 10,
        }}
      >
        <Pressable onPress={onBack} accessibilityLabel="Back" style={sq}>
          <MaterialIcon name="chevron-left" size={22} color={B.ink} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 22, fontWeight: '800', color: B.ink, letterSpacing: -0.3 }}>
            Fleet & odometer
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <MaterialIcon name="store-outline" size={14} color={B.muted} />
            <Text style={{ color: B.muted, fontSize: 12.5 }}>
              {data.branchCode} · {data.vehicles.length} vehicles
            </Text>
          </View>
        </View>
        <Pressable onPress={onShare} accessibilityLabel="Share report" style={sq}>
          <MaterialIcon name="share-variant" size={20} color={B.ink} />
        </Pressable>
      </View>

      <View
        style={{
          flexDirection: 'row',
          backgroundColor: B.surface,
          borderWidth: 1,
          borderColor: B.line,
          borderRadius: 14,
          padding: 3,
          marginHorizontal: 16,
          marginBottom: 10,
        }}
      >
        {([['today', 'Today entry'], ['report', 'Report']] as const).map(([k, l]) => (
          <Pressable
            key={k}
            onPress={() => setTab(k)}
            style={{
              flex: 1,
              height: 38,
              borderRadius: 11,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: tab === k ? B.greenSoft : 'transparent',
            }}
          >
            <Text style={{ fontWeight: '700', color: tab === k ? B.green : B.muted }}>{l}</Text>
          </Pressable>
        ))}
      </View>

      {tab === 'today' ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginHorizontal: 16,
            marginBottom: 10,
            paddingVertical: 8,
            paddingHorizontal: 12,
            backgroundColor: B.surface,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: B.line,
          }}
        >
          <Pressable
            onPress={() => onEntryDateChange(shiftIsoDate(entryDate, -1))}
            style={sq}
            accessibilityLabel="Previous day"
          >
            <MaterialIcon name="chevron-left" size={22} color={B.ink} />
          </Pressable>
          <View style={{ alignItems: 'center' }}>
            <Text style={{ fontWeight: '800', color: B.ink, fontSize: 15 }}>{formatEntryDateLabel(entryDate)}</Text>
            <Text style={{ color: B.muted, fontSize: 12, marginTop: 2 }}>
              {entryDate === today ? 'Today' : 'View only'}
            </Text>
          </View>
          <Pressable
            disabled={entryDate >= today}
            onPress={() => onEntryDateChange(shiftIsoDate(entryDate, 1))}
            style={[sq, entryDate >= today && { opacity: 0.35 }]}
            accessibilityLabel="Next day"
          >
            <MaterialIcon name="chevron-right" size={22} color={B.ink} />
          </Pressable>
        </View>
      ) : null}

      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 + insets.bottom }} showsVerticalScrollIndicator={false}>
        {tab === 'today' ? (
          <TodayTab data={data} canEdit={canEditEntry} onRead={(v, kind) => setRd({ v, kind })} onMaintenance={onMaintenance} />
        ) : (
          <ReportTab
            data={data}
            monthLabel={monthLabel}
            f={f}
            setF={setF}
            sel={sel}
            setSel={setSel}
            all={all}
            setAll={setAll}
          />
        )}
      </ScrollView>

      {rd && canEditEntry
        ? (() => {
            const cur = byDate(rs, entryDate, rd.v.id)[0];
            return (
              <ReadingSheet
                key={rd.v.id + rd.kind}
                visible
                kind={rd.kind}
                plate={rd.v.plate}
                vehicleType={rd.v.type}
                minKm={rd.kind === 'start' ? rd.v.lastApprovedKm : cur?.startKm ?? 0}
                startKm={cur?.startKm}
                onCapture={() =>
                  onCapture(rd.kind === 'start' ? rd.v.lastApprovedKm : cur?.startKm ?? rd.v.lastApprovedKm)
                }
                onClose={() => setRd(null)}
                onSave={async (km) => {
                  await onSave({
                    vehicleId: rd.v.id,
                    date: entryDate,
                    kind: rd.kind,
                    km,
                  });
                  setRd(null);
                }}
              />
            );
          })()
        : null}
    </View>
  );
}

function TodayTab({
  data,
  canEdit,
  onRead,
  onMaintenance,
}: {
  data: FleetData;
  canEdit: boolean;
  onRead: (v: Vehicle, k: ReadingKind) => void;
  onMaintenance: (v: Vehicle) => void;
}) {
  const t = todaySummary(data);
  const entryDate = data.entryDateISO;
  const heroLabel =
    entryDate === data.todayISO ? 'TODAY' : formatEntryDateLabel(entryDate).toUpperCase();
  return (
    <>
      <Hero>
        <Text style={lab}>{heroLabel}</Text>
        <Text style={[{ fontSize: 38, fontWeight: '800', color: '#fff', letterSpacing: -0.5 }, tabular]}>
          {fmtKm(t.km)} <Text style={{ fontSize: 16 }}>km</Text>
        </Text>
        <Text style={{ color: 'rgba(255,255,255,.8)' }}>{t.done} of {t.total} vehicles completed</Text>
        {canEdit && t.pending > 0 ? (
          <View
            style={{
              alignSelf: 'flex-start',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              height: 28,
              paddingHorizontal: 10,
              borderRadius: 14,
              backgroundColor: B.amberSoft,
              marginTop: 10,
            }}
          >
            <MaterialIcon name="alert-outline" size={14} color={B.amber} />
            <Text style={{ color: B.amber, fontWeight: '800', fontSize: 12.5 }}>{t.pending} end reading pending</Text>
          </View>
        ) : null}
      </Hero>
      {data.vehicles.map((v) => {
        const r = byDate(data.readings, entryDate, v.id)[0];
        const warn = v.serviceRemainingKm < 1000;
        const hasEnd = r?.endKm != null;
        return (
          <Card key={v.id}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 18, fontWeight: '800', color: B.ink, letterSpacing: 0.3 }}>{v.plate}</Text>
                <Text style={[{ color: B.muted, fontSize: 12.5, marginTop: 2 }, tabular]}>
                  {v.type} · Last approved {fmtKm(v.lastApprovedKm)} km
                </Text>
                <FleetVehicleDocStrip plate={v.plate} documents={v.documents ?? []} />
              </View>
              {warn ? (
                <View
                  style={{
                    height: 24,
                    paddingHorizontal: 9,
                    borderRadius: 12,
                    backgroundColor: B.amberSoft,
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '800', color: B.amber }}>Service soon</Text>
                </View>
              ) : null}
            </View>
            <View style={{ marginVertical: 12 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}>
                <Text style={{ color: B.muted, fontSize: 12.5 }}>Service</Text>
                <Text style={[{ color: B.muted, fontSize: 12.5 }, tabular]}>
                  <Text style={{ color: B.ink, fontWeight: '800' }}>{fmtKm(v.serviceRemainingKm)} km</Text> remaining
                </Text>
              </View>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: B.track, overflow: 'hidden' }}>
                <View
                  style={{
                    width: `${Math.max(2, (v.serviceRemainingKm / v.serviceEveryKm) * 100)}%`,
                    height: '100%',
                    backgroundColor: warn ? B.amber : B.green,
                    borderTopRightRadius: 4,
                    borderBottomRightRadius: 4,
                  }}
                />
              </View>
            </View>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'stretch',
                backgroundColor: B.greenSoft,
                borderWidth: 1,
                borderColor: B.green + '66',
                borderRadius: 18,
                overflow: 'hidden',
                marginBottom: 12,
              }}
            >
              <Box l="START KM" v={r ? fmtKm(r.startKm) : '—'} dim={!r} />
              <View style={{ width: 26, alignItems: 'center', justifyContent: 'center' }}>
                <MaterialIcon name="arrow-right" size={18} color={B.green} />
              </View>
              <Box l="END KM" v={hasEnd ? fmtKm(r!.endKm!) : '—'} dim={!hasEnd} />
              {hasEnd ? (
                <View
                  style={{
                    backgroundColor: B.green,
                    paddingHorizontal: 14,
                    justifyContent: 'center',
                    alignItems: 'center',
                    minWidth: 76,
                  }}
                >
                  <Text style={{ fontSize: 11.5, fontWeight: '800', letterSpacing: 1, color: 'rgba(255,255,255,.75)' }}>
                    DRIVEN
                  </Text>
                  <Text style={[{ fontSize: 20, fontWeight: '800', color: B.onGreen }, tabular]}>
                    {fmtKm(driven(r))} km
                  </Text>
                </View>
              ) : null}
            </View>
            {hasEnd ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 }}>
                <MaterialIcon name="check-circle-outline" size={16} color={B.green} />
                <Text style={{ color: B.green, fontWeight: '800', fontSize: 13 }}>Day completed</Text>
              </View>
            ) : null}
            {canEdit ? (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Pressable
                  onPress={() => onRead(v, r ? 'end' : 'start')}
                  style={{
                    flex: 1,
                    height: 50,
                    borderRadius: 16,
                    flexDirection: 'row',
                    gap: 8,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: hasEnd ? B.greenSoft : B.green,
                  }}
                >
                  {!hasEnd ? <MaterialIcon name="camera-outline" size={20} color={B.onGreen} /> : null}
                  <Text style={{ fontWeight: '800', fontSize: 15.5, color: hasEnd ? B.green : B.onGreen }}>
                    {!r ? 'Start reading' : hasEnd ? 'Edit end reading' : 'End reading'}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => onMaintenance(v)}
                  style={{
                    flex: 0.8,
                    height: 50,
                    borderRadius: 16,
                    flexDirection: 'row',
                    gap: 6,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: B.surface,
                    borderWidth: 1,
                    borderColor: B.line,
                  }}
                >
                  <MaterialIcon name="wrench-outline" size={18} color={B.green} />
                  <Text style={{ fontWeight: '800', color: B.green }}>Maintenance</Text>
                </Pressable>
              </View>
            ) : null}
          </Card>
        );
      })}
    </>
  );
}

function ReportTab({
  data,
  monthLabel,
  f,
  setF,
  sel,
  setSel,
  all,
  setAll,
}: {
  data: FleetData;
  monthLabel: string;
  f: string;
  setF: (s: string) => void;
  sel: string;
  setSel: (s: string) => void;
  all: boolean;
  setAll: (b: boolean) => void;
}) {
  const rs = data.readings;
  const today = data.todayISO;
  const DIM = daysInMonth(today);
  const todayN = parseInt(today.slice(8), 10);
  const vs = f === 'all' ? data.vehicles : data.vehicles.filter((v) => v.id === f);
  const mt = monthTotal(rs, f);
  const run = daysRun(rs, f);
  const days = Array.from({ length: DIM }, (_, i) => isoOf(today, i + 1));
  const mx = Math.max(1, ...days.map((d) => dayTotal(rs, d, f)));
  const ran = vs.filter((v) => driven(byDate(rs, sel, v.id)[0]) > 0).length;
  const maxV = Math.max(1, ...data.vehicles.map((v) => monthTotal(rs, v.id)));
  const list = datesWithReadings(rs, f);
  const shown = all ? list : list.slice(0, 6);

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingBottom: 4 }}>
        {[{ id: 'all', plate: 'All vehicles' }, ...data.vehicles].map((v) => (
          <Pressable
            key={v.id}
            onPress={() => setF(v.id)}
            style={{
              height: 36,
              paddingHorizontal: 14,
              borderRadius: 18,
              justifyContent: 'center',
              backgroundColor: f === v.id ? B.green : B.surface,
              borderWidth: 1,
              borderColor: f === v.id ? B.green : B.line,
            }}
          >
            <Text style={{ fontWeight: '700', fontSize: 13, color: f === v.id ? B.onGreen : B.muted }}>{v.plate}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={{ height: 12 }} />
      <Hero>
        <Text style={lab}>{monthLabel.toUpperCase()} · TOTAL</Text>
        <Text style={[{ fontSize: 38, fontWeight: '800', color: '#fff', letterSpacing: -0.5 }, tabular]}>
          {fmtKm(mt)} <Text style={{ fontSize: 16 }}>km</Text>
        </Text>
        <Text style={{ color: 'rgba(255,255,255,.8)' }}>
          {f === 'all' ? `All ${data.vehicles.length} vehicles` : vs[0]?.plate}
        </Text>
        <View
          style={{
            flexDirection: 'row',
            marginTop: 14,
            paddingTop: 12,
            borderTopWidth: 1,
            borderTopColor: 'rgba(255,255,255,.18)',
          }}
        >
          {[
            ['Today', `${fmtKm(dayTotal(rs, today, f))} km`],
            ['Days run', String(run)],
            ['Avg / day', `${run ? Math.round(mt / run) : 0} km`],
          ].map(([l, v]) => (
            <View key={l} style={{ flex: 1 }}>
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: 'rgba(255,255,255,.7)' }}>{l}</Text>
              <Text style={[{ fontSize: 18, fontWeight: '800', color: '#fff' }, tabular]}>{v}</Text>
            </View>
          ))}
        </View>
      </Hero>
      <Card>
        <Text style={{ fontSize: 12, fontWeight: '800', letterSpacing: 1.2, color: B.muted }}>DAILY DISTANCE</Text>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-end',
            gap: 3,
            height: 120,
            borderBottomWidth: 1,
            borderBottomColor: B.line,
            marginTop: 8,
          }}
        >
          {days.map((d, i) => {
            const n = i + 1;
            const fu = n > todayN;
            const t = fu ? 0 : dayTotal(rs, d, f);
            const miss = vs.some((v) => {
              const r = byDate(rs, d, v.id)[0];
              return r && r.endKm == null && d !== today;
            });
            return (
              <Pressable
                key={d}
                disabled={fu}
                onPress={() => setSel(d)}
                accessibilityLabel={`${dLabel(d)} ${t} km`}
                style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}
              >
                <View
                  style={{
                    height: t ? `${Math.max(5, (t / mx) * 100)}%` : 3,
                    borderTopLeftRadius: 4,
                    borderTopRightRadius: 4,
                    backgroundColor: fu ? B.track : miss ? B.amber : B.green,
                    opacity: fu ? 1 : d === sel ? 1 : 0.5,
                  }}
                />
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', gap: 3, marginTop: 6 }}>
          {days.map((d, i) => (
            <Text key={d} style={[{ flex: 1, textAlign: 'center', fontSize: 10, color: B.muted, fontWeight: '600' }, tabular]} numberOfLines={1}>
              {[1, 5, 10, 15, 20, 25, 30].includes(i + 1) ? i + 1 : ''}
            </Text>
          ))}
        </View>
        <Text style={[{ marginTop: 10, fontSize: 13, color: B.muted }, tabular]}>
          <Text style={{ color: B.ink, fontWeight: '800' }}>{dLabel(sel)}</Text> · {fmtKm(dayTotal(rs, sel, f))} km · {ran}{' '}
          {ran === 1 ? 'vehicle' : 'vehicles'} ran
        </Text>
      </Card>
      {f === 'all' ? (
        <>
          <Cap t="Vehicle-wise" />
          <Card pad={0}>
            {data.vehicles.map((v, i) => {
              const m = monthTotal(rs, v.id);
              const r = daysRun(rs, v.id);
              return (
                <Pressable
                  key={v.id}
                  onPress={() => setF(v.id)}
                  style={{ paddingVertical: 14, paddingHorizontal: 16, borderTopWidth: i ? 1 : 0, borderTopColor: B.line }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
                    <Text style={{ fontSize: 16, fontWeight: '800', color: B.ink }}>{v.plate}</Text>
                    <Text style={{ flex: 1, color: B.muted, fontSize: 12.5 }}>{v.type}</Text>
                    <Text style={[{ fontSize: 20, fontWeight: '800', color: B.ink }, tabular]}>{fmtKm(m)} km</Text>
                  </View>
                  <View style={{ height: 8, borderRadius: 4, backgroundColor: B.track, marginVertical: 8, overflow: 'hidden' }}>
                    <View
                      style={{
                        width: `${(m / maxV) * 100}%`,
                        height: '100%',
                        backgroundColor: VCOL[i % 3],
                        borderTopRightRadius: 4,
                        borderBottomRightRadius: 4,
                      }}
                    />
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={[{ color: B.muted, fontSize: 12.5 }, tabular]}>
                      {r} days · avg {r ? Math.round(m / r) : 0} km/day
                    </Text>
                    <Text style={[{ color: B.muted, fontSize: 12.5 }, tabular]}>{mt ? Math.round((m / mt) * 100) : 0}%</Text>
                  </View>
                </Pressable>
              );
            })}
          </Card>
        </>
      ) : null}
      <Cap t="Day-wise" />
      <Card pad={16}>
        {shown.map((d, i) => (
          <View key={d} style={{ paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: B.line }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontWeight: '800', color: B.ink }}>{dLabel(d)}</Text>
                {d === today ? (
                  <View
                    style={{
                      height: 20,
                      paddingHorizontal: 7,
                      borderRadius: 10,
                      backgroundColor: B.greenSoft,
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '800', color: B.green }}>Today</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[{ fontWeight: '800', color: B.green }, tabular]}>{fmtKm(dayTotal(rs, d, f))} km</Text>
            </View>
            {vs.map((v) => {
              const r = byDate(rs, d, v.id)[0];
              if (!r) return null;
              const miss = r.endKm == null;
              return (
                <View key={v.id} style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                  <Text style={{ width: 92, fontWeight: '700', color: B.ink, fontSize: 13 }}>{v.plate}</Text>
                  <Text style={[{ flex: 1, color: B.muted, fontSize: 13 }, tabular]}>
                    {fmtKm(r.startKm)} → {miss ? '—' : fmtKm(r.endKm!)}
                  </Text>
                  <Text
                    style={[
                      { fontWeight: '800', fontSize: 13, color: miss && d !== today ? B.amber : B.ink },
                      tabular,
                    ]}
                  >
                    {miss ? (d === today ? 'Running' : 'End missing') : `${driven(r)} km`}
                  </Text>
                </View>
              );
            })}
          </View>
        ))}
        {list.length > 6 ? (
          <Pressable
            onPress={() => setAll(!all)}
            style={{
              height: 44,
              borderRadius: 14,
              backgroundColor: B.greenSoft,
              alignItems: 'center',
              justifyContent: 'center',
              marginTop: 6,
            }}
          >
            <Text style={{ fontWeight: '800', color: B.green }}>{all ? 'Show less' : `Show all ${list.length} days`}</Text>
          </Pressable>
        ) : null}
      </Card>
    </>
  );
}

const lab = { fontSize: 12, fontWeight: '800', letterSpacing: 1.2, color: 'rgba(255,255,255,.7)' } as const;

const Card = ({ children, pad = 16 }: { children: React.ReactNode; pad?: number }) => (
  <View
    style={{
      backgroundColor: B.surface,
      borderWidth: 1,
      borderColor: B.line,
      borderRadius: 22,
      padding: pad,
      marginBottom: 12,
    }}
  >
    {children}
  </View>
);

const Cap = ({ t, right }: { t: string; right?: React.ReactNode }) => (
  <View
    style={{
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 14,
      marginBottom: 8,
      marginHorizontal: 2,
    }}
  >
    <Text style={{ fontSize: 12, fontWeight: '800', letterSpacing: 1.2, color: B.muted }}>{t.toUpperCase()}</Text>
    {right}
  </View>
);

const Hero = ({ children }: { children: React.ReactNode }) => (
  <View style={{ borderRadius: 22, overflow: 'hidden', marginBottom: 12 }}>
    <LinearGradient colors={[B.greenDark, '#2A5A3A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 16 }}>
      {children}
    </LinearGradient>
  </View>
);

const Box = ({ l, v, dim }: { l: string; v: string; dim?: boolean }) => (
  <View style={{ flex: 1, padding: 10, paddingHorizontal: 14 }}>
    <Text style={{ fontSize: 11.5, fontWeight: '800', letterSpacing: 1, color: B.muted }}>{l}</Text>
    <Text style={[{ fontSize: 20, fontWeight: '800', color: dim ? B.muted : B.ink }, tabular]}>{v}</Text>
  </View>
);
