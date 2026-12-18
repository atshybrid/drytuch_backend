import React, { useCallback, useState } from 'react';
import { ScrollView } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { MasterListPage } from '../ui/patterns';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { HrShell, useHrStackScrollPadding } from '../HrShell';

type Lt = { id: string; code?: string; name?: string };

export function HrMasterLeaveTypesScreen() {
  const scrollPad = useHrStackScrollPadding();
  const navigation = useNavigation();
  const [items, setItems] = useState<Lt[]>([]);

  const load = useCallback(async () => {
    const res = await manufacturingApi.hrmLeaveTypes();
    const data = unwrapData<{ types?: Array<Record<string, unknown>> }>(res.data);
    setItems(
      (data.types ?? []).map((d) => ({
        id: String(d.id),
        code: String(d.code ?? ''),
        name: String(d.name ?? ''),
      })),
    );
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return (
    <HrShell>
      <ScrollView contentContainerStyle={{ padding: 16, ...scrollPad }}>
        <MasterListPage
          title="Leave types"
          items={items}
          rowTitle={(x) => x.name ?? x.code ?? 'Type'}
          rowSub={(x) => x.code ?? ''}
          fields={(x) => [
            { key: 'code', label: 'Code', required: true, initial: x?.code ?? '' },
            { key: 'name', label: 'Name', required: true, initial: x?.name ?? '' },
            { key: 'annualDays', label: 'Annual days', type: 'number', initial: '12' },
          ]}
          onSave={async (v, cur) => {
            await manufacturingApi.hrmSaveLeaveType(
              { code: v.code.trim(), name: v.name.trim(), annualDays: Number(v.annualDays || 0) },
              cur?.id,
            );
            await load();
          }}
          onRemove={async (x) => {
            await manufacturingApi.hrmDeleteLeaveType(x.id);
            await load();
          }}
          onBack={() => navigation.goBack()}
        />
      </ScrollView>
    </HrShell>
  );
}
