import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Btn, Card, ChipRow, FormSheet, Hint, KV, PageHeader, toast } from '../ui';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { getHrAdminShellMode } from '../permissions';
import { useAuth } from '../../../lib/auth-context';
import { HrShell, useHrStackScrollPadding } from '../HrShell';

type PayCycle = {
  periodStartDay: number;
  periodEndDay: number;
  creditDayOfMonth: number;
  creditDaysAfterPeriodEnd: number;
};

const defaultPay: PayCycle = {
  periodStartDay: 1,
  periodEndDay: 0,
  creditDayOfMonth: 7,
  creditDaysAfterPeriodEnd: 5,
};

export function HrSettingsScreen() {
  const scrollPad = useHrStackScrollPadding();
  const navigation = useNavigation();
  const { user } = useAuth();
  const canEdit = getHrAdminShellMode(user) === 'edit';
  const [loading, setLoading] = useState(true);
  const [idCard, setIdCard] = useState<'vertical' | 'horizontal'>('vertical');
  const [payroll, setPayroll] = useState<PayCycle>(defaultPay);
  const [factory, setFactory] = useState({ lat: '', lng: '', radius: '200', geofence: 'No' });
  const [payOpen, setPayOpen] = useState(false);
  const [geoOpen, setGeoOpen] = useState(false);
  const [settingsRoot, setSettingsRoot] = useState<Record<string, unknown>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [setRes, geoRes] = await Promise.all([
        manufacturingApi.settings(),
        manufacturingApi.hrmGeoConfig(),
      ]);
      const settings = unwrapData<{ settings?: Record<string, unknown> }>(setRes.data)?.settings ?? {};
      setSettingsRoot(settings);
      const hrm = (settings.hrmConfig as Record<string, unknown>) ?? {};
      const geo = unwrapData<{ hrmConfig?: Record<string, unknown> }>(geoRes.data)?.hrmConfig ?? {};
      const merged = { ...hrm, ...geo };
      setIdCard((merged.idCardOrientation as 'vertical' | 'horizontal') ?? 'vertical');
      const pc = (merged.payrollCycle as PayCycle | undefined) ?? defaultPay;
      setPayroll({ ...defaultPay, ...pc });
      setFactory({
        lat: String(merged.factoryLatitude ?? ''),
        lng: String(merged.factoryLongitude ?? ''),
        radius: String(merged.geofenceRadiusMeters ?? 200),
        geofence: merged.requireGeofenceForFactoryCheckIn ? 'Yes' : 'No',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const saveHrmConfig = async (patch: Record<string, unknown>) => {
    const prev = (settingsRoot.hrmConfig as Record<string, unknown>) ?? {};
    await manufacturingApi.updateSettings({
      ...settingsRoot,
      hrmConfig: { ...prev, ...patch },
    });
    toast('Settings saved');
    await load();
  };

  return (
    <HrShell>
      <ScrollView
        contentContainerStyle={{ padding: 16, ...scrollPad }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
      >
        <PageHeader title="HR settings" sub="Same as web HR settings" onBack={() => navigation.goBack()} />

        <Card>
          <KV k="ID card layout" v={idCard === 'vertical' ? 'Vertical (portrait)' : 'Horizontal'} />
          {canEdit ? (
            <ChipRow
              items={[
                { key: 'vertical', label: 'Vertical' },
                { key: 'horizontal', label: 'Horizontal' },
              ]}
              value={idCard}
              onChange={(k) => {
                const next = k as 'vertical' | 'horizontal';
                setIdCard(next);
                void saveHrmConfig({ idCardOrientation: next });
              }}
            />
          ) : null}
        </Card>

        <Card>
          <KV k="Payroll period" v={`Day ${payroll.periodStartDay} → ${payroll.periodEndDay || 'month end'}`} />
          <KV k="Salary credit" v={`Day ${payroll.creditDayOfMonth} of next month`} />
          {canEdit ? <Btn kind="secondary" label="Edit pay cycle" onPress={() => setPayOpen(true)} /> : null}
        </Card>

        <Card>
          <KV k="Factory GPS" v={factory.lat ? `${factory.lat}, ${factory.lng}` : 'Not set'} />
          <KV k="Geofence" v={`${factory.radius} m · enforce ${factory.geofence}`} />
          {canEdit ? <Btn kind="secondary" label="Edit factory GPS" onPress={() => setGeoOpen(true)} /> : null}
        </Card>

        <Hint>Outlet face/GPS per branch: open each outlet from Incentives → outlet (attendance geo is read-only on API GET).</Hint>
      </ScrollView>

      {payOpen ? (
        <FormSheet
          visible
          title="Payroll & incentive cycles"
          fields={[
            { key: 'periodStartDay', label: 'Period start (day)', type: 'number', required: true, initial: String(payroll.periodStartDay) },
            { key: 'periodEndDay', label: 'Period end (0 = month end)', type: 'number', required: true, initial: String(payroll.periodEndDay) },
            { key: 'creditDayOfMonth', label: 'Credit day next month', type: 'number', required: true, initial: String(payroll.creditDayOfMonth) },
            { key: 'creditDaysAfterPeriodEnd', label: 'Days after period end', type: 'number', initial: String(payroll.creditDaysAfterPeriodEnd) },
            { key: 'salesPeriodStartDay', label: 'Incentive sales start day', type: 'number', initial: '1' },
            { key: 'salesPeriodEndDay', label: 'Incentive sales end (0=month end)', type: 'number', initial: '0' },
            { key: 'incentiveCreditDay', label: 'Incentive credit day', type: 'number', initial: '10' },
          ]}
          cta="Save cycles"
          onClose={() => setPayOpen(false)}
          onSubmit={async (v) => {
            await saveHrmConfig({
              payrollCycle: {
                periodStartDay: Number(v.periodStartDay),
                periodEndDay: Number(v.periodEndDay),
                creditDayOfMonth: Number(v.creditDayOfMonth),
                creditDaysAfterPeriodEnd: Number(v.creditDaysAfterPeriodEnd || 0),
              },
              incentiveCycle: {
                salesPeriodStartDay: Number(v.salesPeriodStartDay || 1),
                salesPeriodEndDay: Number(v.salesPeriodEndDay || 0),
                creditDayOfMonth: Number(v.incentiveCreditDay || 10),
              },
            });
            setPayOpen(false);
          }}
        />
      ) : null}

      {geoOpen ? (
        <FormSheet
          visible
          title="Factory GPS & geofence"
          fields={[
            { key: 'factoryLatitude', label: 'Latitude', type: 'number', initial: factory.lat },
            { key: 'factoryLongitude', label: 'Longitude', type: 'number', initial: factory.lng },
            { key: 'geofenceRadiusMeters', label: 'Radius (m)', type: 'number', initial: factory.radius },
            { key: 'requireGeofenceForFactoryCheckIn', label: 'Enforce geofence', type: 'select', options: ['No', 'Yes'], initial: factory.geofence },
          ]}
          cta="Save GPS"
          onClose={() => setGeoOpen(false)}
          onSubmit={async (v) => {
            await saveHrmConfig({
              factoryLatitude: v.factoryLatitude ? Number(v.factoryLatitude) : undefined,
              factoryLongitude: v.factoryLongitude ? Number(v.factoryLongitude) : undefined,
              geofenceRadiusMeters: Number(v.geofenceRadiusMeters || 200),
              requireGeofenceForFactoryCheckIn: v.requireGeofenceForFactoryCheckIn === 'Yes',
            });
            setGeoOpen(false);
          }}
        />
      ) : null}
    </HrShell>
  );
}
