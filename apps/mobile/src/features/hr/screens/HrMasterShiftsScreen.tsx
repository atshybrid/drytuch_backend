import React, { useCallback, useState } from 'react';
import { ScrollView } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { MasterListPage } from '../ui/patterns';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { HrShell, useHrStackScrollPadding } from '../HrShell';

type Shift = { id: string; code?: string; name?: string; startTime?: string; endTime?: string };

export function HrMasterShiftsScreen() {
  const scrollPad = useHrStackScrollPadding();
  const navigation = useNavigation();
  const [items, setItems] = useState<Shift[]>([]);

  const load = useCallback(async () => {
    const res = await manufacturingApi.hrmShifts(true);
    const data = unwrapData<{ shifts?: Array<Record<string, unknown>> }>(res.data);
    setItems(
      (data.shifts ?? []).map((d) => ({
        id: String(d.id),
        code: String(d.code ?? ''),
        name: String(d.name ?? ''),
        startTime: String(d.startTime ?? '09:00'),
        endTime: String(d.endTime ?? '18:00'),
      })),
    );
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return (
    <HrShell>
      <ScrollView contentContainerStyle={{ padding: 16, ...scrollPad }}>
        <MasterListPage
          title="Shifts"
          items={items}
          rowTitle={(x) => x.name ?? x.code ?? 'Shift'}
          rowSub={(x) => `${x.startTime} – ${x.endTime}`}
          fields={(x) => [
            { key: 'code', label: 'Code', required: true, initial: x?.code ?? '' },
            { key: 'name', label: 'Name', required: true, initial: x?.name ?? '' },
            { key: 'startTime', label: 'Start (HH:mm)', required: true, initial: x?.startTime ?? '09:00' },
            { key: 'endTime', label: 'End (HH:mm)', required: true, initial: x?.endTime ?? '18:00' },
            { key: 'graceMinutes', label: 'Grace minutes', type: 'number', initial: String((x as { graceMinutes?: number })?.graceMinutes ?? 0) },
          ]}
          onSave={async (v, cur) => {
            await manufacturingApi.hrmSaveShift(
              {
                code: v.code.trim(),
                name: v.name.trim(),
                startTime: v.startTime.trim(),
                endTime: v.endTime.trim(),
                graceMinutes: Number(v.graceMinutes || 0),
              },
              cur?.id,
            );
            await load();
          }}
          onRemove={async (x) => {
            await manufacturingApi.hrmDeleteShift(x.id);
            await load();
          }}
          onBack={() => navigation.goBack()}
        />
      </ScrollView>
    </HrShell>
  );
}
